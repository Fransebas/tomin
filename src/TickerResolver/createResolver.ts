import { createProvider } from "./providers/index.js";
import type { TickerDataProvider } from "./TickerDataProvider.js";
import { AllTickerMetricKey, isTickersQuery } from "./models.js";
import { openNodePointCache } from "./sqlite/nodeSqliteCache.js";
import { TickerResolverImp } from "./TickerResolver.js";

// A factory-built resolver plus the cache lifecycle hooks Node needs. The
// sqlite cache lives in WASM memory, so callers must `flush()` to persist it
// and `close()` to release it — the resolver alone can't stand in for either.
export type ResolverHandle = {
	resolver: TickerResolverImp;
	// Persist the cache image to disk. No-op for an in-memory cache.
	flush: () => void;
	close: () => void;
};

// One place that knows how to assemble a resolver from its two tiers: a
// sqlite cache at `cachePath` backed by the named provider `source`. Lives
// apart from TickerResolver.ts on purpose — the cache opener needs node:fs,
// and the resolver itself stays platform-neutral.
//
// Throws before touching the cache if the source is unknown or its API key
// is missing (see createProvider).
export async function createTickerResolver(
	cachePath: string,
	source: string,
	verbose = false,
): Promise<ResolverHandle> {
	const provider = createProvider(source, verbose);
	const { cache, flush, close } = await openNodePointCache(cachePath);
	return { resolver: new TickerResolverImp(provider, cache), flush, close };
}

// A resolver with no upstream: in-memory cache, and a provider that reports an
// empty ticker universe and throws for any metric fetch. For tests and the
// playground, where scripts don't touch ticker data and nothing should require
// an API key or write to disk.
export async function createOfflineTickerResolver(): Promise<ResolverHandle> {
	const provider = {
		fetch: async (key: AllTickerMetricKey) => {
			if (isTickersQuery(key)) return [{ key, value: [] }];
			throw new Error(
				`offline resolver: no data provider is available (asked for ${key})`,
			);
		},
	} as unknown as TickerDataProvider;
	const { cache, flush, close } = await openNodePointCache();
	return { resolver: new TickerResolverImp(provider, cache), flush, close };
}
