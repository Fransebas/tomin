// ---- Branded key types ----
// Two distinct brands: a point key and a range key. Both go through `get`.

import { PointTickerMetricKey, RangedTickerMetricKey, AllTickerMetricKey, isRangedKey, isTickersQuery, ResolvedFacts, TickerMap, addPointFact, isPointKey, TickersQuery, WriteEntry, parsePointKey, fundamentalsKey, latestSettledQuarter, LATEST_PERIOD, parseRangeKey, Granularity, isoDateFromMillis, priceRangeKey, PriceBar } from "./models";
import { isEtfMetric } from "./metrics";
import { CacheResponseStatus, CacheResponse, TickerCache } from "./TickerCache";
import { TickerDataProvider, TickerListing } from "./TickerDataProvider";

// Fills the defaults an abbreviated key omitted, so the cache only ever sees
// canonical keys (policies are not keys — see the readme). Today that means
// one thing: a point key with no period gets the latest settled quarter.
// `today` is injectable for tests; callers use the real clock.
export function resolveKeyDefaults(
	key: AllTickerMetricKey,
	today: Date = new Date(),
): AllTickerMetricKey {
	// A tickers query is already canonical, and it would fail point-key parsing
	// (lowercase prefix), so it must be recognized before the point branch.
	if (isTickersQuery(key)) return key;
	if (isRangedKey(key)) {
		let { ticker, metric, granularity, from, to } = parseRangeKey(key);
		if (granularity == null) {
			granularity = Granularity.Daily
		}
		if (to == null) {
			to = isoDateFromMillis(today.getTime());
		}
		if (from == null) {
			from = isoDateFromMillis(new Date(today).setFullYear(today.getFullYear() - 10));
		}
		return priceRangeKey(ticker, metric, from, to, granularity);
	}
	const { ticker, metric, period } = parsePointKey(key);
	// An ETF fact (holdings, sectors, ...) has no history upstream: the issuer
	// publishes only the current basket. Its one period is LATEST — both when the
	// key omits the period and when it spells it out. Any other period is a
	// request we cannot honour, and answering with the current basket under a past
	// quarter's key would quietly fabricate history, so refuse it.
	if (isEtfMetric(metric)) {
		if (period !== undefined && period !== LATEST_PERIOD) {
			throw new Error(
				`"${metric}" has no history: ${ticker}.${metric} exists only at ${LATEST_PERIOD}, got period "${period}"`,
			);
		}
		return fundamentalsKey(ticker, metric, LATEST_PERIOD);
	}
	if (period !== undefined) return key;
	return fundamentalsKey(ticker, metric, latestSettledQuarter(today));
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
	resolvedQueries: Record<string, AllTickerMetricKey>
): PointQueryResponse | TickerQueryResponse | RangeQueryResponse {
	// The cache wraps its entries in a hit/miss envelope; the provider returns them
	// bare. Unwrap to the shared WriteEntry[], then multiplex on the key kind — each
	// branch only routes; the per-kind mapper below does the actual reshaping.
	const entries = Array.isArray(response) ? response : response.entries;

	switch (keyKind(key)) {
		case "universe":
			return {
				resolved: resolvedQueries,
				listing: toListings(entries),
			}
		case "point":
			return {
				resolved: resolvedQueries,
				...toFacts(entries)
			};
		case "range":
			return {
				resolved: resolvedQueries,
				series : toRange(entries),
			};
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

function toRange(entries: WriteEntry[]): PriceBar[] {
	return (entries[0]?.value ?? []) as PriceBar[];
}

export type ResolverResponse = {
	// requested key -> canonical key, like the CNAME echo in a DNS answer.
	// Identity for keys that were already canonical.
	resolved: Record<string, AllTickerMetricKey>;
}

export type PointQueryResponse = ResolverResponse & ResolvedFacts;

export type TickerQueryResponse = ResolverResponse & {
	listing: TickerListing[]
};

export type RangeQueryResponse = ResolverResponse & {
	series: PriceBar[]
};

export class TickerResolverImp implements TickerResolver {
	constructor(
		private provider: TickerDataProvider,
		private cache: TickerCache,
	) { }

	get(key: PointTickerMetricKey): Promise<PointQueryResponse>;
	get(query: TickersQuery): Promise<TickerQueryResponse>;
	get(key: RangedTickerMetricKey): Promise<RangeQueryResponse>;
	async get(
		key: AllTickerMetricKey,
	): Promise<PointQueryResponse | TickerQueryResponse | RangeQueryResponse> {
		let resolvedQueries: Record<string, AllTickerMetricKey> = {};
		let resolvedKey = resolveKeyDefaults(key);
		resolvedQueries[key] = resolvedKey;

		if (keyKind(key) === "range") {
			// TODO: for now we will always fetch the range from the provider.
			// We need to hanlde gaps in the cache and fetch only the missing data from the provider.
			let entries = await this.provider.fetch(resolvedKey);
			await this.cache.put(entries);
			return toResolverResponse(resolvedKey, entries, resolvedQueries);
		}

		let cacheResponse = await this.cache.get(resolvedKey);
		if (cacheResponse.status === CacheResponseStatus.HIT) {
			return toResolverResponse(resolvedKey, cacheResponse, resolvedQueries);
		}
		if (cacheResponse.status === CacheResponseStatus.ERROR) {
			// TODO: for now errors are simply pass-through. We should hanlde each case.
			console.error(`Cache error for key ${resolvedKey}: ${cacheResponse.error}`);
		}
		let entries = await this.provider.fetch(resolvedKey);
		// Fetch output IS the cache's write shape, so it goes straight in — one batch
		// put, no per-entry loop or mapping.
		const response = await this.cache.put(entries);
		if (response.error) {
			console.error(`Cache put error for key ${resolvedKey}: ${response.error}`);
		}
		return toResolverResponse(resolvedKey, entries, resolvedQueries);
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
// The front door the script talks to when it needs a fact about a ticker.
//
// Modelled on a DNS resolver: it takes a key and returns the fact, hiding where
// the answer came from. It is expected to be efficient — backed by a cache so
// repeated lookups don't re-fetch, which is what keeps a script from taking
// forever every run.
//
// It is layered: the client holds one and the server holds one. On a miss a
// resolver recurses to the tier upstream (client -> server -> origin), and
// every tier presents this same interface, so a caller never knows which layer
// actually answered. Abbreviated keys are canonicalized along the way
// (`VOO.revenue` -> `VOO.revenue.2026Q3`).
export interface TickerResolver {
	get(key: PointTickerMetricKey): Promise<PointQueryResponse>;
	// The reserved TICKERS_QUERY: the whole investable universe, cache-first like
	// a point key but returning the listing set directly rather than a fact map —
	// the universe is not a per-ticker fact.
	get(query: TickersQuery): Promise<TickerQueryResponse>;
	// A range key goes through the same door — cache-first, provider on a miss —
	// with the branded key selecting this overload. It returns the cached price
	// series rather than a fact map (range caching is still deferred).
	get(key: RangedTickerMetricKey): Promise<RangeQueryResponse>;

	getBatch(keys: AllTickerMetricKey[]): Promise<any>;
}

