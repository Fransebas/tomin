// ---- Branded key types ----
// Two distinct brands: a point key and a range key. Both go through `get`.

import { PointTickerMetricKey, RangedTickerMetricKey, AllTickerMetricKey, isRangedKey, isTickersQuery, TickerResolver, ResolvedFacts, TickerMap, addPointFact, isPointKey, TickersQuery, WriteEntry } from "./models";
import { CacheResponseStatus, CacheResponse, TickerCache } from "./TickerCache";
import { TickerDataProvider, TickerListing } from "./TickerDataProvider";

export function resolveKeyDefaults(
	key: AllTickerMetricKey,
): AllTickerMetricKey {
	if (isRangedKey(key)) {
		// TODO
		return key;
	}
	// TODO
	return key;
}

// Maps either tier's response — a cache `CacheResponse` or a provider's raw
// `WriteEntry[]` — onto the resolver's response shape. Both tiers speak the same
// `WriteEntry`, so a single mapping serves both; the only difference is that the
// cache wraps its entries in a hit/miss envelope, which we unwrap here.
//
// Pure by design: it only reshapes entries and never reads or writes the cache or
// provider. Which shape comes back is decided by the key, not the source —
//   - TICKERS_QUERY -> the whole investable universe (one bulk entry's value)
//   - any point key -> the nested ticker -> metric -> period facts map
export function toResolverResponse(
	key: AllTickerMetricKey,
	response: CacheResponse | WriteEntry[],
): ResolvedFacts | TickerListing[] {
	// The cache wraps its entries in a hit/miss envelope; the provider returns them
	// bare. Unwrap to the shared WriteEntry[], then multiplex on the key kind — each
	// branch only routes; the per-kind mapper below does the actual reshaping.
	const entries = Array.isArray(response) ? response : response.entries;

	switch (keyKind(key)) {
		case "universe":
			return toListings(entries);
		case "point":
			return toFacts(entries);
		case "range":
			// Ranged reads share `get`'s flow, but the response mapping isn't done
			// yet — range caching is still deferred.
			throw new Error(`Ranged reads are not yet implemented: ${key}`);
	}
}

// Classifies a key into the response family it maps to. A tickers query is
// tested first because isPointKey treats the lowercase `tickers`/`tickers.etf`
// string as a point key.
function keyKind(key: AllTickerMetricKey): "universe" | "point" | "range" {
	if (isTickersQuery(key)) return "universe";
	if (isRangedKey(key)) return "range";
	return "point";
}

// The universe is one bulk entry whose `value` is the whole listing set — not a
// per-ticker fact, so it bypasses the fact map entirely.
function toListings(entries: WriteEntry[]): TickerListing[] {
	return (entries[0]?.value ?? []) as TickerListing[];
}

// Folds point entries into the nested ticker -> metric -> period facts map. A
// plain point result is a single entry; a wildcard (`all`) result and a
// co-fetched provider batch carry several — all fold the same way. Non-point
// entries (e.g. ranged neighbours riding along a batch) are skipped.
function toFacts(entries: WriteEntry[]): ResolvedFacts {
	const data: TickerMap = {};
	for (const e of entries) {
		if (isPointKey(e.key)) {
			addPointFact(data, e.key, e.value);
		}
	}
	return { data };
}

export class TickerResolverImp implements TickerResolver {
	constructor(
		private provider: TickerDataProvider,
		private cache: TickerCache,
	) { }

	get(key: PointTickerMetricKey): Promise<ResolvedFacts>;
	get(query: TickersQuery): Promise<TickerListing[]>;
	get(key: RangedTickerMetricKey): Promise<any>;
	async get(
		key: AllTickerMetricKey,
	): Promise<ResolvedFacts | TickerListing[]> {
		key = resolveKeyDefaults(key);
		let cacheResponse = await this.cache.get(key);
		if (cacheResponse.status === CacheResponseStatus.HIT) {
			return toResolverResponse(key, cacheResponse);
		}
		if (cacheResponse.status === CacheResponseStatus.ERROR) {
			// TODO: for now errors are simply pass-through. We should hanlde each case.
			console.error(`Cache error for key ${key}: ${cacheResponse.error}`);
		}
		let entries = await this.provider.fetch(key);
		// Fetch output IS the cache's write shape, so it goes straight in — one batch
		// put, no per-entry loop or mapping.
		const response = await this.cache.put(entries);
		if (response.error) {
			console.error(`Cache put error for key ${key}: ${response.error}`);
		}
		return toResolverResponse(key, entries);
	}

	async getBatch(keys: (PointTickerMetricKey | RangedTickerMetricKey)[]) {
		throw new Error("Method not implemented.");
	}

	// Hands back a debug view exposing this resolver's provider and cache, so the
	// CLI (and tests) can inspect each tier directly. Not part of `TickerResolver`
	// on purpose — a debug handle is an implementation affordance.
	//
	// Guarded so it can't be reached from normal app code: only tests (Vitest sets
	// VITEST) and the CLI (which opts in via ETF_ALLOW_DEBUG) may open one.
	debug(): TickerResolverDebug {
		assertDebugAllowed();
		return new TickerResolverDebug(this.provider, this.cache);
	}
}

// The debug view is meant for the CLI and tests only. There's no way in
// TypeScript to restrict a call by caller file, so we gate at runtime on an
// explicit opt-in: Vitest sets VITEST automatically, and the CLI sets
// ETF_ALLOW_DEBUG itself. Anything else throws.
function assertDebugAllowed(): void {
	const allowed = !!process.env.VITEST || !!process.env.ETF_ALLOW_DEBUG;
	if (!allowed) {
		throw new Error(
			"TickerResolver.debug() is restricted to the CLI and tests. " +
			"Set ETF_ALLOW_DEBUG to opt in.",
		);
	}
}

// A window onto the two tiers a resolver normally hides. It just makes the
// provider and cache public so callers can print debug info and poke at each
// side directly.
export class TickerResolverDebug {
	constructor(
		public readonly provider: TickerDataProvider,
		public readonly cache: TickerCache,
	) { }
}
