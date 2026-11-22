// Browser-safe sibling of createTickerResolver. Assembles a ResolverHandle from
// the proxy WebDataProvider (which holds no keys and talks only to the host app's
// backend) plus the sqlite-wasm/OPFS cache engine — and, crucially, never imports
// providers/index.ts. That factory statically pulls in the local history DB
// provider (node:sqlite), so touching it would drag Node-only code into the web
// bundle even on paths that never run it. Here the provider and cache engine are
// imported directly, so the bundler only sees browser-safe code.
//
// The result is the same { resolver, flush, close } shape the Node builder
// returns, so EtfMaker.fromHandle can't tell which one assembled it.

import {
	WebDataProvider,
	type WebDataProviderOptions,
} from "./providers/WebDataProvider.js";
import { openBrowserPointCache } from "./sqlite/engines/browserSqliteCache.js";
import { TickerResolverImp } from "./TickerResolver.js";
import type { ResolverHandle } from "./createResolver.js";

export type WebResolverOptions = WebDataProviderOptions & {
	// OPFS filename for the browser cache; defaults inside openBrowserPointCache.
	filename?: string;
};

// Build a resolver backed by the browser sqlite engine and the backend-proxy
// provider. `@sqlite.org/sqlite-wasm` is a peer dependency the host app supplies;
// its WASM loads at runtime from the consumer's install.
export async function createWebTickerResolver(
	opts: WebResolverOptions,
): Promise<ResolverHandle> {
	const { filename, ...providerOptions } = opts;
	const provider = new WebDataProvider(providerOptions);
	const { cache, flush, close } = await openBrowserPointCache(
		filename !== undefined ? { filename } : undefined,
	);
	return { resolver: new TickerResolverImp(provider, cache), flush, close };
}
