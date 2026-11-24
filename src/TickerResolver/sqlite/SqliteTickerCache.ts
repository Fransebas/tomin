import type { SqlDatabase } from "./engines/SqlDatabase";
import {
	AllTickerMetricKey,
	Granularity,
	PointTickerMetricKey,
	PriceBar,
	RangedTickerMetricKey,
	TickersQuery,
	TICKERS_QUERY,
	calendarBuckets,
	classifyCoverage,
	fundamentalsKey,
	isRangedKey,
	isTickersQuery,
	parsePointKey,
	parseRangeKey,
	parseTickersFilter,
	priceRangeKey,
	WriteEntry,
} from "../models";
import { TickerListing, TickerType } from "../TickerDataProvider";
import {
	CacheDeleteResponse,
	CachePutResponse,
	CacheResponse,
	CacheResponseStatus,
	RangeCacheResponse,
	TickerCache,
} from "../TickerCache";

// One row per point fact. `ticker`/`metric`/`period` are the decomposed key —
// storing them as columns (rather than the opaque key string) is what lets an
// abbreviated key resolve to the same row once canonicalization fills the
// period, per cache/readme.md. `value` is JSON so `value: any` round-trips.
// WITHOUT ROWID makes the composite PK the physical index, so a point lookup is
// a single index seek.
//
// `ticker_listing` is the cached investable universe (the reserved `tickers`
// query). One row per symbol, keyed by `symbol`. `source` is a JSON array of
// ProviderSource so a symbol carried by several providers stays traceable to all
// of them; `type` is always present (providers fall back to TickerType.Other),
// while `name`/`exchange` are best-effort and may be NULL. We always
// read the whole table at once — the row-per-symbol shape is for cross-provider
// source merging on write (ON CONFLICT), not for per-symbol reads.
// One statement per entry: SqlDatabase.exec runs a single statement (some
// engines only prepare the first of a multi-statement string), so the schema is
// applied one CREATE at a time in `create()`.
const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS point_metric (
  ticker     TEXT    NOT NULL,
  metric     TEXT    NOT NULL,
  period     TEXT    NOT NULL,
  value      TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL,
  PRIMARY KEY (ticker, metric, period)
) WITHOUT ROWID;`,
	`CREATE TABLE IF NOT EXISTS ticker_listing (
  symbol     TEXT    NOT NULL PRIMARY KEY,
  source     TEXT    NOT NULL,
  name       TEXT,
  exchange   TEXT,
  type       TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL
) WITHOUT ROWID;`,
];

// The `all` metric is not a stored fact but a wildcard: `AAPL.all.2026Q1` asks
// for every metric held for that ticker in that period, returned as a
// { metric: value } map. It is never written (a provider hands back concrete
// metrics), so it only ever appears on the read path.
const ALL_METRICS = "all";

// ---- Range (price series) storage ----
//
// A range key names a *series*, not a single fact: the providers pull a ticker's
// whole price history and hand it back as one RangeEntry whose value is a
// PriceBar[] under the bare, windowless key (`@VOO.price.daily`). The cache fans
// that array out to one row per bar so any sub-window read is a plain date-range
// scan — ISO dates sort lexically, so `from`/`to` bounds are string comparisons.
//
// One table per granularity (daily/weekly/monthly). The three hold the identical
// PriceBar shape, so the granularity column would be redundant — the table name
// carries it instead, and each table's PK is just (ticker, metric, date). Unlike
// point_metric, a bar is a closed record of numbers, so the columns are the
// PriceBar fields outright (no JSON blob): that keeps them queryable (MIN/MAX/AVG
// on close) and cheap. `close`/`date` are the only guaranteed fields; the rest
// are best-effort and stored NULL when the source omits them.
const GRANULARITIES = [
	Granularity.Daily,
	Granularity.Weekly,
	Granularity.Monthly,
] as const;

// The physical table backing a granularity. Interpolated into SQL, so it must
// only ever come from this fixed set — never a raw key segment. The `Granularity`
// param is compile-time only: parseRangeKey *casts* the key's granularity segment
// rather than validating it, so a malformed key (`@VOO.price.hourly`) reaches here
// as an arbitrary string. Reject it with a clear error rather than let it build a
// `range_bar_hourly` name that fails later as an opaque "no such table".
function rangeTable(granularity: Granularity): string {
	if (!(GRANULARITIES as readonly string[]).includes(granularity)) {
		throw new Error(`Unknown range granularity: ${granularity}`);
	}
	return `range_bar_${granularity}`;
}

const RANGE_SCHEMA = GRANULARITIES.map(
	(g) => `CREATE TABLE IF NOT EXISTS ${rangeTable(g)} (
  ticker      TEXT    NOT NULL,
  metric      TEXT    NOT NULL,
  date        TEXT    NOT NULL,
  open        REAL,
  high        REAL,
  low         REAL,
  close       REAL    NOT NULL,
  adj_close   REAL,
  volume      REAL,
  fetched_at  INTEGER NOT NULL,
  PRIMARY KEY (ticker, metric, date)
) WITHOUT ROWID;`,
);

// ---- Range coverage: which calendar periods have been fully fetched ----
//
// `range_bar_*` stores the bars; this table stores WHICH WINDOWS we trust them
// to be complete over, as calendar buckets (`2026`, `2026-05`, `2026-05-07` —
// the level is implied by the shape). A bucket means "this whole period was
// fetched"; a weekend or holiday inside it has no bar and that is correct. A
// ranged read classifies the days it asks for against these buckets (see
// models.ts `classifyCoverage`): a week with no data at all is a MISS, the
// still-forming current week is a PARTIAL, everything else a HIT — so legitimate
// non-trading gaps never look like misses. No timestamps live here: freshness is
// expressed structurally (an empty week past the data drives the re-fetch), so
// the cache carries no clock.
const COVERAGE_SCHEMA = `CREATE TABLE IF NOT EXISTS range_coverage (
  ticker      TEXT    NOT NULL,
  metric      TEXT    NOT NULL,
  granularity TEXT    NOT NULL,
  bucket      TEXT    NOT NULL,
  PRIMARY KEY (ticker, metric, granularity, bucket)
) WITHOUT ROWID;`;

// One range_bar row -> the canonical PriceBar. `date`/`close` are NOT NULL; every
// other column is re-omitted (not set to null) when NULL, so a bar round-trips to
// the same shape the provider wrote — matching how readTickerListings drops
// absent best-effort fields.
function rowToPriceBar(r: Record<string, unknown>): PriceBar {
	const bar: PriceBar = { date: r.date as string, close: r.close as number };
	if (r.open != null) bar.open = r.open as number;
	if (r.high != null) bar.high = r.high as number;
	if (r.low != null) bar.low = r.low as number;
	if (r.adj_close != null) bar.adjClose = r.adj_close as number;
	if (r.volume != null) bar.volume = r.volume as number;
	return bar;
}

// A TickerCache backed by SQLite (sqlite-wasm), point metrics only for now.
//
// The class is deliberately runtime-agnostic: it holds an already-opened OO1
// `Database` and never imports anything environment-specific (no OPFS, no
// node:fs). Where that DB comes from — an OPFS SAHPool connection in the
// browser, an in-memory connection seeded from a file in Node — is the caller's
// job (see the `open*` factories). That keeps this one file valid in both.
export class SqliteTickerCache implements TickerCache {
	private constructor(private readonly db: SqlDatabase) { }

	// Creates the schema (idempotent) and returns the cache.
	static create(db: SqlDatabase): SqliteTickerCache {
		for (const statement of [...SCHEMA, ...RANGE_SCHEMA, COVERAGE_SCHEMA]) {
			db.exec(statement);
		}
		return new SqliteTickerCache(db);
	}

	async get(key: PointTickerMetricKey): Promise<CacheResponse>;
	async get(key: RangedTickerMetricKey): Promise<RangeCacheResponse>;
	async get(query: TickersQuery): Promise<CacheResponse>;
	async get(
		key: AllTickerMetricKey | TickersQuery,
	): Promise<CacheResponse | RangeCacheResponse> {
		const timestamp = Date.now();
		try {
			if (isTickersQuery(key)) {
				// The investable universe is one bulk fact: read every row and hand it
				// back as a single entry whose value is the TickerListing[]. A filtered
				// query (`tickers.etf`) narrows that same stored universe to one
				// instrument class on the way out — read-only, like the `all` metric
				// wildcard, so the class is never stored separately. An empty result is
				// a MISS with no entries (nothing cached, or none of that class).
				const listings = this.readTickerListings(parseTickersFilter(key));
				if (listings.length === 0) {
					return { status: CacheResponseStatus.MISS, entries: [] };
				}
				return {
					status: CacheResponseStatus.HIT,
					entries: [{ key, timestamp, value: listings }],
				};
			}
			if (isRangedKey(key)) {
				// A ranged read scans the fanned-out bars for the window AND decides
				// hit/miss from the coverage table, not from whether bars exist: a day
				// with no bar inside a completed bucket is a non-trading day, not a gap.
				// The key's from/to bound the window; granularity is required (an
				// abbreviated key is rejected below). The single entry echoes the
				// requested key with the PriceBar[] window as its value, mirroring the
				// one-entry-per-series shape a provider hands back. Bars are returned
				// even on a MISS so the resolver can hand back best-effort data when a
				// gap turns out to be unfetchable.
				const { ticker, metric, granularity, from, to } = parseRangeKey(key);
				if (granularity === undefined) {
					return {
						status: CacheResponseStatus.ERROR,
						error:
							"Abbreviated key has no granularity, cache doesn't support abbreviations",
						entries: [],
						missing: [],
					};
				}
				const bars = this.readRangeBars(
					rangeTable(granularity),
					ticker,
					metric,
					from,
					to,
				);
				const entries =
					bars.length === 0 ? [] : [{ key, timestamp, value: bars }];

				// An unbounded window (either bound absent) can't be checked against
				// finite coverage buckets, so fall back to a plain presence test. The
				// resolver always fills both bounds; this path is only a direct
				// windowless cache read (e.g. a debug inspection).
				if (from === undefined || to === undefined) {
					return bars.length === 0
						? { status: CacheResponseStatus.MISS, entries, missing: [] }
						: { status: CacheResponseStatus.HIT, entries, missing: [] };
				}

				// Classify the window against the coverage buckets (no clock — "now" is
				// only the `to` bound). An empty week in the window is a real hole
				// (MISS); the still-forming current week is a PARTIAL the resolver
				// serves as-is; a window reaching before our earliest data is forgiven.
				const buckets = this.readCoverageBuckets(ticker, metric, granularity);
				const { partial, missing } = classifyCoverage(from, to, buckets);
				const missingKeys = missing.map((g) =>
					priceRangeKey(ticker, metric, g.start, g.end, granularity),
				);
				const status =
					missingKeys.length > 0
						? CacheResponseStatus.MISS
						: partial.length > 0
							? CacheResponseStatus.PARTIAL
							: CacheResponseStatus.HIT;
				return { status, entries, missing: missingKeys };
			}
			const { ticker, metric, period } = parsePointKey(key);
			if (period === undefined) {
				// An abbreviated key has no stored identity until the resolver fills the
				// default period. Canonicalization is its job, not the cache's (yet), so
				// report a miss rather than guessing which period the caller meant.
				return {
					status: CacheResponseStatus.ERROR,
					error:
						"Abbreviated key has no period, cache doesn't support abbreviations",
					entries: [],
				};
			}
			if (metric === ALL_METRICS) {
				// Wildcard read: expand into one entry per metric stored for this
				// ticker+period, each keyed by its own canonical point key so a caller
				// can treat every entry exactly like a plain point HIT. An empty result
				// is a MISS with no entries — the caller can't tell "no metrics cached"
				// from "wrong period" any other way.
				const rows = this.db.all(
					"SELECT metric, value FROM point_metric WHERE ticker=$t AND period=$p",
					{ $t: ticker, $p: period },
				);
				if (rows.length === 0) {
					return { status: CacheResponseStatus.MISS, entries: [] };
				}
				return {
					status: CacheResponseStatus.HIT,
					entries: rows.map((r) => ({
						key: fundamentalsKey(ticker, r.metric as string, period),
						timestamp,
						value: JSON.parse(r.value as string),
					})),
				};
			}
			const row = this.db.get(
				"SELECT value FROM point_metric WHERE ticker=$t AND metric=$m AND period=$p",
				{ $t: ticker, $m: metric, $p: period },
			);
			if (row === undefined) {
				return { status: CacheResponseStatus.MISS, entries: [] };
			}
			return {
				status: CacheResponseStatus.HIT,
				entries: [{ key, timestamp, value: JSON.parse(row.value as string) }],
			};
		} catch (error) {
			return {
				status: CacheResponseStatus.ERROR,
				error: (error as Error).message,
				entries: [],
			};
		}
	}

	// Stores a batch — the same WriteEntry[] a provider's `fetch` returns. Each
	// entry is stored independently: a failure is recorded but doesn't stop the
	// rest, so a mostly-good batch still persists. `error` aggregates whatever went
	// wrong (empty response means all entries stored).
	async put(entries: WriteEntry[]): Promise<CachePutResponse> {
		const errors: string[] = [];
		for (const entry of entries) {
			const error = this.putOne(entry);
			if (error) errors.push(error);
		}
		return errors.length > 0 ? { error: errors.join("; ") } : {};
	}

	// Stores a single entry, dispatched by its key kind. Returns an error message
	// on failure, or undefined on success. Synchronous — the underlying OO1 API is.
	private putOne(entry: WriteEntry): string | undefined {
		try {
			if (isTickersQuery(entry.key)) {
				// The universe arrives as one bulk fact; fan it out to one row per
				// symbol so cross-provider `source` arrays can union on conflict. Only
				// the bare `tickers` is storable — a `tickers.<class>` filter is a
				// read-only view of that same set, so writing one is a bug upstream.
				if (entry.key !== TICKERS_QUERY) {
					return `Refusing to store a filtered tickers query (read-only): ${entry.key}`;
				}
				this.writeTickerListings(entry.value as TickerListing[]);
				return undefined;
			}
			if (isRangedKey(entry.key)) {
				// A range entry's value is the whole PriceBar[] series (as a provider
				// hands it back); fan it out to one row per bar so sub-window reads are
				// plain date scans. The key's from/to are ignored on write — each bar
				// carries its own date, and providers write the windowless key anyway.
				const { ticker, metric, granularity } = parseRangeKey(entry.key);
				const bars = entry.value;
				if (!Array.isArray(bars)) {
					return `Range entry value must be a PriceBar[]: ${entry.key}`;
				}
				if (granularity === undefined) {
					// Providers hand back fully canonical keys, so a missing granularity
					// here is a real bug upstream, not an abbreviation to tolerate.
					return `Refusing to store range entry without a granularity: ${entry.key}`;
				}
				this.writeRangeBars(
					rangeTable(granularity),
					ticker,
					metric,
					bars as PriceBar[],
				);
				// Record which calendar periods this fetch completed, derived from the
				// bars themselves (see writeCoverage). This is the cache's private
				// business — providers still hand back the bare windowless key.
				this.writeCoverage(ticker, metric, granularity, bars as PriceBar[]);
				return undefined;
			}
			const { ticker, metric, period } = parsePointKey(entry.key);
			if (period === undefined) {
				// Providers hand back fully canonical keys, so a missing period here is
				// a real bug upstream, not an abbreviation to tolerate.
				return `Refusing to store point entry without a period: ${entry.key}`;
			}
			this.db.exec(
				`INSERT INTO point_metric (ticker, metric, period, value, fetched_at)
         VALUES ($t, $m, $p, $v, $ts)
         ON CONFLICT(ticker, metric, period)
         DO UPDATE SET value = excluded.value, fetched_at = excluded.fetched_at`,
				{
					$t: ticker,
					$m: metric,
					$p: period,
					$v: JSON.stringify(entry.value),
					$ts: Date.now(),
				},
			);
			return undefined;
		} catch (error) {
			return (error as Error).message;
		}
	}

	async delete(key: AllTickerMetricKey): Promise<CacheDeleteResponse> {
		try {
			if (isTickersQuery(key)) {
				// The universe is one bulk fact, so it's only ever dropped whole (the
				// delete-side counterpart of `put`'s `writeTickerListings`). A
				// `tickers.<class>` filter is a read-only view — deleting a slice of the
				// bulk fact isn't meaningful — so refuse it rather than silently wipe
				// the whole table.
				if (key !== TICKERS_QUERY) {
					return {
						deleted: 0,
						error: `Cannot delete a filtered tickers slice (read-only): ${key}`,
					};
				}
				this.db.exec("DELETE FROM ticker_listing");
				return { deleted: this.db.changes() };
			}
			if (isRangedKey(key)) {
				// Drop bars in the key's window — the delete-side counterpart of the
				// ranged read. Unlike get/put, an abbreviated key (no granularity) is
				// honored rather than refused: a delete removes everything the key
				// *covers*, and `@VOO.price` covers the ticker's price at every
				// granularity, so it fans across all three tables. from/to bound the
				// window the same way in each; both absent drops the whole series.
				const { ticker, metric, granularity, from, to } = parseRangeKey(key);
				const tables =
					granularity === undefined
						? GRANULARITIES.map(rangeTable)
						: [rangeTable(granularity)];
				let where = "ticker=$t AND metric=$m";
				const bind: Record<string, string> = { $t: ticker, $m: metric };
				if (from !== undefined) {
					where += " AND date >= $from";
					bind.$from = from;
				}
				if (to !== undefined) {
					where += " AND date <= $to";
					bind.$to = to;
				}
				let deleted = 0;
				for (const table of tables) {
					this.db.exec(`DELETE FROM ${table} WHERE ${where}`, bind);
					deleted += this.db.changes();
				}
				// Forget coverage for the affected granularity(ies) too, so a later
				// read re-fetches rather than trusting coverage for bars we just
				// removed. Cleared whole regardless of from/to: over-clearing only
				// costs a re-fetch, it never serves stale data. Not added to `deleted`
				// (that counts bar rows, the caller-visible unit).
				const granularities =
					granularity === undefined ? GRANULARITIES : [granularity];
				for (const g of granularities) {
					this.db.exec(
						"DELETE FROM range_coverage WHERE ticker=$t AND metric=$m AND granularity=$g",
						{ $t: ticker, $m: metric, $g: g },
					);
				}
				return { deleted };
			}
			const { ticker, metric, period } = parsePointKey(key);
			if (period === undefined) {
				// Same reasoning as `get`: an abbreviated key has no stored identity
				// until the resolver fills the period, so refuse rather than guess
				// which rows the caller meant to drop.
				return {
					deleted: 0,
					error: "Abbreviated key has no period, cache doesn't support abbreviations",
				};
			}
			if (metric === ALL_METRICS) {
				// Wildcard delete: drop every metric stored for this ticker+period,
				// the write-side counterpart of the `all` wildcard read.
				this.db.exec("DELETE FROM point_metric WHERE ticker=$t AND period=$p", {
					$t: ticker,
					$p: period,
				});
			} else {
				this.db.exec(
					"DELETE FROM point_metric WHERE ticker=$t AND metric=$m AND period=$p",
					{ $t: ticker, $m: metric, $p: period },
				);
			}
			return { deleted: this.db.changes() };
		} catch (error) {
			return { deleted: 0, error: (error as Error).message };
		}
	}

	// Reads the fanned-out bars back into a PriceBar[], newest-last. The optional
	// from/to bound the scan (inclusive); either absent leaves that side open, so
	// no bounds returns the whole stored series. ISO dates sort lexically, so the
	// bounds and the ORDER BY are plain string comparisons — the reason the readme
	// mandates the `YYYY-MM-DD` form. `table` is a fixed name from `rangeTable`,
	// never a raw key segment, so interpolating it into the SQL is safe.
	private readRangeBars(
		table: string,
		ticker: string,
		metric: string,
		from?: string,
		to?: string,
	): PriceBar[] {
		let sql = `SELECT date, open, high, low, close, adj_close, volume FROM ${table} WHERE ticker=$t AND metric=$m`;
		const bind: Record<string, string> = { $t: ticker, $m: metric };
		if (from !== undefined) {
			sql += " AND date >= $from";
			bind.$from = from;
		}
		if (to !== undefined) {
			sql += " AND date <= $to";
			bind.$to = to;
		}
		sql += " ORDER BY date";
		return this.db.all(sql, bind).map(rowToPriceBar);
	}

	// Upserts a fanned-out series, one row per bar, in a single transaction over a
	// prepared statement — a warmed price history is thousands of bars, so per-row
	// implicit transactions and re-parses would dominate (same reasoning as
	// writeTickerListings). On a re-fetch the same (ticker, metric, date) row is
	// overwritten. A bar missing its two guaranteed fields (`date`, `close`) is
	// skipped rather than stored as a NOT NULL violation that fails the batch;
	// the absent best-effort fields bind as NULL.
	private writeRangeBars(
		table: string,
		ticker: string,
		metric: string,
		bars: PriceBar[],
	): void {
		const ts = Date.now();
		const stmt = this.db.prepare(
			`INSERT INTO ${table} (ticker, metric, date, open, high, low, close, adj_close, volume, fetched_at)
       VALUES ($t, $m, $d, $o, $h, $l, $c, $a, $v, $ts)
       ON CONFLICT(ticker, metric, date) DO UPDATE SET
         open       = excluded.open,
         high       = excluded.high,
         low        = excluded.low,
         close      = excluded.close,
         adj_close  = excluded.adj_close,
         volume     = excluded.volume,
         fetched_at = excluded.fetched_at`,
		);
		try {
			this.db.transaction(() => {
				for (const bar of bars) {
					if (
						bar == null ||
						typeof bar.date !== "string" ||
						typeof bar.close !== "number"
					) {
						continue;
					}
					stmt.run({
						$t: ticker,
						$m: metric,
						$d: bar.date,
						$o: bar.open ?? null,
						$h: bar.high ?? null,
						$l: bar.low ?? null,
						$c: bar.close,
						$a: bar.adjClose ?? null,
						$v: bar.volume ?? null,
						$ts: ts,
					});
				}
			});
		} finally {
			stmt.finalize();
		}
	}

	// The completed calendar buckets stored for a series (see COVERAGE_SCHEMA).
	// Order is irrelevant — classifyCoverage turns them back into intervals and
	// merges them — so this is a plain unordered read. An uncovered series comes
	// back empty.
	private readCoverageBuckets(
		ticker: string,
		metric: string,
		granularity: Granularity,
	): string[] {
		const rows = this.db.all(
			"SELECT bucket FROM range_coverage WHERE ticker=$t AND metric=$m AND granularity=$g",
			{ $t: ticker, $m: metric, $g: granularity },
		);
		return rows.map((r) => r.bucket as string);
	}

	// Records the calendar periods a just-stored series completed. The span is
	// taken naively from the bars' own dates (min..max): a provider hands back
	// everything it has for the window in one shot, so that span is treated as
	// fully fetched — weekends and holidays inside it are genuine non-trading
	// days, not gaps. `calendarBuckets` tiles the span into the minimal set of
	// year/month/day buckets (whole interior periods roll up; the partial edges
	// land as day buckets), and each is upserted. An empty / dateless series
	// records nothing. One transaction over a prepared statement, matching
	// writeRangeBars.
	private writeCoverage(
		ticker: string,
		metric: string,
		granularity: Granularity,
		bars: PriceBar[],
	): void {
		let min: string | undefined;
		let max: string | undefined;
		for (const bar of bars) {
			if (bar == null || typeof bar.date !== "string") continue;
			if (min === undefined || bar.date < min) min = bar.date;
			if (max === undefined || bar.date > max) max = bar.date;
		}
		if (min === undefined || max === undefined) return;

		const stmt = this.db.prepare(
			`INSERT INTO range_coverage (ticker, metric, granularity, bucket)
       VALUES ($t, $m, $g, $b)
       ON CONFLICT(ticker, metric, granularity, bucket) DO NOTHING`,
		);
		try {
			this.db.transaction(() => {
				for (const bucket of calendarBuckets(min!, max!)) {
					stmt.run({ $t: ticker, $m: metric, $g: granularity, $b: bucket });
				}
			});
		} finally {
			stmt.finalize();
		}
	}

	// Reads the cached universe back into TickerListings. With no `filter` the
	// whole universe is returned; a `filter` narrows it to a single instrument
	// class (the `tickers.<class>` query) with a WHERE on the stored `type`
	// column, so the class filter is a plain index-free scan of the same table.
	// `source` is stored as a JSON array; `type` is always present, while the
	// best-effort columns (`name`/`exchange`) come back NULL when the provider
	// never supplied them, so they're re-omitted rather than set to null.
	private readTickerListings(filter?: TickerType): TickerListing[] {
		const rows =
			filter === undefined
				? this.db.all(
					"SELECT symbol, source, name, exchange, type FROM ticker_listing",
				)
				: this.db.all(
					"SELECT symbol, source, name, exchange, type FROM ticker_listing WHERE type = $type",
					{ $type: filter },
				);
		return rows.map((r) => {
			const listing: TickerListing = {
				symbol: r.symbol as string,
				source: JSON.parse(r.source as string),
				type: r.type as TickerListing["type"],
			};
			if (r.name != null) listing.name = r.name as string;
			if (r.exchange != null) listing.exchange = r.exchange as string;
			return listing;
		});
	}

	// By the time a symbol reaches the cache it must be a valid PortfolioScript
	// identifier: letters, digits, and "_" only. Providers translate the
	// exchange spellings ("BRK.B", "BF-B") through normalizeSymbol before
	// handing listings over, so a symbol failing this arrived un-normalized —
	// storing it would poison the universe with names the DSL can't reference.
	private static readonly VALID_SYMBOL = /^[A-Za-z0-9_]+$/;

	// Upserts a batch of listings, one row per symbol. On a symbol already present
	// the `source` arrays are unioned in SQL (json_each + UNION dedupes) so a
	// symbol served by several providers stays traceable to all of them; `type` is
	// always present so it's overwritten outright, while the best-effort columns
	// (`name`/`exchange`) are only overwritten when the incoming value is non-null
	// (COALESCE), so a provider that omits `name` can't blank a known one. Runs in
	// one transaction over a single prepared statement — the universe is ~14k rows,
	// so per-row implicit transactions and re-parses would dominate. An invalid
	// symbol is skipped, not fatal: one exotic listing shouldn't cost the rest of
	// the universe, and the DSL couldn't have named it anyway.
	private writeTickerListings(listings: TickerListing[]): void {
		const ts = Date.now();
		const stmt = this.db.prepare(
			`INSERT INTO ticker_listing (symbol, source, name, exchange, type, fetched_at)
       VALUES ($sym, $src, $name, $exch, $type, $ts)
       ON CONFLICT(symbol) DO UPDATE SET
         source = (
           SELECT json_group_array(v) FROM (
             SELECT value AS v FROM json_each(ticker_listing.source)
             UNION
             SELECT value FROM json_each(excluded.source)
           )
         ),
         name       = COALESCE(excluded.name, ticker_listing.name),
         exchange   = COALESCE(excluded.exchange, ticker_listing.exchange),
         type       = excluded.type,
         fetched_at = excluded.fetched_at`,
		);
		try {
			this.db.transaction(() => {
				for (const l of listings) {
					if (!SqliteTickerCache.VALID_SYMBOL.test(l.symbol)) continue;
					stmt.run({
						$sym: l.symbol,
						$src: JSON.stringify(l.source),
						$name: l.name ?? null,
						$exch: l.exchange ?? null,
						$type: l.type,
						$ts: ts,
					});
				}
			});
		} finally {
			stmt.finalize();
		}
	}
}
