import type { Database } from "@sqlite.org/sqlite-wasm";
import {
	AllTickerMetricKey,
	PointTickerMetricKey,
	RangedTickerMetricKey,
	fundamentalsKey,
	isRangedKey,
	parsePointKey,
} from "../TickerResolver";
import {
	CacheDeleteResponse,
	WriteEntry,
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
const SCHEMA = `
CREATE TABLE IF NOT EXISTS point_metric (
  ticker     TEXT    NOT NULL,
  metric     TEXT    NOT NULL,
  period     TEXT    NOT NULL,
  value      TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL,
  PRIMARY KEY (ticker, metric, period)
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

	async get(key: PointTickerMetricKey): Promise<CacheResponse> {
		const timestamp = Date.now();
		try {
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

	async getRange(key: RangedTickerMetricKey): Promise<CacheResponse> {
		// Range caching is deferred. Report a miss (not an error) so once the
		// resolver's getRange is wired up it can fall through to the provider
		// instead of treating the unimplemented store as a hard failure.
		return { status: CacheResponseStatus.MISS, entries: [] };
	}

	async put(entry: WriteEntry): Promise<CachePutResponse> {
		try {
			if (isRangedKey(entry.key)) {
				// Silently ignore ranged entries so a mixed provider batch (a point
				// fetch can co-return neighbours) still persists its point facts
				// instead of failing wholesale.
				return {};
			}
			const { ticker, metric, period } = parsePointKey(entry.key);
			if (period === undefined) {
				// Providers hand back fully canonical keys, so a missing period here is
				// a real bug upstream, not an abbreviation to tolerate.
				return {
					error: `Refusing to store point entry without a period: ${entry.key}`,
				};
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
			return {};
		} catch (error) {
			return { error: (error as Error).message };
		}
	}

	async delete(key: AllTickerMetricKey): Promise<CacheDeleteResponse> {
		try {
			if (isRangedKey(key)) {
				// Ranged facts aren't stored yet (see `put`/`getRange`), so there's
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
}
