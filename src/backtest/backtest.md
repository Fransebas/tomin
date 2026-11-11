# Back-testing a smart Portfolio

## The idea in one line

A `Portfolio` is **smart**: it remembers its holdings at two levels. For a
back-test we price the **top-level holdings** (a fund counts as *one* ticker,
not its hundreds of constituents) and only "adjust the rest" — the carve-outs
that `~` recorded against a fund's basket.

## Two views of the same basket (`Portfolio.ts`)

| View | Method | What a `++ VOO` fund looks like |
|---|---|---|
| **Top-level / reduced** | `allHoldings()`, `toReducedTable()` | **one** row: `VOO` at its weight |
| **Flattened / resolved** | `resolvedHoldings()`, `getHoldings()`, `toTable()` | hundreds of rows: every VOO constituent, scaled by VOO's weight, carve-outs netted out |

Internally the top level is split into two maps so `+ VOO` and `++ VOO` can
coexist:

- `simpleHoldings` — `+ TICKER`, priced on its own. Also where a `~` carve-out
  lives, as a **negative** offset against a constituent symbol.
- `compositeHoldings` — `++ FUND`, the fund kept intact. Its `inner` basket is
  stored at fund-relative weights and only scaled when flattened.

## Why top-level pricing is the smart path

`NaiveBacktestCalculator.run(positions)` fetches one price series per distinct
`position.symbol` and blends them by weight into an equity curve. Two ways to
feed it:

```
flattened (resolvedHoldings)      top-level (allHoldings)
  AAPL  6.9%                        VOO  100%     ← one series: the fund's own price
  MSFT  6.4%                        + carve-out adjustments ("the rest")
  NVDA  5.8%
  …500 price fetches…
```

Pricing the **fund itself** as a single top-level holding means:

- **1 price fetch instead of ~500** for a broad-market fund — the fund already
  trades and has its own adjusted-close series.
- The fund's real tracking, fees and rebalancing are baked into its price, so
  the curve is truer than re-blending constituents by hand.

"Adjust the rest" = the `~` carve-outs. A `~ TSLA` after `++ VOO` is stored as a
negative `simpleHoldings` entry; in a top-level back-test it becomes a short
leg against TSLA's own series that shaves TSLA's contribution back out of the
fund's curve. Plain `+ TICKER` holdings are already top-level and priced as-is.

## Why this equals the full expansion (worked)

A fund's return *is* the weighted sum of its holdings' returns — that's what a
fund is. So pricing the fund and subtracting a carved name reconstructs the
expanded basket exactly, without fetching the other constituents:

```
Fund F = { A:50%, B:30%, C:20% }.  Carve C.  One day:
  A 100→110 (+10%)   B 100→100 (0%)   C 100→150 (+50%)
  F 100→115 (+15%,  = .5·10 + .3·0 + .2·50)

Expand (fetch A,B):   (.5·10% + .3·0%) / (.5+.3)        = 5% / 0.8 = 6.25%
Smart  (fetch F,C):   (rF − w_C·rC) / (1 − w_C)
                    = (15% − .2·50%) / (1 − .2)         = 5% / 0.8 = 6.25%   ✓
```

F's +15% already contains C's +10% contribution; subtract it out and the rest
(A+B's 5%) is left, then `/0.8` renormalizes the remainder to fully invested.
The only gap vs a literal expansion is F's own tracking/fee/weight-drift — which
is unobservable without the constituents anyway, and arguably makes the smart
curve *truer* (it's what F actually returned).

## Wiring (`cli.ts cmdBacktest`)

The blend engine needs **no new math**: a carve-out is just a negative-weighted
`Position`, so the engine's existing `dailyChange += ret·weight` subtracts it and
`/= weightSum` renormalizes by the weight that remains (`1 − w_C`). "Smart" is
entirely about *what* gets priced.

- `NaiveBacktestCalculator.run(positions)` — the position-based blend engine.
- `BacktestCalculator.run(portfolio)` — takes the whole `Portfolio`, prices
  `portfolio.topLevelHoldings()`, and delegates to that same blend. It takes the
  `Portfolio` (not a `Position[]`) precisely so it can pick the top-level view;
  a pre-flattened list would have thrown the structure away.

`cmdBacktest` interprets the script to a `Portfolio` and hands it straight to
`BacktestCalculator`. `BacktestCalculator` is a thin wrapper over the naive blend
today (candidate for collapsing later).
