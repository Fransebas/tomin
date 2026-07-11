// Same underlying string, but the types keep them from being mixed up.

// Type-only so this stays erased at compile time — TickerDataProvider imports
// from here, and a value import would close a runtime cycle.
import { isMetric, METRICS } from "./metrics";
import type { TickerListing, TickerType } from "./TickerDataProvider";

export type PointTickerMetricKey = string & { readonly __brand: "CacheKey"; };
export type RangedTickerMetricKey = string & {
	readonly __brand: "RangedCacheKey";
};
// ---- Types for the closed-set segments ----

export type Granularity = "daily" | "weekly" | "monthly";
// A period is the reporting window a fundamentals fact covers — the optional
// last segment of a point key. The readme documents three forms; these template
// literals name their shapes so the set is visible at the type level:
//   QuarterPeriod    `YYYYQ[1-4]`  e.g. `2026Q3` — a single fiscal quarter
//   FiscalYearPeriod `YYYY`        e.g. `2026`   — a full annual report
//   TtmPeriod        `TTM`                        — trailing twelve months
// The `${number}` shapes are looser than the on-the-wire form (they'd admit a
// negative or 5-digit year); `assertPeriod` is the exact runtime gate.

export type QuarterPeriod = `${number}Q${1 | 2 | 3 | 4}`;
export type FiscalYearPeriod = `${number}`;
export type TtmPeriod = "TTM";
export type Period = QuarterPeriod | FiscalYearPeriod | TtmPeriod;
// ---- Basic validators (expand these later) ----
function assertTicker(t: string): void {
	if (!/^[A-Z][A-Z_]*$/.test(t)) throw new Error(`Bad ticker: ${t}`);
}
function assertMetric(m: string): void {
	if (!/^[a-z_]+$/.test(m)) throw new Error(`Bad metric: ${m}`);
}
// Runtime gate for the `Period` forms: a quarter (`2026Q3`), a full fiscal year
// (`2026`), or the literal `TTM`. All three share the same segment slot in a
// point key. Doubles as a type guard so a validated string narrows to `Period`.
function assertPeriod(p: string): asserts p is Period {
	if (!/^(\d{4}(Q[1-4])?|TTM)$/.test(p)) throw new Error(`Bad period: ${p}`);
}
function assertISODate(d: string): void {
	// structural check only; real calendar validity is a later concern
	if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Bad date: ${d}`);
}
// ---- Point key: e.g. VOO.revenue.2026Q3  or  VOO.revenue ----

export function fundamentalsKey(
	ticker: string,
	metric: string,
	period?: string
): PointTickerMetricKey {
	assertTicker(ticker);
	assertMetric(metric);
	if (period !== undefined) assertPeriod(period);

	let key = `${ticker}.${metric}`;
	if (period !== undefined) key += `.${period}`;
	return key as PointTickerMetricKey;
}

export type ParsedPointKey = {
	ticker: string;
	metric: string;
	// Undefined for an abbreviated key (`VOO.revenue`); the resolver fills the
	// default period during canonicalization, so the cache treats it as unknown.
	period?: Period;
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
	if (segments.length > 3) {
		throw new Error(`Malformed point key: ${key}`);
	}
	const [ticker, metric, period] = segments;
	assertTicker(ticker);
	assertMetric(metric);
	if (period !== undefined) assertPeriod(period);
	return { ticker, metric, period };
}
// ---- Range key: e.g. @VOO.price.daily.2022-07-09.to.2022-07-12  or  @VOO.price ----

export function priceRangeKey(
	ticker: string,
	metric: string,
	from?: string,
	to?: string,
	granularity?: Granularity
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

export type AllTickerMetricKey = PointTickerMetricKey | RangedTickerMetricKey | TickersQuery;
// ---- Key kind guards ----
// The `@` prefix is the single runtime witness of a ranged key (see
// `priceRangeKey`). Keep that convention here only, so callers never
// re-hardcode it and a format change is a one-line edit.

export function isRangedKey(
	key: AllTickerMetricKey
): key is RangedTickerMetricKey {
	return key.startsWith("@");
}

export function isPointKey(
	key: AllTickerMetricKey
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
export function addPointFact(
	data: TickerMap,
	key: PointTickerMetricKey,
	value: FactValue): void {
	const { ticker, metric, period } = parsePointKey(key);
	if (period === undefined) {
		throw new Error(`Uncanonicalized key in resolver output: ${key}`);
	}
	const byMetric = (data[ticker] ??= {});
	const byPeriod = (byMetric[metric] ??= {});
	byPeriod[period] = value;
}
// ---- Entries: the (key, value) pairs that cross the provider -> cache boundary ----
//
// One shared set of types serves both directions: the provider produces these on
// `fetch`, and the cache stores exactly the same shape on `put`. Because they are
// literally the same types, a resolver forwards a fetched entry straight into the
// cache with no mapping. Each member is discriminated by its branded key, so a
// range entry can't slip through the point path (and vice versa).

export type PointEntry = { key: PointTickerMetricKey; value: FactValue };
export type RangeEntry = { key: RangedTickerMetricKey; value: FactValue };
// The investable universe as one bulk fact under the reserved key. On the write
// side the key is always the bare `tickers`; a `tickers.<class>` filter is
// read-only (applied on the way out), so it only ever appears on a read entry —
// the shared shape carries both, and the cache enforces write-time bareness.
export type TickersEntry = { key: TickersQuery; value: TickerListing[] };

// Everything a provider can hand back and a cache can be told to store.
export type WriteEntry = PointEntry | RangeEntry | TickersEntry;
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
	// The reserved TICKERS_QUERY: the whole investable universe, cache-first like
	// a point key but returning the listing set directly rather than a fact map —
	// the universe is not a per-ticker fact.
	get(query: TickersQuery): Promise<TickerListing[]>;
	// A range key goes through the same door — cache-first, provider on a miss —
	// with the branded key selecting this overload. It returns the cached price
	// series rather than a fact map (range caching is still deferred).
	get(key: RangedTickerMetricKey): Promise<any>;

	getBatch(keys: AllTickerMetricKey[]): Promise<any>;
}// The reserved string query that asks a provider for its whole investable
// universe (see the `fetch` overload below). Named here so the literal lives in
// one place — change the wire string once and every provider follows.

export const TICKERS_QUERY = "tickers" as const;
// A tickers query addresses the investable universe. Bare `tickers` is the whole
// universe; `tickers.<class>` filters it to a single instrument class
// (`tickers.etf`). The filter segment is a TickerType. Like the `all` metric
// wildcard the filter is read-only — the universe is always stored whole and the
// class filter is applied on the way out, never on write.
export type TickersQuery =
	| typeof TICKERS_QUERY
	| `${typeof TICKERS_QUERY}.${TickerType}`;

// The single runtime witness of a tickers query — bare `tickers` or any
// `tickers.<class>` filter. Lives here (like `isRangedKey` for `@`) so callers
// never re-hardcode the reserved prefix. `tickers` is lowercase, so it can never
// collide with a point key (uppercase ticker) or a range key (leading `@`).
export function isTickersQuery(key: AllTickerMetricKey): key is TickersQuery {
	return key === TICKERS_QUERY || key.startsWith(`${TICKERS_QUERY}.`);
}

// The instrument-class filter carried by a tickers query, or undefined for the
// bare `tickers` (the whole universe). Only the segment layout is peeled here;
// whether the class is one the cache actually holds is the reader's concern (an
// unheld class simply reads back empty).
export function parseTickersFilter(query: TickersQuery): TickerType | undefined {
	if (query === TICKERS_QUERY) return undefined;
	return query.slice(TICKERS_QUERY.length + 1) as TickerType;
}


// Returns true if the query is a valid. It ignores the first part of the query (the ticker symbol) and checks if the rest of the query is a valid metric.
// To validate the ticker use the TickerResolver method with the TICKERS_QUERY constant.
export function isValidQuery(query: string): boolean {
	let split = query.split(".");
	if (split.length === 2) {
		return isMetric(split[1])
	} else if (split.length === 3) {
		return METRICS.hasOwnProperty(split[1]) && (METRICS as any)[split[1]].hasOwnProperty(split[2]);
	}
	return false;
}
