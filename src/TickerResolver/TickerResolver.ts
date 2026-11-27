// ---- Branded key types ----
// Two distinct brands: a point key and a range key. Both go through `get`.

import { PointTickerMetricKey, RangedTickerMetricKey, AllTickerMetricKey, isRangedKey, isTickersQuery, ResolvedFacts, TickerMap, addPointFact, isPointKey, TickersQuery, WriteEntry, parsePointKey, fundamentalsKey, latestSettledQuarter, yesterdayIso, LATEST_PERIOD, parseRangeKey, Granularity, isoDateFromMillis, priceRangeKey, PriceBar, BatchEntry } from "./models";
import { isEtfMetric, isMarketMetric } from "./metrics";
import { CacheResponseStatus, CacheResponse, TickerCache } from "./TickerCache";
import { TickerDataProvider, TickerListing } from "./TickerDataProvider";

export type KeyKind = "universe" | "point" | "range";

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
	// A bare price key (no period) means "the latest settled spot price" —
	// default it to yesterday's day rather than the settled-quarter default.
	// Yesterday (not today) because an in-progress day's price moves intraday and
	// never caches; yesterday's close is final (see yesterdayIso). An explicit
	// period is left as the caller asked; whether that day actually has a bar is a
	// cache/provider question, not something this resolver should assume.
	if (isMarketMetric(metric) && period === undefined) {
		return fundamentalsKey(ticker, metric, yesterdayIso(today));
	}
	if (period !== undefined) return key;
	return fundamentalsKey(ticker, metric, latestSettledQuarter(today));
}

// Maps a tier's `WriteEntry[]` onto the resolver's response shape. Both tiers
// speak the same `WriteEntry` — the provider returns them bare, and a cache HIT is
// unwrapped to them at the call site — so a single mapping serves both.
//
// Pure by design: it only reshapes entries and never reads or writes the cache or
// provider. Which shape comes back is decided by the key, not the source —
//   - TICKERS_QUERY -> the whole investable universe (one bulk entry's value)
//   - any point key -> the nested ticker -> metric -> period facts map
//   - any range key -> the price series
export function toResolverResponse(
	key: AllTickerMetricKey,
	entries: WriteEntry[],
	resolvedKeysMap: Record<string, AllTickerMetricKey>
): PointQueryResponse | TickerQueryResponse | RangeQueryResponse {
	switch (keyKind(key)) {
		case "universe":
			return {
				resolved: resolvedKeysMap,
				listing: (entries[0]?.value ?? []) as TickerListing[],
			};
		case "point":
			return {
				resolved: resolvedKeysMap,
				...toFacts(entries)
			};
		case "range":
			return {
				resolved: resolvedKeysMap,
				series : (entries[0]?.value ?? []) as PriceBar[],
			};
	}
}

export function toResolverBatchResponse(
	keyKind: KeyKind,
	entries: WriteEntry[],
	resolvedKeysMap: Record<string, AllTickerMetricKey>
): RangeBatchResponse {
	switch (keyKind) {
		case "universe":
			throw new Error("Batch response for universe keys is not supported");
		case "point":
			throw new Error("Batch response for point keys is not supported");
		case "range":
			const series: Record<string, PriceBar[]> = {};
			for (const entry of entries) {
				series[entry.key] = (entry.value ?? []) as PriceBar[]
			}
			return {
				resolved: resolvedKeysMap,
				series,
			};
	}
}

// Classifies a key into the response family it maps to. A tickers query is
// tested first because isPointKey treats the lowercase `tickers`/`tickers.etf`
// string as a point key.
function keyKind(key: AllTickerMetricKey): KeyKind {
	if (isTickersQuery(key)) return "universe";
	if (isRangedKey(key)) return "range";
	return "point";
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

// A batched range result: one series per requested key. `resolved` echoes each
// requested key to its canonical form, like the single-key responses.
export type RangeBatchResponse = ResolverResponse & {
	// requested key -> that ticker's price series (whole available window).
	series: Record<string, PriceBar[]>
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
		let resolvedKeysMap: Record<string, AllTickerMetricKey> = {};
		let resolvedKey = resolveKeyDefaults(key);
		resolvedKeysMap[key] = resolvedKey;

		if (keyKind(key) === "range") {
			let resp = await this.cache.get(resolvedKey as RangedTickerMetricKey);
			// HIT (fully covered) and PARTIAL (covered except the still-forming
			// current week — nothing truly absent) both serve straight from cache.
			// Only a MISS — a week with no data at all — triggers a fetch.
			if (resp.status !== CacheResponseStatus.MISS) {
				return toResolverResponse(resolvedKey, resp.entries, resolvedKeysMap);
			}
			// ============================ WARNING ============================
			// On a MISS we are DELIBERATELY not clever: we do NOT look at which
			// sub-ranges the cache says are missing (`resp.missing`) and fetch only
			// those. We refetch the ENTIRE requested window and store it.
			//
			// This is only acceptable because every price provider today IGNORES the
			// requested window and returns the ticker's WHOLE available history in a
			// single call (see providers/*.ts and readme.md "Range fetching"). So
			// asking for one missing month costs exactly the same as asking for
			// everything, and one store fills every gap at once.
			//
			// The day a provider honours the window — fetching only what is asked —
			// this becomes a waste (refetching years to fill a day) and must be
			// replaced with gap-aware fetching driven by `resp.missing`, which the
			// cache already computes for exactly this future.
			// =================================================================
			const fetched = await this.provider.fetch(resolvedKey as RangedTickerMetricKey);
			const putResponse = await this.cache.put(fetched);
			if (putResponse.error) {
				console.error(`Cache put error for key ${resolvedKey}: ${putResponse.error}`);
			}
			return toResolverResponse(resolvedKey, fetched, resolvedKeysMap);
		}

		let cacheResponse = await this.cache.get(resolvedKey);
		if (cacheResponse.status === CacheResponseStatus.HIT) {
			return toResolverResponse(resolvedKey, cacheResponse.entries, resolvedKeysMap);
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
		return toResolverResponse(resolvedKey, entries, resolvedKeysMap);
	}

	async getBatch(keys: (PointTickerMetricKey | RangedTickerMetricKey)[]) {
		const resolvedKeysMap: Record<string, AllTickerMetricKey> = {};
		const resolvedKeys: AllTickerMetricKey[] = [];
		for (const key of keys) {
			if (keyKind(key) !== "range") {
				throw new Error(`getBatch only supports range keys, got ${key}`);
			}
			const resolvedKey = resolveKeyDefaults(key);
			resolvedKeysMap[key] = resolvedKey;
			resolvedKeys.push(resolvedKey);
		}

		let cacheResponses = await this.provider.fetchBatch(resolvedKeys);
		await this.cache.put(cacheResponses);
		return toResolverBatchResponse("range", cacheResponses, resolvedKeysMap);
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
	// `process` doesn't exist in a browser; this method is CLI/test-only, so in a
	// web bundle the guard simply denies (debug() is never a browser code path).
	const env = typeof process !== "undefined" ? process.env : undefined;
	const allowed = !!env?.VITEST || !!env?.ETF_ALLOW_DEBUG;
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

