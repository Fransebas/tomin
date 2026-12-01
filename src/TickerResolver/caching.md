# TickerResolver & the price cache — how it works

Reference for the data-access layer: how a script's request for a fact or a
price series is answered, where the answer comes from, and how the cache decides
what it already has. For the on-the-wire **key format** (point vs range vs
universe, periods, wildcards) see [`readme.md`](./readme.md); for worked
end-to-end `get()` examples see [`dataflow.md`](./dataflow.md). This document is
about the *mechanism*, especially the price (range) cache.

---

## 1. The tiers (a DNS resolver)

```
  consumers (Interpreter, validation rules, CLI, backtest)
        │  resolver.get(key)
        ▼
  ┌─────────────────────────────┐
  │ TickerResolver               │   "give me this fact; I don't care from where"
  │  (TickerResolverImp)         │
  └───────┬──────────────┬──────┘
          │ cache.get     │ provider.fetch   (only on a miss)
          ▼               ▼
  ┌───────────────┐  ┌──────────────────────┐
  │ TickerCache    │  │ TickerDataProvider    │
  │ (SqliteTicker  │  │ (Alpaca / Local /     │
  │  Cache)        │  │  AlphaVantage / FMP / │
  │  — SQLite      │  │  Routed)              │
  └───────────────┘  └──────────────────────┘
```

Modelled on a DNS resolver: a caller hands over a **key** and gets a fact back,
never learning which tier answered. On a cache miss the resolver recurses
"upstream" to a provider, stores what comes back, and answers. Every tier speaks
the **same key format** and the **same entry shape** (`WriteEntry`), so a fetched
result is forwarded into the cache with no remapping.

Key interfaces:

| Role | File | Shape |
|---|---|---|
| Resolver | [`TickerResolver.ts`](./TickerResolver.ts) | `get(key)` (+ `getBatch`) |
| Cache | [`TickerCache.ts`](./TickerCache.ts), [`sqlite/SqliteTickerCache.ts`](./sqlite/SqliteTickerCache.ts) | `get` / `put` / `delete` |
| Provider | [`TickerDataProvider.ts`](./TickerDataProvider.ts), [`providers/`](./providers/) | `fetch` / `fetchBatch` |
| Keys & coverage math | [`models.ts`](./models.ts) | branded keys, `classifyCoverage`, … |

The resolver/cache/provider interfaces are **deliberately thin** — a key (or a
batch of keys) in, a result out, and nothing else public. All of the cleverness
below lives *inside* the cache; no other class knows how it decides what it holds.

---

## 2. Three kinds of key, three response shapes

A key is classified by `keyKind` ([`TickerResolver.ts`](./TickerResolver.ts)):

| Kind | Example | Branded type | Response |
|---|---|---|---|
| **point** | `VOO.revenue.2026Q3` | `PointTickerMetricKey` | `PointQueryResponse` (nested facts map) |
| **range** | `@VOO.price.daily.2022-01-01.to.2022-12-31` | `RangedTickerMetricKey` | `RangeQueryResponse` (`PriceBar[]`) |
| **universe** | `tickers`, `tickers.etf` | `TickersQuery` | `TickerQueryResponse` (`TickerListing[]`) |

The brands make it impossible to hand a range key to the point path (and vice
versa); the `get` overloads dispatch on them.

### Canonicalization — `resolveKeyDefaults`

An **abbreviated** key is a valid *input*; the resolver fills its defaults before
anything touches the cache, so the cache only ever sees the **canonical** form
(the readme's "policies are not keys" rule):

- **point** `VOO.revenue` → `VOO.revenue.<latest settled quarter>` (an ETF metric
  like `holdings` is forced to `LATEST`, and any other period is rejected).
- **range** `@VOO.price` → `@VOO.price.daily.<today−10y>.to.<today>` (fills
  granularity `daily` and a default 10-year window ending today).
- **universe** is already canonical.

This is the **only** place "today" enters the system — as the `to` bound of a
range key. Nothing downstream carries a clock (see §5).

---

## 3. The `get()` algorithm

### Point & universe — cache-first

```
resolvedKey = resolveKeyDefaults(key)
resp = cache.get(resolvedKey)
  HIT   → return the facts
  MISS  → entries = provider.fetch(resolvedKey)   # whole "cache line" (co-fetched neighbours)
          cache.put(entries)
          return entries
  ERROR → log, fall through to the provider
```

A provider is **single-in / many-out**: asking for `RDDT.net_income` returns the
whole income statement, and the cache stores the neighbours too — so the next
lookup for a sibling metric is a hit.

### Range (price series) — cache-first with a three-way status

Range reads are not all-or-nothing: a window can be partly covered. The cache
returns a `RangeCacheResponse` whose `status` is **HIT**, **PARTIAL**, or
**MISS** (§5). The resolver ([`TickerResolver.ts`](./TickerResolver.ts)):

```
resolvedKey = resolveKeyDefaults(key)          # @VOO.price.daily.<from>.to.<to>
resp = cache.get(resolvedKey)

if resp.status != MISS:                         # HIT or PARTIAL
    return resp.entries                          # cache-served → windowed to [from,to]

# MISS: a week with no data at all was touched.
fetched = provider.fetch(resolvedKey)            # provider returns the WHOLE history
cache.put(fetched)                               # stores bars + marks coverage
return fetched                                   # returned as-is, NOT trimmed
```

Three deliberate choices here (all flagged in code and in §6):

- **PARTIAL is served, not fetched.** A PARTIAL means the only uncovered days are
  in the *still-forming current week* — nothing is truly absent, so we hand back
  what we have.
- **A MISS refetches the *whole* window, not just the gap.** Only valid because
  providers ignore the window and return everything anyway (§6).
- **The fetched series is returned as-is, not re-read/trimmed to the window.** On
  a miss the caller gets the provider's whole history (which is what it fetched),
  so a cache-served result is windowed but a just-fetched one may be wider. That
  asymmetry is intentional — "returning more than requested is fine" is a
  property of this layer — and it mirrors the point path, which likewise returns
  the fetched entries directly. The bars are in the cache either way, so the
  *next* read is cache-served and windowed.

---

## 4. Cache storage (SQLite)

[`SqliteTickerCache`](./sqlite/SqliteTickerCache.ts) decomposes keys into columns
(it never stores the opaque key string), so an abbreviated key resolves to the
same rows once canonicalized.

| Table | Holds | Key |
|---|---|---|
| `point_metric` | one fundamentals fact | `(ticker, metric, period)` |
| `ticker_listing` | the investable universe, one row per symbol | `(symbol)` |
| `range_bar_daily` / `_weekly` / `_monthly` | one **price bar** per row | `(ticker, metric, date)` |
| `range_coverage` | **which calendar periods we've fetched** | `(ticker, metric, granularity, bucket)` |

### The write path — `put(WriteEntry[])`

`put` takes the exact shape a provider's `fetch` returns, so the resolver
forwards fetch results straight in. For a range entry it does two things:

1. **Fan the `PriceBar[]` out to one row per bar** in `range_bar_<granularity>`
   (upsert on `(ticker, metric, date)`), so any sub-window read is a plain date
   scan.
2. **Mark coverage** (`writeCoverage`) — see §5.

`put`'s signature never changed as the cache grew smarter; providers still hand
back the whole series under the bare, windowless key (`@VOO.price.daily`).

---

## 5. The coverage model — the heart of it

The problem: a price series legitimately has gaps (weekends, holidays, halts), so
"are there bars for every day in `[from,to]`?" is the **wrong** question — it
would treat every weekend as a miss and re-fetch forever. And we don't want to
validate each day, because a provider hands back a year or two at a time.

So the cache tracks, separately from the bars, **which calendar periods it has
fetched in full**.

### 5a. Recording coverage — hierarchical buckets

On a write, `writeCoverage` takes the **naive min/max of the bars' own dates** and
tiles that span into the *minimal* set of calendar buckets
(`calendarBuckets` in [`models.ts`](./models.ts)):

```
fetched span 2024-03-15 … 2026-11-18  ⇒  buckets:
  2024-03-15 … 2024-03-31   (leading partial month → day buckets)
  2024-04 … 2024-12         (whole months)
  2025                      (whole year rolls up)
  2026-01 … 2026-10         (whole months)
  2026-11-01 … 2026-11-18   (trailing partial month → day buckets)
```

A bucket's **level is implied by its shape**: `2025` (year), `2026-05` (month),
`2026-05-07` (day) — the same addressable-key spirit as the range keys. "Naive"
is the point: everything between min and max is marked complete **even if a day
inside has no bar** — that day is a holiday/weekend, not a gap.

### 5b. Reading coverage — HIT / PARTIAL / MISS, grouped by ISO week

A read calls `classifyCoverage(from, to, buckets)`
([`models.ts`](./models.ts)), which is **pure geometry with no clock**. It finds
the uncovered days of `[from, to]` and groups them by **ISO week (Mon–Sun)**:

```
      ┌───────────────── month ─────────────────┐
      │                                          │
   ┌─week─┐┌─week─┐┌─week─┐┌─week─┐┌─week (partial)─┐
   │█████ ││█████ ││█████ ││█████ ││███ ░ ░ ░ ░     │   █ fetched   ░ not yet
   └──────┘└──────┘└──────┘└──────┘└────────────────┘
                                     ▲ data ends mid-week
```

- **HIT** — every asked-for day is covered.
- **PARTIAL** — the only uncovered days fall in a week that *already holds data*
  (the last, still-forming week above). Nothing is truly absent; those days just
  don't exist yet. The resolver serves what it has.
- **MISS** — some asked-for day falls in a week with **no data at all** — a fresh
  week past the latest bar, or an interior hole from two disjoint fetches.

Why weeks: the week boundary is the natural unit of "incomplete but started." It
replaces what was briefly a 7-day *clock* grace. The re-fetch cadence falls out
structurally:

```
Mon ─ data fetched through here ─┐
Tue Wed Thu Fri  → same week, uncovered tail → PARTIAL → serve, no fetch
… next Mon        → brand-new empty week      → MISS    → fetch once, extends coverage
```

so a healthy daily-updated feed re-fetches **about once a week**, and every query
in between is served from cache — **without the cache knowing what day it is**.
"Now" lives only in the query's `to` bound.

### 5c. The leading edge (⚠️ provider-dependent)

Days **before the earliest day we hold** are **forgiven** — treated as covered,
never a MISS:

```
query:   2016 ├───────────────────────────────┤ today
data:              2020 ├────────────────┤ (ticker IPO'd in 2020)
                   ▲ minDay
         └ forgiven ┘   └ classified normally ┘
```

Without this, a ticker younger than the 10-year default window would MISS on the
leading edge every run (the provider can never return pre-IPO bars), and re-fetch
forever. **The caveat:** this is naive — if a provider simply *doesn't reach back
far enough* (it has 2020+, the query wants 2019), we forgive a window that is
genuinely a fetch-miss and silently answer short. The real fix is a per-ticker
**inception ("birthday") sentinel** so we can tell "before it existed" (forgive)
from "before this provider goes" (fetch). Not built today; the bucket hierarchy is
the groundwork for it.

### 5d. `delete`

A range delete removes the bars **and** drops the series' coverage rows (for the
affected granularity), so a later read re-misses and re-fetches rather than
trusting coverage for bars that are gone. Over-clearing only costs a re-fetch; it
never serves stale data.

---

## 6. Deliberate shortcuts & future work

Three places lean, on purpose, on a fact that is **true today but may not stay
true**: *every price provider ignores the requested window and returns the
ticker's whole available history in one call* (Alpaca from a fixed `start`, the
local Stooq dump in full, Alpha Vantage ~20y).

1. **Refetch-the-whole-window on a MISS.** The resolver does not fetch only the
   missing sub-ranges; it refetches the entire window. Asking for one missing
   month costs the same as asking for everything, and one store fills every gap.
   The cache already computes the exact holes (`RangeCacheResponse.missing`),
   ready for the day a provider honours the window — at which point this must
   become gap-aware or it wastes bandwidth.

2. **A lagging source re-probes every run.** If a feed's latest bar is weeks
   behind today (the local dump is), the `to = today` window keeps landing in
   empty weeks → MISS → re-fetch each run. That is *correct* (keep asking for the
   recent weeks it hasn't filled); throttling it, if ever wanted, is a **resolver
   policy**, never a clock smuggled back into the cache.

3. **Leading-edge forgiveness** is provider-dependent — see §5c (inception
   sentinel).

Also not yet wired to the cache: **`getBatch`** (the multi-symbol Alpaca path)
still goes straight to the provider and stores the result without the
coverage-aware read. It can adopt the same per-key HIT/PARTIAL/MISS logic later.

---

## 7. Test fixtures & manual runs

- Unit tests build an in-memory cache with `openNodePointCache()` (no path) and a
  synthetic universe via `seedTestTickers` / `testFixtures.ts` — no network, no
  API key.
- `npm run cli -- fetch "@AAPL.price" --source local --cache <path> --verbose`
  exercises the full resolver→cache→provider stack against the offline local DB;
  the Local provider logs `[local] price series …` on an actual fetch, so running
  twice shows the second read served from coverage (for a window that ends inside
  the stored data — a `to=today` window re-probes a lagging local dump, per §6.2).
- See [`../../CLAUDE.md`](../../CLAUDE.md) for the full dev-CLI reference.
