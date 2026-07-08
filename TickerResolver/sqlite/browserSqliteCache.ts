import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { SqliteTickerCache } from "./SqliteTickerCache";

// A browser-opened cache. There is no `flush()` counterpart to the Node
// factory: the OPFS SAHPool VFS writes straight through to Origin-Private File
// System storage, so every put is already durable across reloads.
export type BrowserPointCache = {
  cache: SqliteTickerCache;
  close: () => void;
};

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
}): Promise<BrowserPointCache> {
  const sqlite3 = await getSqlite3();
  const poolUtil = await sqlite3.installOpfsSAHPoolVfs({
    directory: opts?.directory,
  });
  const db = new poolUtil.OpfsSAHPoolDb(opts?.filename ?? "/ticker-cache.sqlite");
  const cache = SqliteTickerCache.create(db);
  return { cache, close: () => db.close() };
}
