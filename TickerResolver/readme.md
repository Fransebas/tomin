# Cache Key Format

Keys are canonical strings that address a single fact (point) or a series (range).
Same string in → same value out. The backing store is irrelevant to the format.

## Two kinds

| Kind  | Sigil | Method     | Example                                        |
|-------|-------|------------|------------------------------------------------|
| Point | none  | `get`      | `VOO.revenue.2026Q3`                           |
| Range | `@`   | `getRange` | `@VOO.price.daily.2022-07-09.to.2022-07-12`    |

The leading `@` is the only thing distinguishing a range key from a point key.
Dispatch on the first character: `@` → range, otherwise → point.

## Segments

Segments are separated by `.`. Keys are a single, space-free, URL- and
filename-safe token.

**Point key**

```
<ticker>.<metric>[.<period>]
VOO.revenue.2026Q3
```

- `ticker`   — uppercase letters + `_` (e.g. `VOO`, `BRK_B`)
- `metric`   — lowercase (e.g. `revenue`, `net_income`)
- `period`   — quarter, `YYYYQ[1-4]` (e.g. `2026Q3`)

**Range key**

```
@<ticker>.<metric>[.<granularity>][.<from>.to.<from>]
@VOO.price.daily.2022-07-09.to.2022-07-12
```

- `granularity` — `daily` | `weekly` | `monthly`
- `from` / `to` — ISO dates, joined by the literal `.to.`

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