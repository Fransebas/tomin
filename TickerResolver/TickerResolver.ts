// ---- Branded key types ----
// Two distinct brands: a point key (get) and a range key (getRange).

import { WriteEntry, CacheResponseStatus, TickerCache } from "./TickerCache";
import { TickerDataProvider } from "./TickerDataProvider";

// Same underlying string, but the types keep them from being mixed up.
export type PointTickerMetricKey = string & { readonly __brand: "CacheKey" };
export type RangedTickerMetricKey = string & {
	readonly __brand: "RangedCacheKey";
};

// ---- Types for the closed-set segments ----
export type Granularity = "daily" | "weekly" | "monthly";

// ---- Basic validators (expand these later) ----
function assertTicker(t: string): void {
	if (!/^[A-Z][A-Z_]*$/.test(t)) throw new Error(`Bad ticker: ${t}`);
}

function assertMetric(m: string): void {
	if (!/^[a-z_]+$/.test(m)) throw new Error(`Bad metric: ${m}`);
}

function assertQuarter(p: string): void {
	if (!/^\d{4}Q[1-4]$/.test(p)) throw new Error(`Bad period: ${p}`);
}

function assertISODate(d: string): void {
	// structural check only; real calendar validity is a later concern
	if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Bad date: ${d}`);
}

// ---- Point key: e.g. VOO.revenue.2026Q3  or  VOO.revenue ----
export function fundamentalsKey(
	ticker: string,
	metric: string,
	period?: string,
): PointTickerMetricKey {
	assertTicker(ticker);
	assertMetric(metric);
	if (period !== undefined) assertQuarter(period);

	let key = `${ticker}.${metric}`;
	if (period !== undefined) key += `.${period}`;
	return key as PointTickerMetricKey;
}

export type ParsedPointKey = {
	ticker: string;
	metric: string;
	// Undefined for an abbreviated key (`VOO.revenue`); the resolver fills the
	// default period during canonicalization, so the cache treats it as unknown.
	period?: string;
};

// Inverse of `priceRangeKey`. Kept here (not in TickerResolver) because only a
// provider needs to take a range key apart; the cache stores it whole.
// Format: @<ticker>.<metric>[.<granularity>][.<from>.to.<to>]
export type ParsedRangeKey = {
	ticker: string;
	metric: string;
	granularity?: Granularity;
	from?: string;
	to?: string;
};

export function parseRangeKey(key: RangedTickerMetricKey): ParsedRangeKey {
	let raw = (key as string).slice(1); // drop the leading `@`
	let from: string | undefined;
	let to: string | undefined;

	// The literal `.to.` separates the bounds; split on it first so date dots
	// don't confuse the head parsing.
	const toIdx = raw.indexOf(".to.");
	if (toIdx !== -1) {
		to = raw.slice(toIdx + ".to.".length);
		const beforeTo = raw.slice(0, toIdx);
		const lastDot = beforeTo.lastIndexOf(".");
		from = beforeTo.slice(lastDot + 1);
		raw = beforeTo.slice(0, lastDot);
	}

	const [ticker, metric, granularity] = raw.split(".");
	if (!ticker || !metric) {
		throw new Error(`Malformed range key: ${key}`);
	}
	return {
		ticker,
		metric,
		granularity: granularity as Granularity | undefined,
		from,
		to,
	};
}

// Inverse of `fundamentalsKey`: splits a point key back into its segments and
// validates each one, so a malformed key fails here rather than deeper in a
// backing store. Lives next to the constructor on purpose — the two are the
// only places that know the on-the-wire segment layout of a point key.
export function parsePointKey(key: PointTickerMetricKey): ParsedPointKey {
	const segments = (key as string).split(".");
	if (segments.length < 2 || segments.length > 3) {
		throw new Error(`Malformed point key: ${key}`);
	}
	const [ticker, metric, period] = segments;
	assertTicker(ticker);
	assertMetric(metric);
	if (period !== undefined) assertQuarter(period);
	return { ticker, metric, period };
}

// ---- Range key: e.g. @VOO.price.daily.2022-07-09.to.2022-07-12  or  @VOO.price ----
export function priceRangeKey(
	ticker: string,
	metric: string,
	from?: string,
	to?: string,
	granularity?: Granularity,
): RangedTickerMetricKey {
	assertTicker(ticker);
	assertMetric(metric);
	if (from !== undefined) assertISODate(from);
	if (to !== undefined) assertISODate(to);
	if (from !== undefined && to !== undefined && from > to) {
		throw new Error(`Range reversed: ${from} > ${to}`);
	}

	let key = `@${ticker}.${metric}`;
	if (granularity !== undefined) key += `.${granularity}`;
	if (from !== undefined && to !== undefined) key += `.${from}.to.${to}`;
	return key as RangedTickerMetricKey;
}

export type AllTickerMetricKey = PointTickerMetricKey | RangedTickerMetricKey;

// ---- Key kind guards ----
// The `@` prefix is the single runtime witness of a ranged key (see
// `priceRangeKey`). Keep that convention here only, so callers never
// re-hardcode it and a format change is a one-line edit.
export function isRangedKey(
	key: AllTickerMetricKey,
): key is RangedTickerMetricKey {
	return key.startsWith("@");
}

export function isPointKey(
	key: AllTickerMetricKey,
): key is PointTickerMetricKey {
	return !isRangedKey(key);
}

// ---- Resolver response shape ----
// A resolver read hands back an envelope: `error` describes the request as a
// whole, `data` holds the facts nested ticker -> metric -> period, mirroring the
// left-to-right segments of a point key (`AAPL.bottom_line_net_income.2026Q2`).
// The nesting is homogeneous — one metric, many metrics, and a wildcard hit all
// produce the same shape — so callers walk it the same way regardless of how
// many keys resolved.

export type FactValue = any;

// period -> value, e.g. { "2026Q2": 100 }
export type PeriodMap = Record<string, FactValue>;

// metric -> period map, e.g. { bottom_line_net_income: { "2026Q2": 100 } }
export type MetricMap = Record<string, PeriodMap>;

// ticker -> metric map
export type TickerMap = Record<string, MetricMap>;

export type ResolvedFacts = {
	// Present only when the request as a whole failed. `data` may still carry
	// whatever keys did resolve, so a caller can surface partial results.
	error?: string;
	data: TickerMap;
};

// Fold one resolved point key + value into the nested facts map, creating the
// ticker and metric levels on demand. Keys reaching here are canonical — the
// resolver is liberal on input but closed on output — so a missing period is a
// bug upstream, not a case to tolerate.
function addPointFact(
	data: TickerMap,
	key: PointTickerMetricKey,
	value: FactValue,
): void {
	const { ticker, metric, period } = parsePointKey(key);
	if (period === undefined) {
		throw new Error(`Uncanonicalized key in resolver output: ${key}`);
	}
	const byMetric = (data[ticker] ??= {});
	const byPeriod = (byMetric[metric] ??= {});
	byPeriod[period] = value;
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
	get(key: PointTickerMetricKey): Promise<ResolvedFacts>;
	getRange(key: RangedTickerMetricKey): Promise<any>;
	getBatch(keys: AllTickerMetricKey[]): Promise<any>;
}

export function resolveKeyDefaults(
	key: PointTickerMetricKey,
): PointTickerMetricKey;
export function resolveKeyDefaults(
	key: RangedTickerMetricKey,
): RangedTickerMetricKey;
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

export class TickerResolverImp implements TickerResolver {
	constructor(
		private provider: TickerDataProvider,
		private cache: TickerCache,
	) { }

	async get(key: PointTickerMetricKey): Promise<ResolvedFacts> {
		key = resolveKeyDefaults(key);
		let cacheResponse = await this.cache.get(key);
		if (cacheResponse.status === CacheResponseStatus.HIT) {
			// A plain point hit is the single entry whose key matches the request; a
			// wildcard (`all`) hit carries one entry per metric under its own concrete
			// key. Either way each entry folds into the same nested facts map.
			const data: TickerMap = {};
			for (const e of cacheResponse.entries) {
				addPointFact(data, e.key as PointTickerMetricKey, e.value);
			}
			return { data };
		}
		if (cacheResponse.status === CacheResponseStatus.ERROR) {
			// TODO: for now errors are simply pass-through. We should hanlde each case.
			console.error(`Cache error for key ${key}: ${cacheResponse.error}`);
		}
		let entries = await this.provider.fetch(key);

		const data: TickerMap = {};
		let hasKey = false;
		for (const entry of entries) {
			console.log(`Provider returned entry for key ${entry.key}`);
			// Fold every point entry the provider fanned out — co-fetched neighbours
			// ride along in the same map. `hasKey` just confirms the requested key
			// was among them.
			if (entry.key === key) hasKey = true;
			if (isPointKey(entry.key)) {
				addPointFact(data, entry.key, entry.value);
			}
			let response = await this.cache.put(entry);
			if (response.error) {
				console.error(
					`Cache put error for key ${entry.key}: ${response.error}`,
				);
			}
		}
		if (hasKey) {
			return { data };
		}
		throw new Error(`Provider did not return the requested key: ${key}`);
	}
	async getRange(key: RangedTickerMetricKey) {
		throw new Error("Method not implemented.");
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
