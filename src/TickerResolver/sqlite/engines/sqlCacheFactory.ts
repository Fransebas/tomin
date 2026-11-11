import type { CacheHandle } from "./CacheHandle";

// Which runtime/opener backs the point cache:
//   "node" — sqlite-wasm OO1, in-memory image + node:fs flush (dev, vitest)
//   "bun"  — native bun:sqlite (the compiled binary)
//   "web"  — sqlite-wasm OO1 over OPFS (the browser build)
// ("node" and "web" share the WASM engine but differ in how they persist.) All
// three produce the same CacheHandle shape, so nothing downstream cares which ran.
export type SqlFlavor = "node" | "bun" | "web";

// Pick the flavor for the current runtime. Bun defines a global `Bun`; Node
// exposes `process.versions.node`; a browser has neither, so it falls through
// to "web". (Bun also sets process.versions.node, so it must be checked first.)
function detectFlavor(): SqlFlavor {
	if (typeof (globalThis as { Bun?: unknown }).Bun !== "undefined") return "bun";
	if (typeof process !== "undefined" && process.versions?.node) return "node";
	return "web";
}

// Factory that opens a point cache on the right SQL engine for the current
// runtime — the one place that decides between the openers. Defaults to
// auto-detection, but an explicit `flavor` can force one (e.g. tests). `path`
// is the DB file path for node/bun and the OPFS filename for web. The engine
// modules are imported dynamically so Node never resolves `bun:sqlite`, the Bun
// binary never inits the WASM module, and a web bundle never pulls node:fs.
export async function createSqlCache(
	path?: string,
	flavor: SqlFlavor = detectFlavor(),
): Promise<CacheHandle> {
	if (flavor === "bun") {
		const { openBunPointCache } = await import("./bunSqliteCache.js");
		return openBunPointCache(path);
	}
	if (flavor === "web") {
		const { openBrowserPointCache } = await import("./browserSqliteCache.js");
		return openBrowserPointCache(path !== undefined ? { filename: path } : undefined);
	}
	const { openNodePointCache } = await import("./nodeSqliteCache.js");
	return openNodePointCache(path);
}
