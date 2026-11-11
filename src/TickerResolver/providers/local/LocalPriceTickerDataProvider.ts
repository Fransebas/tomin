import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	AllTickerMetricKey,
	PointEntry,
	RangeEntry,
	TickersEntry,
	WriteEntry,
	TICKERS_QUERY,
	Granularity,
	PriceBar,
	isRangedKey,
	isTickersQuery,
	parseRangeKey,
	priceRangeKey,
} from "../../models";
import {
	TickerDataProvider,
	TickerListing,
	TickerType,
	ProviderSource,
	normalizeSymbol,
} from "../../TickerDataProvider";

// A TickerDataProvider backed by the local `prices.sqlite` DB that
// buildLocalPriceDb.ts assembles from the Stooq daily dump. It is the price +
// universe counterpart to the network providers (FMP, Alpha Vantage): same
// single-in / many-out contract, same canonical keys, no API key and no network.
//
//   @VOO.price.daily   -> SELECT ... FROM prices WHERE symbol = ?
//                         -> the ticker's whole daily series as one RangeEntry
//                            under the bare, windowless key, exactly as the
//                            remote providers hand it back.
//
// It serves two of the three paths:
//
//   - range (price) — the reason this DB exists. Daily only; the dump has no
//     intraday/weekly/monthly bars.
//   - tickers (universe) — the `tickers` table is a ready-made listing.
//
// The point (fundamentals) path throws: the Stooq dump is prices only, so there
// are no statements to co-fetch. A caller wanting fundamentals routes to a
// network provider instead.
//
// Symbol spelling is the one wrinkle. The DB stores Stooq's raw symbols, which
// use BOTH `-` and `_` for share classes (`BRK-B`, `ABR_D`), while every ticker
// crossing a provider boundary is normalized to the DSL-safe form (`.`/`-` ->
// `_`, see normalizeSymbol). So on the way out we normalize DB symbols into
// listings, and on the way in we map a normalized ticker back to its raw DB
// spelling through an index built once from the `tickers` table (no collisions
// in this dataset — each raw symbol normalizes uniquely).

export type LocalPriceProviderOptions = {
	// Path to the prices SQLite DB. Defaults to prices.sqlite next to this file,
	// where buildLocalPriceDb.ts writes it.
	dbPath?: string;
	// When true, log each query to stderr. Handy for inspecting lookups by hand.
	verbose?: boolean;
};

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB = join(HERE, "prices.sqlite");

// The only metric served by the range (price) path.
const PRICE_METRIC = "price";

// This provider's source tag, stamped onto every listing it returns (see
// TickerListing.source). Matches the "local" key in providers/index.ts.
const SOURCE = ProviderSource.Local;

// The `tickers.type` column is Stooq's instrument class, which buildLocalPriceDb
// narrows to just these two. Map onto the normalized TickerType; anything else
// becomes "other" so an unexpected class is never silently dropped.
function normalizeLocalType(raw: string): TickerType {
	switch (raw.toLowerCase()) {
		case "stock":
			return TickerType.Stock;
		case "etf":
			return TickerType.Etf;
		default:
			return TickerType.Other;
	}
}

// node:sqlite hands numeric columns back as number | null (and INTEGER as a
// bigint in some builds); coerce to a finite number or undefined so a NULL
// open/high/low/volume lands as an absent PriceBar field, not a null the DSL
// would trip on.
function toNumber(value: unknown): number | undefined {
	if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
	if (typeof value === "bigint") return Number(value);
	return undefined;
}

type TickerRow = { symbol: string; exchange: string | null; type: string };
type PriceRow = {
	date: string;
	open: number | null;
	high: number | null;
	low: number | null;
	close: number;
	volume: number | null;
};

export class LocalPriceTickerDataProvider implements TickerDataProvider {
	private readonly dbPath: string;
	private readonly verbose: boolean;
	// Opened lazily on first use so constructing the provider for a different
	// source never touches the file; memoized thereafter.
	private _db: DatabaseSync | undefined;
	// normalized symbol -> raw DB symbol, built once from the `tickers` table.
	private _symbolIndex: Map<string, string> | undefined;

	constructor(options: LocalPriceProviderOptions = {}) {
		this.dbPath = options.dbPath ?? DEFAULT_DB;
		this.verbose = options.verbose ?? false;
	}

	fetch(key: PointTickerMetricKey): Promise<PointEntry[]>;
	fetch(key: RangedTickerMetricKey): Promise<RangeEntry[]>;
	fetch(query: TickersQuery): Promise<TickersEntry[]>;
	async fetch(
		key: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery,
	): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]> {
		if (isTickersQuery(key)) {
			// Providers only ever source the whole universe; a `tickers.etf` class
			// filter is a cache-side read concern, so any tickers query returns the
			// full listing under the bare key.
			return [{ key: TICKERS_QUERY, value: this.fetchTickers() }];
		}
		if (isRangedKey(key)) {
			return this.fetchRange(key);
		}
		// The local dump is prices + a symbol list only — no statements.
		throw new Error(
			`Local price provider has no fundamentals; point key "${key}" has no local source (use a network provider)`,
		);
	}

	// Not yet implemented: the local DB has no notion of a bulk read beyond the
	// per-symbol query, so a batch would just be N single reads. Throws until
	// there's a reason to add it.
	fetchBatch(_keys: AllTickerMetricKey[]): Promise<WriteEntry[]> {
		throw new Error("LocalPriceTickerDataProvider does not implement fetchBatch yet");
	}

	// ---- range (price) path ----

	// Like the network providers, we hand back the ticker's whole series and let
	// the cache serve any sub-window from it, so the read key's from/to are
	// ignored. The series comes back as one entry under the bare (windowless)
	// daily key, byte-identical in shape to an FMP- or AV-warmed series.
	private async fetchRange(
		key: RangedTickerMetricKey,
	): Promise<RangeEntry[]> {
		const { ticker, metric, granularity } = parseRangeKey(key);
		if (metric !== PRICE_METRIC) {
			throw new Error(
				`Local price provider only serves the "${PRICE_METRIC}" range metric, got "${metric}" (key ${key})`,
			);
		}
		if (granularity !== undefined && granularity !== Granularity.Daily) {
			// The Stooq dump is a daily series; weekly/monthly would need a separate
			// build. Fail loudly rather than lie.
			throw new Error(
				`Local price provider only serves daily "${PRICE_METRIC}", got granularity "${granularity}"`,
			);
		}

		const dbSymbol = this.symbolIndex().get(ticker);
		if (dbSymbol === undefined) {
			throw new Error(
				`Local price provider has no symbol "${ticker}" in ${this.dbPath}`,
			);
		}

		if (this.verbose) {
			console.error(`[local] price series for ${ticker} (db symbol ${dbSymbol})`);
		}
		const rows = this.db()
			.prepare(
				`SELECT date, open, high, low, close, volume
				 FROM prices WHERE symbol = ? ORDER BY date ASC`,
			)
			.all(dbSymbol) as unknown as PriceRow[];

		// The DB close column is NOT NULL, but a stray non-finite value is still
		// dropped so an unusable bar never reaches the cache. There is no adjusted
		// close in the dump, so adjClose stays undefined.
		const bars: PriceBar[] = [];
		for (const row of rows) {
			const close = toNumber(row.close);
			if (close === undefined) continue;
			bars.push({
				date: row.date,
				open: toNumber(row.open),
				high: toNumber(row.high),
				low: toNumber(row.low),
				close,
				volume: toNumber(row.volume),
			});
		}

		const canonical = priceRangeKey(
			ticker,
			PRICE_METRIC,
			undefined,
			undefined,
			Granularity.Daily,
		);
		return [{ key: canonical, value: bars }];
	}

	// ---- universe (symbol list) path ----

	private fetchTickers(): TickerListing[] {
		const rows = this.db()
			.prepare("SELECT symbol, exchange, type FROM tickers")
			.all() as unknown as TickerRow[];

		const listings: TickerListing[] = [];
		for (const row of rows) {
			if (!row.symbol) continue;
			listings.push({
				symbol: normalizeSymbol(row.symbol),
				source: [SOURCE],
				exchange: row.exchange || undefined,
				type: normalizeLocalType(row.type),
			});
		}
		return listings;
	}

	// ---- db ----

	private db(): DatabaseSync {
		if (this._db === undefined) {
			if (!existsSync(this.dbPath)) {
				throw new Error(
					`Local price DB not found at ${this.dbPath} (build it with "npm run build-prices")`,
				);
			}
			this._db = new DatabaseSync(this.dbPath, { readOnly: true });
		}
		return this._db;
	}

	// Map a normalized ticker (BRK_B) back to its raw DB spelling (BRK-B). Built
	// once from the whole `tickers` table — 13k rows, so cheaper than a
	// per-lookup REPLACE() that couldn't use the symbol index anyway.
	private symbolIndex(): Map<string, string> {
		if (this._symbolIndex === undefined) {
			const rows = this.db()
				.prepare("SELECT symbol FROM tickers")
				.all() as unknown as { symbol: string }[];
			const index = new Map<string, string>();
			for (const { symbol } of rows) {
				if (symbol) index.set(normalizeSymbol(symbol), symbol);
			}
			this._symbolIndex = index;
		}
		return this._symbolIndex;
	}

	// Release the DB handle. Optional — the OS reclaims it at exit — but lets a
	// long-lived caller close the file explicitly.
	close(): void {
		this._db?.close();
		this._db = undefined;
		this._symbolIndex = undefined;
	}
}
