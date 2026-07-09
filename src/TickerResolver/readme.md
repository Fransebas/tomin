# Cache Key Format

Keys are canonical strings that address a single fact (point) or a series (range).
Same string in → same value out. The backing store is irrelevant to the format.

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

**TTM (Trailing Twelve Months)** is the literal token `TTM` — it is not anchored
to a quarter. For practicality it always means the most recent trailing twelve
months (the four latest settled quarters), so `RDDT.revenue.TTM` is a single,
convenient key rather than a family of anchored windows. It trades the
same-string-same-value guarantee for that convenience: the value behind a `TTM`
key changes as new quarters settle, so it is a live rolling figure, not a frozen
historical one.

> Not all metrics carry every period form. A price-derived or point-in-time
> metric may only exist as a quarter; a flow metric (revenue, net income) is the
> natural TTM candidate. When TTM is absent the resolver may derive it from the
> four latest quarters rather than store it.

### Metric wildcards

In the metric slot, a handful of reserved names stand in for a *set* of metrics
instead of one. They are read-time only: a wildcard key expands to every metric
in its set that is held for that ticker and period, returned as a
`{ metric: value }` map. A provider always hands back concrete metrics, so a
wildcard is never written to the cache — it exists purely on the read path. All
wildcards compose with any period form.

| Wildcard | Expands to | Example |
|----------|------------|---------|
| `all` | Every metric held for the ticker in that period, across all statements. | `AAPL.all.2026Q1` |
| `income_statement` | Every income-statement metric (see `metrics.ts`). | `AAPL.income_statement.2026` |
| `balance_sheet` | Every balance-sheet metric. | `AAPL.balance_sheet.TTM` |
| `cash_flow` | Every cash-flow metric. | `AAPL.cash_flow.2026Q3` |

The three statement names are the groups in `metrics.ts`; `all` is the union of
all three. Because these names are reserved as wildcards, no concrete metric may
share a name with a statement or with `all` (none does today). A statement
wildcard returns the same `{ metric: value }` map shape as `all`, just scoped to
that statement's metrics.

**Range key**

```
@<ticker>.<metric>[.<granularity>][.<from>.to.<from>]
@VOO.price.daily.2022-07-09.to.2022-07-12
```

- `granularity` — `daily` | `weekly` | `monthly`
- `from` / `to` — ISO dates, joined by the literal `.to.`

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
VOO.revenue          → latest settled quarter
@VOO.price           → daily, default range
@VOO.price.daily     → default range
```

> Abbreviated and canonical forms must resolve to the **same** cache entry.
> Canonicalization lives in the cache, not in the key constructors.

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