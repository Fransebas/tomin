import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { Oo1SqlDatabase } from "./Oo1SqlDatabase";
import { SqliteTickerCache } from "../SqliteTickerCache";
import type { CacheHandle } from "./CacheHandle";

// The WASM module is expensive to init and safe to share, so do it once.
let sqlite3Promise: Promise<Sqlite3Static> | undefined;
function getSqlite3(): Promise<Sqlite3Static> {
	return (sqlite3Promise ??= sqlite3InitModule());
}

// Opens a point-metric cache in the browser, backed by OPFS via the SAHPool
// VFS. SAHPool is the right persistence choice here because it does not use
// SharedArrayBuffer, so it needs neither a dedicated Worker nor COOP/COEP
// response headers, and works on the main thread. It does require a secure
// context (https / localhost) with OPFS support; `installOpfsSAHPoolVfs`
// rejects otherwise.
//
// `directory` scopes the pool's storage — use distinct names to run isolated
// caches in the same origin. Every file in it is owned by the VFS.
export async function openBrowserPointCache(opts?: {
	filename?: string;
	directory?: string;
}): Promise<CacheHandle> {
	const sqlite3 = await getSqlite3();
	const poolUtil = await sqlite3.installOpfsSAHPoolVfs({
		directory: opts?.directory,
	});
	const db = new poolUtil.OpfsSAHPoolDb(
		opts?.filename ?? "/ticker-cache.sqlite",
	);
	const cache = SqliteTickerCache.create(new Oo1SqlDatabase(db));
	// OPFS writes through to durable storage, so there is nothing to flush — the
	// no-op keeps the CacheHandle shape identical to the other engines'.
	return { cache, flush: () => {}, close: () => db.close() };
}
