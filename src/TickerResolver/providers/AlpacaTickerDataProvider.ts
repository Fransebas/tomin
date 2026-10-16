import {
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	PointEntry,
	RangeEntry,
	TickersEntry,
	Granularity,
	PriceBar,
	isRangedKey,
	isTickersQuery,
	parseRangeKey,
	priceRangeKey,
} from "../models";
import {
	TickerDataProvider,
	ProviderSource,
} from "../TickerDataProvider";

// A TickerDataProvider backed by Alpaca's Market Data API (data.alpaca.markets).
//
// It serves ONLY the range (price) path — the daily bar series a backtest needs.
// The point (fundamentals) and tickers (universe) paths throw: Alpaca's market
// data feed carries no statements, and while it has an /v2/assets universe
// endpoint, the backtest doesn't need it, so a caller wanting either routes to a
// network/local provider instead (same stance as LocalPriceTickerDataProvider).
//
//   @VOO.price.daily -> GET /v2/stocks/VOO/bars?timeframe=1Day&adjustment=all
//                       -> the ticker's whole daily series as one RangeEntry
//                          under the bare, windowless key, exactly as the other
//                          providers hand it back.
//
// Three things differ from the FMP / Alpha Vantage providers and drive this
// file's shape:
//
//   1. Auth. Alpaca authenticates with TWO header secrets (APCA-API-KEY-ID +
//      APCA-API-SECRET-KEY), not a query-param apikey.
//
//   2. Pagination. A bars response carries a `next_page_token`; the full series
//      arrives across several pages, so fetchRange LOOPS until the token is null
//      rather than reading one response like the other providers.
//
//   3. Window & adjustment. Like the others we ignore the read key's from/to and
//      fetch wide (from `start`), letting the cache serve any sub-window. We ask
//      for `adjustment=all` so `close` is split/dividend-adjusted — what a
//      backtest wants — and leave `adjClose` undefined (there is no separate raw
//      close in the same response).

export type AlpacaProviderOptions = {
	// The Alpaca API key id (APCA-API-KEY-ID). Paper and live keys both work for
	// market data; the data feed is the same.
	apiKeyId: string;
	// The Alpaca API secret (APCA-API-SECRET-KEY).
	apiSecret: string;
	// Defaults to the documented data host. Overridable for a proxy.
	baseUrl?: string;
	// Which market data feed to pull from: "iex" (free; single-venue, history back
	// to ~2016) or "sip" (paid; full consolidated tape). Defaults to "iex" so the
	// price path works on a free key out of the box.
	feed?: "iex" | "sip";
	// How far back to request history. Bars before this are not fetched. Defaults
	// to the IEX history floor; a SIP caller can push it earlier.
	start?: string;
	// Injectable for tests; defaults to the global fetch (Node 18+ / browser).
	fetchImpl?: typeof fetch;
	// When true, log each request URL and page status to stderr. Handy for
	// inspecting the API shape by hand.
	verbose?: boolean;
};

const DEFAULT_BASE_URL = "https://data.alpaca.markets";

// IEX historical data begins here; also a sane default floor for SIP so we never
// request an unbounded series. Callers with deeper SIP history override `start`.
const DEFAULT_START = "2016-01-01";

// The only metric served by the range (price) path.
const PRICE_METRIC = "price";

// This provider's source tag, stamped onto every listing it would return (see
// TickerListing.source). Matches the "alpaca" key in providers/index.ts.
const SOURCE = ProviderSource.Alpaca;

// Alpaca's bar object. Timestamps are RFC-3339 (`2021-01-05T05:00:00Z`); OHLCV
// use short keys. `vw` (VWAP) and `n` (trade count) are carried but unused.
type AlpacaBar = {
	t: string;
	o?: number;
	h?: number;
	l?: number;
	c?: number;
	v?: number;
};

type AlpacaBarsResponse = {
	bars?: AlpacaBar[];
	next_page_token?: string | null;
};

// Coerce a value to a finite number or undefined so a missing OHLV field lands as
// an absent PriceBar field, not a null the DSL would trip on.
function toNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

// One Alpaca bar -> the canonical PriceBar both providers write. The RFC-3339
// timestamp is sliced to its `YYYY-MM-DD` date (daily bars are stamped at the
// session open). A bar without a usable close is dropped by the caller.
function alpacaBarToPriceBar(bar: AlpacaBar): PriceBar | undefined {
	const close = toNumber(bar.c);
	if (close === undefined) return undefined;
	const date = typeof bar.t === "string" ? bar.t.slice(0, 10) : "";
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
	return {
		date,
		open: toNumber(bar.o),
		high: toNumber(bar.h),
		low: toNumber(bar.l),
		// `adjustment=all` makes `c` split/dividend-adjusted, so it is the close a
		// backtest should compound; there is no separate raw close to fill adjClose.
		close,
		volume: toNumber(bar.v),
	};
}

export class AlpacaTickerDataProvider implements TickerDataProvider {
	private readonly apiKeyId: string;
	private readonly apiSecret: string;
	private readonly baseUrl: string;
	private readonly feed: "iex" | "sip";
	private readonly start: string;
	private readonly fetchImpl: typeof fetch;
	private readonly verbose: boolean;

	constructor(options: AlpacaProviderOptions) {
		if (!options.apiKeyId || !options.apiSecret) {
			throw new Error(
				"AlpacaTickerDataProvider requires both apiKeyId and apiSecret",
			);
		}
		this.apiKeyId = options.apiKeyId;
		this.apiSecret = options.apiSecret;
		this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
		this.feed = options.feed ?? "iex";
		this.start = options.start ?? DEFAULT_START;
		this.fetchImpl = options.fetchImpl ?? fetch;
		this.verbose = options.verbose ?? false;
	}

	fetch(key: PointTickerMetricKey): Promise<PointEntry[]>;
	fetch(key: RangedTickerMetricKey): Promise<RangeEntry[]>;
	fetch(query: TickersQuery): Promise<TickersEntry[]>;
	async fetch(
		key: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery,
	): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]> {
		if (isTickersQuery(key)) {
			throw new Error(
				`Alpaca provider does not serve the universe; tickers query "${key}" has no Alpaca source (use a network/local provider)`,
			);
		}
		if (isRangedKey(key)) {
			return this.fetchRange(key);
		}
		throw new Error(
			`Alpaca provider has no fundamentals; point key "${key}" has no Alpaca source (use a network provider)`,
		);
	}

	// ---- range (price) path ----

	// Fetch the ticker's whole daily series from `start` to now, following
	// pagination, and hand it back as one entry under the bare (windowless) daily
	// key — byte-identical in shape to an FMP- or AV-warmed series, so the read
	// key's from/to are ignored and the cache serves any sub-window.
	private async fetchRange(
		key: RangedTickerMetricKey,
	): Promise<RangeEntry[]> {
		const { ticker, metric, granularity } = parseRangeKey(key);
		if (metric !== PRICE_METRIC) {
			throw new Error(
				`Alpaca provider only serves the "${PRICE_METRIC}" range metric, got "${metric}" (key ${key})`,
			);
		}
		if (granularity !== undefined && granularity !== Granularity.Daily) {
			// We request 1Day bars; weekly/monthly would need a different timeframe.
			// Fail loudly rather than lie.
			throw new Error(
				`Alpaca provider only serves daily "${PRICE_METRIC}", got granularity "${granularity}"`,
			);
		}

		const bars: PriceBar[] = [];
		let pageToken: string | undefined;
		do {
			const doc = await this.getBars(ticker, pageToken);
			for (const raw of doc.bars ?? []) {
				const bar = alpacaBarToPriceBar(raw);
				if (bar !== undefined) bars.push(bar);
			}
			// Alpaca returns null (not absent) on the final page; normalize to
			// undefined so the loop terminates.
			pageToken = doc.next_page_token ?? undefined;
		} while (pageToken !== undefined);

		const canonical = priceRangeKey(
			ticker,
			PRICE_METRIC,
			undefined,
			undefined,
			Granularity.Daily,
		);
		return [{ key: canonical, value: bars }];
	}

	// ---- http ----

	private async getBars(
		ticker: string,
		pageToken: string | undefined,
	): Promise<AlpacaBarsResponse> {
		const params = new URLSearchParams({
			timeframe: "1Day",
			start: this.start,
			adjustment: "all",
			feed: this.feed,
			limit: "10000",
		});
		if (pageToken !== undefined) params.set("page_token", pageToken);
		const url = `${this.baseUrl}/v2/stocks/${encodeURIComponent(ticker)}/bars?${params.toString()}`;

		if (this.verbose) {
			console.error(`[alpaca] GET ${url}${pageToken ? " (paged)" : ""}`);
		}
		const res = await this.fetchImpl(url, {
			headers: {
				"APCA-API-KEY-ID": this.apiKeyId,
				"APCA-API-SECRET-KEY": this.apiSecret,
			},
		});
		const text = await res.text();
		if (this.verbose) {
			console.error(`[alpaca] ${res.status} response:\n${text}`);
		}
		if (!res.ok) {
			throw new Error(`Alpaca request failed ${res.status}: ${text}`);
		}
		return JSON.parse(text) as AlpacaBarsResponse;
	}
}
