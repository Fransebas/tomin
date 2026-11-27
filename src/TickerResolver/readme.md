# Cache Key Format

Keys are canonical strings that address a single fact (point) or a series (range).
Same string in → same value out. The backing store is irrelevant to the format.

> This file is the **key-format spec**. For how the resolver and the price cache
> actually work — the tiers, the coverage model, HIT/PARTIAL/MISS — see
> [`caching.md`](./caching.md); for worked `get()` examples see
> [`dataflow.md`](./dataflow.md).

## Three kinds

| Kind     | Sigil       | Method     | Example                                        |
|----------|-------------|------------|------------------------------------------------|
| Point    | none        | `get`      | `VOO.revenue.2026Q3`                           |
| Range    | `@`         | `getRange` | `@VOO.price.daily.2022-07-09.to.2022-07-12`    |
| Universe | `tickers`   | `get`      | `tickers`, `tickers.etf`                       |

The leading `@` distinguishes a range key from a point key; the reserved,
lowercase `tickers` prefix distinguishes a universe query from either (a point
key's ticker is always uppercase, so it can never collide). Dispatch on the
first character (`@` → range) and the reserved prefix (`tickers` → universe),
otherwise → point.

## Segments

Segments are separated by `.`. Keys are a single, space-free, URL- and
filename-safe token.

**Point key**

```
<ticker>.<metric>[.<period>]
VOO.revenue.2026Q3
```

- `ticker`   — uppercase letters + `_` (e.g. `VOO`, `BRK_B`)
- `metric`   — lowercase (e.g. `revenue`, `net_income`), or a wildcard (see below)
- `period`   — the reporting window the fact covers; one of the forms below

### Periods

A period is a single space-free token naming the window a fundamentals fact
covers. The same metric is filed under several period forms; the form is part of
the identity, so `RDDT.revenue.2026Q1` and `RDDT.revenue.2026` are different
facts, not the same one at different resolutions.

| Form | Pattern      | Example    | Meaning                                     |
|------|--------------|------------|---------------------------------------------|
| Quarter | `YYYYQ[1-4]` | `2026Q3` | A single fiscal quarter.                     |
| Fiscal year | `YYYY`  | `2026`    | A full annual report.                        |
| TTM  | `TTM`        | `TTM`      | Trailing twelve months as of the latest report. |
| Day  | `YYYY-MM-DD` | `2026-11-25` | A single day — a spot price's close (market metrics). |
| Latest | `LATEST`   | `LATEST`   | The only period a history-less fact has (see ETF metrics). |

**TTM (Trailing Twelve Months)** is the literal token `TTM` — it is not anchored
to a quarter. For practicality it always means the most recent trailing twelve
months (the four latest settled quarters), so `RDDT.revenue.TTM` is a single,
convenient key rather than a family of anchored windows. It trades the
same-string-same-value guarantee for that convenience: the value behind a `TTM`
key changes as new quarters settle, so it is a live rolling figure, not a frozen
historical one.

> Not all metrics carry every period form. A flow metric (revenue, net income)
> is the natural TTM candidate. A point-in-time market metric (`price`) is
> different: a bare key (no period) defaults to the `YYYY-MM-DD` of **yesterday**
> (the latest settled close), since there's no fiscal quarter to fall back to and
> today's price moves intraday — a key naming today would never cache. That's a
> default, not an exclusion — an explicit day/period is passed through as asked.
> Price history as a series lives on the separate `@` range path. When TTM is
> absent the resolver may derive it from the four latest quarters rather than
> store it.

### Metric wildcards

In the metric slot, a handful of reserved names stand in for a *set* of metrics
instead of one. They are read-time only: a wildcard key expands to every metric
in its set that is held for that ticker and period, returned as a
`{ metric: value }` map. A provider always hands back concrete metrics, so a
wildcard is never written to the cache — it exists purely on the read path. All
wildcards compose with any period form.

| Wildcard | Expands to | Example |
|----------|------------|---------|
| `all` | Every metric held for the ticker in that period, across all groups. | `AAPL.all.2026Q1` |
| `income_statement` | Every income-statement metric (see `metrics.ts`). | `AAPL.income_statement.2026` |
| `balance_sheet` | Every balance-sheet metric. | `AAPL.balance_sheet.TTM` |
| `cash_flow` | Every cash-flow metric. | `AAPL.cash_flow.2026Q3` |
| `etf` | Every ETF metric (see below). | `VOO.etf.LATEST` |
| `market` | Every market metric (`price`), point-in-time; a bare key defaults to yesterday's day. | `AAPL.market.2026-11-25` |

The group names are the groups in `GROUPS` (`metrics.ts`); `all` is their union.
Because these names are reserved as wildcards, no concrete metric may share a
name with a group or with `all` (none does today). A group wildcard returns the
same `{ metric: value }` map shape as `all`, just scoped to that group's metrics.

## ETF metrics

Facts about a fund itself rather than a company's filings. They live in their own
group (`ETF` in `metrics.ts`) because they break both rules a statement metric
obeys — they have no history, and they are not all scalar.

| Metric | Value |
|--------|-------|
| `holdings` | `Holding[]` — `{ symbol, name?, weight }`, weight as a fraction of net assets (`0.0771` = 7.71%). Symbols are normalized (`BRK.B` → `BRK_B`), so a holding's symbol is a usable ticker. |
| `sectors` | `SectorWeight[]` — `{ sector, weight }`, sector snake_cased from the provider's label (`information_technology`). Not a standardized taxonomy. |
| `net_assets`, `expense_ratio`, `dividend_yield`, `portfolio_turnover` | Numbers; the ratios are fractions, not percents. |
| `inception_date` | ISO date string. |
| `leveraged` | Boolean. |

### No history — `LATEST` is the identity, not a policy

An issuer publishes only the fund's *current* basket, so there is no
`VOO.holdings.2025Q1` to fetch. Every ETF fact is therefore filed under the
`LATEST` period, and a key naming any other period is **rejected**, not answered
with the current basket — returning today's holdings under a past quarter's key
would fabricate history.

This is the one place `LATEST` appears in a stored key, and it does not break the
"policies are not keys" rule below. For a statement metric, `LATEST` is a
*policy* — "don't trust the 90-day window, re-check upstream" — that resolves to
a concrete quarter before the lookup. For an ETF metric there is no concrete
period to resolve to: `LATEST` **is** the fact's only identity. A re-fetch
overwrites that same row, exactly as a restated filing would.

> A real holdings time series means parsing SEC N-PORT filings (or finding a
> provider that has), which is why the period slot is spelled out rather than
> dropped: when history arrives, the historical keys have somewhere to land.

One `ETF_PROFILE` call carries every metric in the table above, so naming any one
of them co-fetches the rest. That matters more here than elsewhere: Alpha Vantage
allows 25 requests a day on the free tier, and this is one of them.

**Range key**

```
@<ticker>.<metric>[.<granularity>][.<from>.to.<from>]
@VOO.price.daily.2022-07-09.to.2022-07-12
```

- `granularity` — `daily` | `weekly` | `monthly`
- `from` / `to` — ISO dates, joined by the literal `.to.`

### Range fetching & caching (a deliberate, provider-dependent shortcut)

> ⚠️ **Every price provider today ignores the requested window and returns the
> ticker's WHOLE available history in one call** (Alpaca from a fixed `start`,
> the local Stooq dump in full, Alpha Vantage ~20y). Two things lean on this:

1. **Coverage markers, and a clock-free HIT / PARTIAL / MISS.** On a write the
   cache records which calendar periods it now holds, as hierarchical buckets
   (`@VOO.price.daily.2026`, `.2026-05`, `.2026-05-07` — level implied by shape)
   in the `range_coverage` table, derived naively from the bars' own min/max
   dates (so weekends and holidays *inside* the span still count as covered — they
   simply never traded). A read then classifies the days the window asks for
   against those buckets, grouped by **ISO week** (`classifyCoverage` in
   `models.ts`), with **no clock** — "now" enters only as the query's `to` bound:
   - **HIT** — every asked-for day is covered.
   - **PARTIAL** — the only uncovered days fall in a week that already holds some
     data (the still-forming current week: we fetched through Tuesday, the query
     asks through Thursday). Nothing is truly absent, so the resolver serves what
     it has and does **not** fetch.
   - **MISS** — some asked-for day falls in a week with no data at all (a fresh
     week past the latest bar, or an interior hole). The resolver fetches.

   The re-fetch cadence is therefore *structural*: every time the calendar rolls
   into a new empty week the query MISSes once (re-fetch), and the rest of that
   week it PARTIALs (served from cache). The week boundary replaces what used to
   be a 7-day clock grace — no timestamps live in the cache.

   **Leading edge (⚠️ provider-dependent):** days *before the earliest day we
   hold* are forgiven — treated as covered, never a MISS — because history does
   not grow backwards, so a ticker younger than the query window stops re-fetching
   once stored. This is naive: if a provider simply doesn't reach far enough back
   (it has 2020+, the query wants 2019) we forgive a window that is genuinely a
   fetch-miss and answer short. The real fix is a per-ticker **inception
   ("birthday") sentinel** so we can tell "before it existed" (forgive) from
   "before this provider goes" (fetch). Not possible today; the hierarchy here is
   the groundwork for it.

2. **Refetch-the-whole-window on a miss.** On a cache MISS the resolver does
   **not** compute the missing sub-ranges and fetch only those; it refetches the
   entire requested window and stores it. Because the provider returns the whole
   history regardless, asking for one missing month costs the same as asking for
   everything, and a single store fills every gap. **The day a provider honours
   the window (fetches only what is asked), this becomes wasteful and must be
   replaced with gap-aware fetching** — the cache already reports the exact
   missing sub-ranges (`RangeCacheResponse.missing`) for that future.

## Universe query

The investable universe — every symbol we support — is not a per-ticker fact, so
it has its own reserved key rather than a `<ticker>.<metric>` shape.

```
tickers            → the whole universe
tickers.<class>    → only symbols of one instrument class
tickers.etf        → only ETFs
```

- `tickers` — the reserved, lowercase prefix. Its value is the full
  `TickerListing[]`, returned as one bulk entry (not one fact per symbol).
- `<class>` — an instrument class: `stock` | `etf` | `trust` | `fund` | `other`
  (the normalized `TickerType` set). It filters the universe to that class.

A class filter is **read-only**, exactly like the `all` metric wildcard: the
universe is always stored whole (one row per symbol, carrying its class), and
`tickers.etf` narrows that stored set on the way out with a `WHERE type = 'etf'`.
The filtered form is never written — a provider always hands back the whole
universe under the bare `tickers` key. A class the cache holds none of (or an
empty cache) reads back as a MISS, same as any other empty result.

## Dates: ISO 8601

Dates are always `YYYY-MM-DD` (e.g. `2022-07-09`).

- **Unambiguous** — largest unit first, so `07` is always the month.
- **Sortable** — lexical string order equals chronological order, which is why
  range bounds and scans work as plain string comparisons.

Never use locale forms (`9-7-2022`) or month names (`2022-Jul-09`) — both break
sorting and/or add ambiguity.

## Abbreviation and defaults

Trailing segments can be dropped. An abbreviated key is a valid *input*; the
cache fills the defaults on the way in (like a browser filling in the port and
path for a bare URL). The **canonical** filled-in form is the real identity.

```
VOO.revenue          → latest settled quarter (see Period selection below)
@VOO.price           → daily, default range
@VOO.price.daily     → default range
```

> Abbreviated and canonical forms must resolve to the **same** cache entry.
> Canonicalization lives in the cache, not in the key constructors.

## Period selection (WIP — not yet implemented)

How a bare metric like `VOO.revenue` picks its quarter, and how a script
overrides that. These features are design-settled but still work in progress.

### The default: settled quarters only

The default period for a bare metric is the **newest statement whose period end
is at least 90 days ago** (today − 90). A 10-Q is due ~45 days after quarter
end, so a quarter that ended 90+ days ago is filed even for slow filers. The
answer is picked from the statements that actually exist — never computed from
the calendar — so per-company fiscal calendars (Apple's quarters don't end on
calendar boundaries) and late filers are handled for free.

The payoff is stability: the default changes value at most once a quarter per
ticker, so repeated script runs are reproducible and almost always cache hits.
The cost is that fresh filings inside the 90-day window are ignored unless the
script opts in with `LATEST`.

### `at <period>` — per-expression override (DSL)

An expression can name its period explicitly with `at`:

```
AAPL.revenue at 2025Q3     a specific quarter
AAPL.revenue at 2025       the FY2025 annual report
AAPL.revenue at TTM        trailing twelve months
AAPL.revenue at LATEST     freshest data upstream has, always re-checked
```

`LATEST` is a reserved ALL-CAPS keyword (like `TTM`). It trades reproducibility
for freshness: a new filing can change the script's output from one run to the
next, and it always re-checks upstream instead of trusting the 90-day window.

### `set_period <period>` — script-wide default (DSL)

A header-only pragma that sets the default period for the whole script:

```
set_period 2025            pin every bare metric to FY2025 (backtesting)
set_period 2025Q4          pin to a quarter without changing period form
set_period LATEST          make freshest-data the script default
```

Rules: header-only, at most once per script — a line's meaning must never
depend on pragmas scattered above it. The override chain is
`at` > `set_period` > built-in default.

> **Beware:** `set_period 2025` switches bare metrics from quarterly to
> *annual* form — roughly 4× the magnitude. Ratios and same-form comparisons
> survive, but absolute thresholds (`revenue > 100B`) silently change meaning.
> Pin to a quarter (`set_period 2025Q4`) to keep the form.

### Policies are not keys

`LATEST` and the built-in default are **resolution policies, never cache
keys**. Both canonicalize to a concrete period (`2026Q1`) before the cache
lookup, so every stored key keeps the same-string-same-value guarantee. The
only difference between them is *when the resolver re-checks upstream*: the
default trusts the cache while inside the 90-day window; `LATEST` always asks.

## Construction

Keys are built by validating constructors, never by hand-concatenation. Each
returns a branded type so the wrong kind can't reach the wrong method:

```typescript
fundamentalsKey(ticker, metric, period?)          → CacheKey
priceRangeKey(ticker, metric, from?, to?, gran?)  → RangedCacheKey

get(key: CacheKey)
getRange(key: RangedCacheKey)
```

The constructor only serializes what it's given (dropping omitted segments);
defaults are the cache's job.