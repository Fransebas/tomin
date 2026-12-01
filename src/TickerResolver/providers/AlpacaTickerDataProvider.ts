import {
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	AllTickerMetricKey,
	PointEntry,
	RangeEntry,
	TickersEntry,
	Granularity,
	PriceBar,
	isRangedKey,
	isTickersQuery,
	parsePointKey,
	parseRangeKey,
	priceRangeKey,
	pricePointEntries,
} from "../models";
import { isMarketMetric } from "../metrics";
import {
	TickerDataProvider,
	ProviderSource,
	normalizeSymbol,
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

// The multi-symbol bars response keys `bars` by symbol (a map), unlike the
// single-symbol response above which is a flat array.
type AlpacaMultiBarsResponse = {
	bars?: Record<string, AlpacaBar[]>;
	next_page_token?: string | null;
};

// How many symbols to request per multi-symbol call. Alpaca doesn't document a
// hard cap, but ~100 is the safe practical limit; chunk so a 500-symbol pull
// stays within it and keeps each URL short.
const MAX_SYMBOLS_PER_REQUEST = 100;

// Share-class tickers cross the provider boundary in their DSL-safe form
// (BRK.B -> BRK_B, see normalizeSymbol), but Alpaca's API speaks the dotted
// spelling (BRK.B) and 400s on the underscore ("invalid symbol: BRK_B"). So we
// translate `_` -> `.` on the way out and normalize Alpaca's dotted symbols back
// on the way in (response map keys).
function tickerToAlpacaSymbol(ticker: string): string {
	return ticker.replace(/_/g, ".");
}

// Split a list into fixed-size chunks (the last may be shorter).
function chunkSymbols<T>(items: T[], size: number): T[][] {
	const chunks: T[][] = [];
	for (let i = 0; i < items.length; i += size) {
		chunks.push(items.slice(i, i + size));
	}
	return chunks;
}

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
	// TEMP DEBUG (remove later): monotonic counter so each start/finish log line
	// can be paired and the total request count read off at a glance, to confirm
	// we aren't over-fetching the server.
	private requestCount = 0;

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
		const { ticker, metric } = parsePointKey(key);
		// `price` is the one point-in-time market metric this provider knows: the
		// same daily bar series the range path fetches, fanned out to one point
		// fact per calendar day (forward-filled over weekends/holidays; see
		// pricePointEntries). Everything else (a statement line item) still has
		// no Alpaca source.
		if (isMarketMetric(metric)) {
			const bars = await this.fetchAllBars(ticker);
			return pricePointEntries(ticker, PRICE_METRIC, bars);
		}
		throw new Error(
			`Alpaca provider has no fundamentals; point key "${key}" has no Alpaca source (use a network provider)`,
		);
	}

	// ---- range (price) path ----

	// Fetch the ticker's whole daily series from `start` to now, following
	// pagination. Shared by the range path (wraps the bars in a RangeEntry) and
	// the point path (fans them out to one point fact per day) — same data,
	// same cost, two different shapes out.
	private async fetchAllBars(ticker: string): Promise<PriceBar[]> {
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
		return bars;
	}

	// Hand the whole series back as one entry under the bare (windowless) daily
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

		const bars = await this.fetchAllBars(ticker);
		const canonical = priceRangeKey(
			ticker,
			PRICE_METRIC,
			undefined,
			undefined,
			Granularity.Daily,
		);
		return [{ key: canonical, value: bars }];
	}

	// ---- range batch (multi-symbol price) path ----

	// Resolve many tickers' daily series in as few calls as the endpoint allows:
	// request symbols in chunks (MAX_SYMBOLS_PER_REQUEST), and page each chunk to
	// exhaustion. The multi-symbol response keys bars by symbol, and a symbol's
	// bars can span several pages, so we accumulate per ticker before emitting.
	// Returns one entry per REQUESTED key (duplicates included) under its bare
	// daily key, empty for a ticker the source had no bars for.
	async fetchBatch(keys: AllTickerMetricKey[]): Promise<RangeEntry[]> {
		// Runtime is range-only for now (the type stays general per the interface):
		// validate each key the same way fetchRange does, rejecting non-range keys,
		// and record the ticker per key position so the result map doesn't re-parse.
		const tickerForKey: string[] = [];
		for (const key of keys) {
			if (!isRangedKey(key)) {
				throw new Error(
					`Alpaca fetchBatch only supports range (price) keys for now, got "${key}"`,
				);
			}
			const { ticker, metric, granularity } = parseRangeKey(key);
			if (metric !== PRICE_METRIC) {
				throw new Error(
					`Alpaca provider only serves the "${PRICE_METRIC}" range metric, got "${metric}" (key ${key})`,
				);
			}
			if (granularity !== undefined && granularity !== Granularity.Daily) {
				throw new Error(
					`Alpaca provider only serves daily "${PRICE_METRIC}", got granularity "${granularity}"`,
				);
			}
			tickerForKey.push(ticker);
		}
		const unique = [...new Set(tickerForKey)];

		// One bucket per unique ticker, filled across chunks and pages.
		const barsByTicker = new Map<string, PriceBar[]>();
		for (const t of unique) barsByTicker.set(t, []);

		for (const chunk of chunkSymbols(unique, MAX_SYMBOLS_PER_REQUEST)) {
			let pageToken: string | undefined;
			do {
				const doc = await this.getMultiBars(chunk, pageToken);
				for (const [symbol, rawBars] of Object.entries(doc.bars ?? {})) {
					// Alpaca echoes the dotted spelling (BRK.B); our buckets are keyed
					// by the normalized ticker (BRK_B), so translate back before lookup.
					const target = barsByTicker.get(normalizeSymbol(symbol));
					if (target === undefined) continue; // a symbol we didn't ask for
					for (const raw of rawBars) {
						const bar = alpacaBarToPriceBar(raw);
						if (bar !== undefined) target.push(bar);
					}
				}
				pageToken = doc.next_page_token ?? undefined;
			} while (pageToken !== undefined);
		}

		// One entry per requested key, under its canonical bare daily key. Reuse the
		// ticker recorded per position above rather than re-parsing the key.
		return tickerForKey.map((ticker) => {
			const canonical = priceRangeKey(
				ticker,
				PRICE_METRIC,
				undefined,
				undefined,
				Granularity.Daily,
			);
			return { key: canonical, value: barsByTicker.get(ticker) ?? [] };
		});
	}

	// ---- http ----

	private async getBars(
		ticker: string,
		pageToken: string | undefined,
	): Promise<AlpacaBarsResponse> {
		const params = this.barsParams(pageToken);
		const url = `${this.baseUrl}/v2/stocks/${encodeURIComponent(tickerToAlpacaSymbol(ticker))}/bars?${params.toString()}`;
		return this.request<AlpacaBarsResponse>(url, pageToken !== undefined);
	}

	private async getMultiBars(
		symbols: string[],
		pageToken: string | undefined,
	): Promise<AlpacaMultiBarsResponse> {
		const params = this.barsParams(pageToken);
		params.set("symbols", symbols.map(tickerToAlpacaSymbol).join(","));
		const url = `${this.baseUrl}/v2/stocks/bars?${params.toString()}`;
		return this.request<AlpacaMultiBarsResponse>(url, pageToken !== undefined);
	}

	// The shared query params for a daily-bars request (single- or multi-symbol).
	private barsParams(pageToken: string | undefined): URLSearchParams {
		const params = new URLSearchParams({
			timeframe: "1Day",
			start: this.start,
			adjustment: "all",
			feed: this.feed,
			limit: "10000",
		});
		if (pageToken !== undefined) params.set("page_token", pageToken);
		return params;
	}

	// Authenticated GET + verbose logging + HTTP-error handling, shared by the
	// single- and multi-symbol bar fetches.
	private async request<T>(url: string, paged: boolean): Promise<T> {
		// TEMP DEBUG (remove later): log every request's start and finish with a
		// paired id, duration and byte count so we can confirm how many calls go to
		// the server. Always on (not gated by verbose) while diagnosing fetch volume.
		const id = ++this.requestCount;
		const startedAt = Date.now();
		console.error(`[alpaca] → #${id} GET ${url}${paged ? " (paged)" : ""}`);
		const res = await this.fetchImpl(url, {
			headers: {
				"APCA-API-KEY-ID": this.apiKeyId,
				"APCA-API-SECRET-KEY": this.apiSecret,
			},
		});
		const text = await res.text();
		console.error(
			`[alpaca] ← #${id} ${res.status} (${Date.now() - startedAt}ms, ${text.length}b)`,
		);
		if (this.verbose) {
			console.error(`[alpaca] #${id} body:\n${text}`);
		}
		if (!res.ok) {
			throw new Error(`Alpaca request failed ${res.status}: ${text}`);
		}
		return JSON.parse(text) as T;
	}
}
