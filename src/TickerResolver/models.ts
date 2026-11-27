// Same underlying string, but the types keep them from being mixed up.

// Type-only so this stays erased at compile time — TickerDataProvider imports
// from here, and a value import would close a runtime cycle.
import { GROUPS, isKnownMetric } from "./metrics";
import type { TickerListing, TickerType } from "./TickerDataProvider";

export type PointTickerMetricKey = string & { readonly __brand: "CacheKey"; };
export type RangedTickerMetricKey = string & {
	readonly __brand: "RangedCacheKey";
};
// ---- Types for the closed-set segments ----

export enum Granularity {
	Daily = "daily",
	Weekly = "weekly",
	Monthly = "monthly",
}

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
// A single calendar day, `YYYY-MM-DD` — the period form a point-in-time market
// metric (`price`) is filed under: `AAPL.price.2026-11-25` is that day's close.
// A fundamentals metric never uses it (it covers a window, not a day); the shape
// gate `assertPeriod` admits it for every metric, but only `price` produces it.
export type DatePeriod = `${number}-${number}-${number}`;
// The period of a fact that has no history to speak of — today, only the ETF
// group (`VOO.holdings.LATEST`). An issuer publishes one current basket and no
// past ones, so LATEST is not a *policy* here (the readme's "policies are not
// keys" rule) but the fact's actual and only identity: re-fetching overwrites
// the same row, exactly as a new filing would.
export type LatestPeriod = typeof LATEST_PERIOD;
export const LATEST_PERIOD = "LATEST";
export type Period =
	| QuarterPeriod
	| FiscalYearPeriod
	| TtmPeriod
	| DatePeriod
	| LatestPeriod;
// ---- Basic validators (expand these later) ----
function assertTicker(t: string): void {
	if (!/^[A-Z][A-Z_]*$/.test(t)) throw new Error(`Bad ticker: ${t}`);
}
function assertMetric(m: string): void {
	if (!/^[a-z_]+$/.test(m)) throw new Error(`Bad metric: ${m}`);
}
// Runtime gate for the `Period` forms: a quarter (`2026Q3`), a full fiscal year
// (`2026`), a single day (`2026-11-25`, for a spot price), or the literal `TTM`
// / `LATEST`. They all share the same segment slot in a point key. Doubles as a
// type guard so a validated string narrows to `Period`.
function assertPeriod(p: string): asserts p is Period {
	if (!/^(\d{4}(Q[1-4])?|\d{4}-\d{2}-\d{2}|TTM|LATEST)$/.test(p)) {
		throw new Error(`Bad period: ${p}`);
	}
}
function assertISODate(d: string): void {
	// structural check only; real calendar validity is a later concern
	if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Bad date: ${d}`);
}
// A Unix timestamp in milliseconds -> the YYYY-MM-DD ISO date this codebase uses
// for range-key bounds (the form assertISODate accepts). UTC so the answer
// doesn't shift with the host timezone.
export function isoDateFromMillis(millis: number): string {
	return new Date(millis).toISOString().slice(0, 10);
}
// ---- Default period: the settled-quarter window ----
// A quarter counts as "settled" once its end is at least this many days in the
// past. A 10-Q is due ~45 days after quarter end, so 90 days covers even slow
// filers; the payoff is that the default period changes at most once a quarter,
// keeping repeated script runs reproducible and cache-friendly (see the
// readme's "Period selection" section).

export const SETTLED_WINDOW_DAYS = 90;

const MS_PER_DAY = 86_400_000;

// The latest calendar quarter whose end is at least SETTLED_WINDOW_DAYS before
// `today` — the window approach to the default period for a bare metric key.
// Calendar-only for now: the documented end state picks the newest *filed*
// statement inside the window, which handles off-calendar fiscal years (AAPL)
// and late filers; that needs data access, so it lives upstream of this helper.
// All arithmetic is UTC so the answer doesn't shift with the host timezone.
export function latestSettledQuarter(today: Date = new Date()): QuarterPeriod {
	const cutoff = new Date(today.getTime() - SETTLED_WINDOW_DAYS * MS_PER_DAY);
	let year = cutoff.getUTCFullYear();
	let quarter = Math.floor(cutoff.getUTCMonth() / 3) + 1;
	// Day 0 of month 3*q is the last day of the quarter's closing month, i.e.
	// the end of the quarter `cutoff` sits in. If the cutoff hasn't reached it,
	// that quarter isn't over — step back one (wrapping the year at Q1).
	const quarterEnd = Date.UTC(year, quarter * 3, 0);
	if (cutoff.getTime() < quarterEnd) {
		quarter -= 1;
		if (quarter === 0) {
			quarter = 4;
			year -= 1;
		}
	}
	return `${year}Q${quarter}` as QuarterPeriod;
}

// Yesterday as a `YYYY-MM-DD` day — the default period for a bare spot-price key.
// Deliberately NOT today: an in-progress session's price moves intraday and
// never settles, so a key naming today would change value run-to-run and never
// cache. Yesterday's close is final, so the same key resolves to the same value
// and warms the cache. UTC so it doesn't shift with the host timezone.
export function yesterdayIso(today: Date = new Date()): DatePeriod {
	return isoDateFromMillis(today.getTime() - MS_PER_DAY) as DatePeriod;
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

// ---- Coverage buckets: which calendar periods have been fully fetched ----
//
// A coverage bucket is a calendar period the cache has fetched *in full* — a
// year (`2026`), a month (`2026-05`), or a single day (`2026-05-07`). Its level
// is implied by its shape, the same addressable-key spirit as the range keys
// above. "Fully fetched" is a statement about the window we asked for, not about
// every day having a bar: a completed month still has no rows for its weekends
// and holidays, and that is correct — those days never traded.
//
// Buckets are how the cache answers "do I already have this window?" without
// re-validating every day: a span fetched once is recorded as the minimal set
// of year/month/day buckets tiling it, and a later read is a hit when every day
// it asks for falls inside some bucket.

function isoToMillis(iso: string): number {
	const [y, m, d] = iso.split("-").map(Number);
	return Date.UTC(y, m - 1, d);
}

function pad2(n: number): string {
	return String(n).padStart(2, "0");
}

// Tile an inclusive ISO-date interval into the MINIMAL set of calendar buckets:
// a run that starts on Jan 1 and reaches past Dec 31 rolls up to a `YYYY` year
// bucket, a run starting on the 1st that reaches past the month end rolls up to
// a `YYYY-MM` month bucket, and anything left (the partial periods at the edges)
// falls through to `YYYY-MM-DD` day buckets. So a decade-long span is a handful
// of rows, not thousands. Both ends are inclusive.
export function calendarBuckets(from: string, to: string): string[] {
	const buckets: string[] = [];
	let cur = isoToMillis(from);
	const end = isoToMillis(to);
	while (cur <= end) {
		const d = new Date(cur);
		const y = d.getUTCFullYear();
		const mo = d.getUTCMonth(); // 0-based
		const day = d.getUTCDate();
		const yearEnd = Date.UTC(y, 11, 31);
		const monthEnd = Date.UTC(y, mo + 1, 0);
		if (mo === 0 && day === 1 && yearEnd <= end) {
			buckets.push(String(y));
			cur = Date.UTC(y + 1, 0, 1);
		} else if (day === 1 && monthEnd <= end) {
			buckets.push(`${y}-${pad2(mo + 1)}`);
			cur = Date.UTC(y, mo + 1, 1);
		} else {
			buckets.push(`${y}-${pad2(mo + 1)}-${pad2(day)}`);
			cur += MS_PER_DAY;
		}
	}
	return buckets;
}

// Inverse of the bucket shape: the inclusive ISO date span a bucket stands for.
// A year spans Jan 1..Dec 31, a month the 1st..its last day, a day itself.
export function bucketSpan(bucket: string): { start: string; end: string } {
	const parts = bucket.split("-");
	if (parts.length === 1) {
		return { start: `${bucket}-01-01`, end: `${bucket}-12-31` };
	}
	if (parts.length === 2) {
		const y = Number(parts[0]);
		const mo = Number(parts[1]); // 1-based; Date.UTC(y, mo, 0) = its last day
		return { start: `${bucket}-01`, end: isoDateFromMillis(Date.UTC(y, mo, 0)) };
	}
	return { start: bucket, end: bucket };
}

// The Monday (ISO week start) of the week a day falls in, in millis.
function isoWeekStartMillis(dayMs: number): number {
	const dow = (new Date(dayMs).getUTCDay() + 6) % 7; // 0 = Monday
	return dayMs - dow * MS_PER_DAY;
}

// What `[from, to]` is still missing against `coveredBuckets`, split into the two
// kinds the resolver treats differently. NO CLOCK: "now" only ever enters as the
// query's `to` bound, so this is pure, deterministic geometry.
//
//   missing — day-runs whose ISO week holds NO data: a genuine hole (an interior
//             gap, or a fresh week past the latest data). The resolver must fetch
//             these.
//   partial — day-runs whose ISO week DOES hold some data but not these exact
//             days: the still-forming current week (we fetched through Tue, the
//             query asks through Thu). Nothing is truly absent — those days just
//             don't exist yet — so the resolver serves what it has without
//             fetching.
//
// Mapping to a status (the cache's job): any `missing` → MISS; else any `partial`
// → PARTIAL; else HIT.
//
// Leading edge: days before the earliest day we hold are FORGIVEN (neither
// missing nor partial). History doesn't grow backwards, so once a series is
// stored, a window reaching further back is answered from what we have rather
// than re-fetched forever.
//
// ⚠️ That forgiveness is provider-dependent and deliberately naive: if a provider
// simply doesn't reach back far enough (it has 2020+, the query wants 2019), we
// forgive a window that is genuinely a fetch-miss and silently answer short. The
// real fix is a per-ticker inception ("birthday") sentinel so we can tell "before
// it existed" (forgive) from "before this provider goes" (fetch). Not possible
// today; see readme "Range fetching". Adjacent same-kind runs merge; all bounds
// inclusive.
export function classifyCoverage(
	from: string,
	to: string,
	coveredBuckets: string[],
): { partial: { start: string; end: string }[]; missing: { start: string; end: string }[] } {
	const merged: { start: number; end: number }[] = [];
	for (const iv of coveredBuckets
		.map(bucketSpan)
		.map((s) => ({ start: isoToMillis(s.start), end: isoToMillis(s.end) }))
		.sort((a, b) => a.start - b.start)) {
		const last = merged[merged.length - 1];
		if (last && iv.start <= last.end + MS_PER_DAY) {
			last.end = Math.max(last.end, iv.end);
		} else {
			merged.push({ ...iv });
		}
	}

	const fromMs = isoToMillis(from);
	const toMs = isoToMillis(to);

	// Nothing stored: the whole window is a hard miss.
	if (merged.length === 0) {
		return { partial: [], missing: [{ start: from, end: to }] };
	}
	const minDay = merged[0].start;

	// The uncovered day-runs of [from, to].
	const gaps: { start: number; end: number }[] = [];
	let cursor = fromMs;
	for (const iv of merged) {
		if (iv.end < cursor) continue;
		if (iv.start > toMs) break;
		if (iv.start > cursor) {
			gaps.push({ start: cursor, end: Math.min(iv.start - MS_PER_DAY, toMs) });
		}
		cursor = Math.max(cursor, iv.end + MS_PER_DAY);
		if (cursor > toMs) break;
	}
	if (cursor <= toMs) gaps.push({ start: cursor, end: toMs });

	const overlapsCovered = (ws: number, we: number) =>
		merged.some((iv) => iv.start <= we && iv.end >= ws);

	// Classify each uncovered day by its ISO week, coalescing adjacent same-kind
	// runs. Days before `minDay` are dropped (forgiven leading edge).
	const runs: { start: number; end: number; partial: boolean }[] = [];
	const push = (s: number, e: number, partial: boolean) => {
		const last = runs[runs.length - 1];
		if (last && last.partial === partial && s <= last.end + MS_PER_DAY) {
			last.end = Math.max(last.end, e);
		} else {
			runs.push({ start: s, end: e, partial });
		}
	};
	for (const gap of gaps) {
		let dayMs = Math.max(gap.start, minDay);
		while (dayMs <= gap.end) {
			const ws = isoWeekStartMillis(dayMs);
			const we = ws + 6 * MS_PER_DAY;
			const sliceEnd = Math.min(we, gap.end);
			push(dayMs, sliceEnd, overlapsCovered(ws, we));
			dayMs = sliceEnd + MS_PER_DAY;
		}
	}

	const toIso = (r: { start: number; end: number }) => ({
		start: isoDateFromMillis(r.start),
		end: isoDateFromMillis(r.end),
	});
	return {
		partial: runs.filter((r) => r.partial).map(toIso),
		missing: runs.filter((r) => !r.partial).map(toIso),
	};
}

// One bar in a price series — the normalized value both providers write under a
// `price` range key. `close` is the raw close; `adjClose` is present only when
// the source supplies an adjusted close.
export type PriceBar = {
	date: string;
	open?: number;
	high?: number;
	low?: number;
	close: number;
	adjClose?: number;
	volume?: number;
};

// The price fields of a PriceBar — everything but `date` and `volume` (a volume
// is a share count, not a price, so it doesn't combine like one). `close` is the
// only one that's always present.
export const PRICE_FIELDS = ["open", "high", "low", "close", "adjClose"] as const;
export type PriceField = (typeof PRICE_FIELDS)[number];

// Field-wise arithmetic over two PriceBars: the op runs on each price field the
// two bars share, so callers can treat a bar as a vector of prices. Only fields
// present on BOTH sides survive (intersection) — a field missing on either side
// is dropped rather than invented, so e.g. subtracting a full bar from a
// close-only one yields a close-only result, never a phantom `open`. `close` is
// required by the type, so both inputs have it and the result always does too.
// `volume` is dropped and `date` is taken from `a`.
function combineBars(
	a: PriceBar,
	b: PriceBar,
	op: (x: number, y: number) => number,
): PriceBar {
	const out = { date: a.date } as PriceBar;
	for (const f of PRICE_FIELDS) {
		const av = a[f];
		const bv = b[f];
		if (av === undefined || bv === undefined) continue;
		out[f] = op(av, bv);
	}
	return out;
}

export function addBars(a: PriceBar, b: PriceBar): PriceBar {
	return combineBars(a, b, (x, y) => x + y);
}

export function subtractBars(a: PriceBar, b: PriceBar): PriceBar {
	return combineBars(a, b, (x, y) => x - y);
}

export function multiplyBars(a: PriceBar, b: PriceBar): PriceBar {
	return combineBars(a, b, (x, y) => x * y);
}

export function divideBars(a: PriceBar, b: PriceBar): PriceBar {
	return combineBars(a, b, (x, y) => x / y);
}

// Scale every price field of a bar by a scalar — the "multiply a PriceBar"
// operation (e.g. weighting a holding's return, or renormalizing a curve).
export function scaleBar(bar: PriceBar, factor: number): PriceBar {
	const out = { date: bar.date } as PriceBar;
	for (const f of PRICE_FIELDS) {
		const v = bar[f];
		if (v !== undefined) out[f] = v * factor;
	}
	return out;
}

// A daily price series -> point facts, one per CALENDAR day: `TICKER.price.<day>`
// -> that day's close. The series only has trading days, but a spot-price read
// keys an exact day (a bare `AAPL.price` resolves to yesterday), and yesterday
// may be a weekend or holiday with no bar. So we forward-fill: every day from the
// first bar through `through` (default today) carries the most recent close on or
// before it — the standard "price as of day D" convention. This makes every day a
// clean point hit instead of a hole that re-fetches, and means a holiday like
// Thanksgiving resolves to the prior session's close rather than undefined.
//
// Not a provider method — a shared pure transform every price provider's point
// path runs its bars through, so the fill lives in one place.
export function pricePointEntries(
	ticker: string,
	metric: string,
	bars: PriceBar[],
	through: string = isoDateFromMillis(Date.now()),
): PointEntry[] {
	if (bars.length === 0) return [];
	const sorted = [...bars].sort((a, b) =>
		a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
	);
	const startMs = isoToMillis(sorted[0].date);
	// Fill at least through the last real bar, and up to `through` so a requested
	// day after the last session (e.g. yesterday when today/yesterday are closed)
	// still lands on the last close.
	const endMs = Math.max(isoToMillis(sorted[sorted.length - 1].date), isoToMillis(through));

	const entries: PointEntry[] = [];
	let i = 0;
	let lastClose = sorted[0].close;
	for (let dayMs = startMs; dayMs <= endMs; dayMs += MS_PER_DAY) {
		const day = isoDateFromMillis(dayMs);
		// Dates are unique trading days, so at most one bar matches a given day.
		if (i < sorted.length && sorted[i].date === day) {
			lastClose = sorted[i].close;
			i++;
		}
		entries.push({ key: fundamentalsKey(ticker, metric, day), value: lastClose });
	}
	return entries;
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

export type BatchEntry = Record<string, WriteEntry[]>;
// The reserved string query that asks a provider for its whole investable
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
		return isKnownMetric(split[1])
	} else if (split.length === 3) {
		return GROUPS.hasOwnProperty(split[1]) && (GROUPS as any)[split[1]].hasOwnProperty(split[2]);
	}
	return false;
}
