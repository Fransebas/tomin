import { Database } from "bun:sqlite";
import { BunSqlDatabase } from "./BunSqlDatabase";
import { SqliteTickerCache } from "../SqliteTickerCache";
import type { CacheHandle } from "./CacheHandle";

// Opens a point-metric cache under the Bun runtime, backed by native
// `bun:sqlite`. Unlike the Node/WASM opener there is no in-memory image to
// deserialize and no flush step: `bun:sqlite` opens the file through SQLite's
// real VFS, so every write is durable immediately. Omit `path` for a throwaway
// in-memory database. Returns the shared CacheHandle so callers (and the
// createSqlCache factory) treat every engine interchangeably — `flush` is a
// no-op kept only for that parity.
//
// Only import this module under Bun: `import "bun:sqlite"` throws under Node.
export function openBunPointCache(path?: string): CacheHandle {
	const db = new Database(path ?? ":memory:", { create: true });
	const cache = SqliteTickerCache.create(new BunSqlDatabase(db));
	return {
		cache,
		flush: () => {},
		close: () => db.close(),
	};
}
