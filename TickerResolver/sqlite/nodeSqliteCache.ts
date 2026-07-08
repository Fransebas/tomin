import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { SqliteTickerCache } from "./SqliteTickerCache";

// A Node-opened cache plus the two lifecycle hooks Node needs. sqlite-wasm has
// no filesystem VFS under Node — the DB lives in WASM memory — so durability is
// explicit: `flush()` writes the current image to disk, `close()` releases it.
export type NodePointCache = {
  cache: SqliteTickerCache;
  // Persist the current DB image to `path`. No-op when opened without a path.
  flush: () => void;
  close: () => void;
};

// The WASM module is expensive to init and safe to share, so do it once.
let sqlite3Promise: Promise<Sqlite3Static> | undefined;
function getSqlite3(): Promise<Sqlite3Static> {
  return (sqlite3Promise ??= sqlite3InitModule());
}

// Opens a point-metric cache in Node. When `path` is given and already exists,
// its bytes are deserialized into the connection at startup; call `flush()` to
// write changes back. Omit `path` for a throwaway in-memory cache (tests).
export async function openNodePointCache(path?: string): Promise<NodePointCache> {
  const sqlite3 = await getSqlite3();
  const { capi, wasm } = sqlite3;
  const db = new sqlite3.oo1.DB(":memory:");

  if (path !== undefined && existsSync(path)) {
    // Copy into a plain Uint8Array: readFileSync returns a Buffer over a shared
    // pool, which allocFromTypedArray mis-sizes.
    const bytes = new Uint8Array(readFileSync(path));
    // Hand the file image to SQLite as this connection's backing store. The
    // pointer is sqlite3-allocated; FREEONCLOSE lets SQLite reclaim it on
    // close, RESIZEABLE lets the in-memory db grow past the file size.
    const ptr = wasm.allocFromTypedArray(bytes);
    db.checkRc(
      capi.sqlite3_deserialize(
        db,
        "main",
        ptr,
        bytes.length,
        bytes.length,
        capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE,
      ),
    );
  }

  const cache = SqliteTickerCache.create(db);

  const flush = () => {
    if (path === undefined) return;
    writeFileSync(path, capi.sqlite3_js_db_export(db));
  };

  return { cache, flush, close: () => db.close() };
}
