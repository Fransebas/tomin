import type { Database } from "@sqlite.org/sqlite-wasm";
import {
  PointTickerMetricKey,
  RangedTickerMetricKey,
  isRangedKey,
  parsePointKey,
} from "../TickerResolver";
import {
  CacheEntry,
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
        return { key, status: CacheResponseStatus.ERROR, timestamp, error: "Abbreviated key has no period, cache doesn't support abbreviations" };
      }
      const row = this.db.selectObject(
        "SELECT value FROM point_metric WHERE ticker=$t AND metric=$m AND period=$p",
        { $t: ticker, $m: metric, $p: period },
      );
      if (row === undefined) {
        return { key, status: CacheResponseStatus.MISS, timestamp };
      }
      return {
        key,
        status: CacheResponseStatus.HIT,
        timestamp,
        value: JSON.parse(row.value as string),
      };
    } catch (error) {
      return {
        key,
        status: CacheResponseStatus.ERROR,
        timestamp,
        error: (error as Error).message,
      };
    }
  }

  async getRange(key: RangedTickerMetricKey): Promise<CacheResponse> {
    // Range caching is deferred. Report a miss (not an error) so once the
    // resolver's getRange is wired up it can fall through to the provider
    // instead of treating the unimplemented store as a hard failure.
    return { key, status: CacheResponseStatus.MISS, timestamp: Date.now() };
  }

  async put(entry: CacheEntry): Promise<CachePutResponse> {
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
        return { error: `Refusing to store point entry without a period: ${entry.key}` };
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
}
