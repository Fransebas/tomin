import type { Database } from "@sqlite.org/sqlite-wasm";
import {
	AllTickerMetricKey,
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	TICKERS_QUERY,
	fundamentalsKey,
	isRangedKey,
	isTickersQuery,
	parsePointKey,
	parseTickersFilter,
	WriteEntry,
} from "../models";
import { TickerListing, TickerType } from "../TickerDataProvider";
import {
	CacheDeleteResponse,
	CachePutResponse,
	CacheResponse,
	CacheResponseStatus,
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
const SCHEMA = `
CREATE TABLE IF NOT EXISTS point_metric (
  ticker     TEXT    NOT NULL,
  metric     TEXT    NOT NULL,
  period     TEXT    NOT NULL,
  value      TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL,
  PRIMARY KEY (ticker, metric, period)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS ticker_listing (
  symbol     TEXT    NOT NULL PRIMARY KEY,
  source     TEXT    NOT NULL,
  name       TEXT,
  exchange   TEXT,
  type       TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL
) WITHOUT ROWID;
`;

// The `all` metric is not a stored fact but a wildcard: `AAPL.all.2026Q1` asks
// for every metric held for that ticker in that period, returned as a
// { metric: value } map. It is never written (a provider hands back concrete
// metrics), so it only ever appears on the read path.
const ALL_METRICS = "all";

// A TickerCache backed by SQLite (sqlite-wasm), point metrics only for now.
//
// The class is deliberately runtime-agnostic: it holds an already-opened OO1
// `Database` and never imports anything environment-specific (no OPFS, no
// node:fs). Where that DB comes from — an OPFS SAHPool connection in the
// browser, an in-memory connection seeded from a file in Node — is the caller's
// job (see the `open*` factories). That keeps this one file valid in both.
export class SqliteTickerCache implements TickerCache {
	private constructor(private readonly db: Database) {}

	// Creates the schema (idempotent) and returns the cache.
	static create(db: Database): SqliteTickerCache {
		db.exec(SCHEMA);
		return new SqliteTickerCache(db);
	}

	async get(key: PointTickerMetricKey): Promise<CacheResponse>;
	async get(key: RangedTickerMetricKey): Promise<CacheResponse>;
	async get(query: TickersQuery): Promise<CacheResponse>;
	async get(
		key: AllTickerMetricKey | TickersQuery,
	): Promise<CacheResponse> {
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
				// Range caching is deferred. Report a miss (not an error) so once the
				// resolver's ranged reads are wired up they fall through to the provider
				// instead of treating the unimplemented store as a hard failure.
				return { status: CacheResponseStatus.MISS, entries: [] };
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
				const rows = this.db.selectObjects(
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
			const row = this.db.selectObject(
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
				// Silently ignore ranged entries so a mixed provider batch (a point
				// fetch can co-return neighbours) still persists its point facts
				// instead of failing wholesale.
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
					bind: {
						$t: ticker,
						$m: metric,
						$p: period,
						$v: JSON.stringify(entry.value),
						$ts: Date.now(),
					},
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
				// Ranged facts aren't stored yet (see `put`/`get`), so there's
				// nothing to remove. Mirror those paths and no-op rather than error.
				return { deleted: 0 };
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
					bind: { $t: ticker, $p: period },
				});
			} else {
				this.db.exec(
					"DELETE FROM point_metric WHERE ticker=$t AND metric=$m AND period=$p",
					{ bind: { $t: ticker, $m: metric, $p: period } },
				);
			}
			return { deleted: this.db.changes() };
		} catch (error) {
			return { deleted: 0, error: (error as Error).message };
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
				? this.db.selectObjects(
						"SELECT symbol, source, name, exchange, type FROM ticker_listing",
					)
				: this.db.selectObjects(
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
					stmt
						.bind({
							$sym: l.symbol,
							$src: JSON.stringify(l.source),
							$name: l.name ?? null,
							$exch: l.exchange ?? null,
							$type: l.type,
							$ts: ts,
						})
						.stepReset();
				}
			});
		} finally {
			stmt.finalize();
		}
	}
}
