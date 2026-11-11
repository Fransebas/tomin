import type { SqliteTickerCache } from "../SqliteTickerCache";

// The common shape every opener returns, so the factory and callers treat all
// three engines interchangeably (parallels ResolverHandle in createResolver).
// `flush` persists the current DB image to disk and `close` releases the
// connection; engines that write through to durable storage (bun:sqlite's
// native VFS, the browser's OPFS) supply a no-op `flush`, while the Node/WASM
// in-memory engine does the real export there.
export type CacheHandle = {
	cache: SqliteTickerCache;
	flush: () => void;
	close: () => void;
};
