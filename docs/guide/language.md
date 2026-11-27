# Language reference

PortfolioScript is a small scripting language for building up a portfolio by
adding, removing, and inspecting weighted positions. A script is a sequence of
statements evaluated top to bottom; **the last statement's value is the
script's result** — a `Portfolio` for an allocation script, or a plain number,
string, boolean, or percentage for an expression-only one. The CLI (`tomin run`)
and the `Tomin.run()` API both return this value.

## Comments

```
// a line comment, to end of line

/* a block
   comment */
```

## Types

### Tickers

A ticker is written in ALL CAPS: uppercase letters, digits, and `_`
(`VOO`, `AAPL`, `BRK_B`). Dotted exchange tickers are written with the dot
replaced by an underscore — `BRK.B` becomes `BRK_B`:

```
~ BF_B, ALL%   // Brown-Forman — dotted ticker BF.B written as BF_B
```

### Numbers

Integer and decimal literals, including scientific notation:

```
42
3.14
.5
1e3
2.5e2
```

### Percentages

A number followed by `%`:

```
80%
33.33%
```

There is one special percentage constant, `ALL%` — "the entire current
exposure to this holding." It's only meaningful when *removing* a holding (see
`subtract`/`~` and `subtract_inner`/`~~` under
[Building a portfolio](#building-a-portfolio) below) — using it to add a
holding is an error.

Percentage values support the same arithmetic operators as numbers (`+ - * /`),
operating on the percentage's numeric value: `30% + 20%` is `50%`, `50% / 2%`
is `25%`. To combine a percentage with a plain number, use `of` (see
[Operators](#operators)) rather than `*`/`/` — those require both operands to
be the same type.

### Strings

Double-quoted, concatenated with `+`:

```
"Stock: " + stock.name
```

### Variables

A variable name must contain at least one lowercase letter — this is what
separates it from a `TICKER` at the lexer level, so a ticker can never be the
left-hand side of an assignment or the callee of a call. It's assigned with
`=` and, with one exception, lives for the rest of the script regardless of
which block it was assigned in (there's no block scoping):

```
currentRevenue = PLTR.revenue
```

> **The one exception:** the loop variable in `for each x in ...: ... end` is
> scoped *only* to that loop — see [Control flow](#control-flow).

## Operators

From tightest-binding to loosest (grammar-derived; verified against
`src/Interpreter.test.ts`):

| Precedence | Operators | Notes |
|---|---|---|
| 1 (tightest) | `^` | exponent, right-associative: `2^3^2` is `2^(3^2)` |
| 2 | unary `-` | |
| 3 | `*` `/` | number⋄number or percentage⋄percentage only |
| 4 | `of` | `percentage of number` → number, e.g. `50% of 200` is `100` |
| 5 | `+` `-` | numbers, percentages, or string concatenation (`+` only) |
| 6 | `>` `>=` `<` `<=` | numbers, percentages, or strings |
| 7 | `==` `!=` | same-type only — `1 == "1"` and `50% == 50` are both `false` |
| 8 | `and` | both operands must already be booleans |
| 9 | `xor` | |
| 10 (loosest) | `or` | |

`and` binds tighter than `xor`, which binds tighter than `or`. `and`/`xor`/`or`
require actual booleans (the result of a comparison or equality check) —
`1 and 2` throws rather than treating `1`/`2` as truthy.

Parentheses override precedence as usual: `(1 + 2) * 4`.

## Control flow

### `if` / `else if` / `else`

```
if h.stock.net_income >= 300:
    + h.stock, 10%
else if h.stock.net_income >= 100:
    + h.stock, 5%
else:
    // skip it
end
```

Every condition — the `if`'s and every `else if`'s — must evaluate to a
boolean (built from a comparison, equality check, or logic operator); a
non-boolean condition is a runtime error. An `if` with no matching branch and
no `else` evaluates to `null`.

### `for each ... in ... : ... end`

Walks the holdings of an ETF or a `Portfolio` (anything with a basket — see
[Tickers as objects](#tickers-as-objects) below). Each iteration binds the
loop variable to one holding:

```
for each h in TEST_ETF_A:
    if h.stock.net_income >= 300:
        + h.stock, 10%
    end
end
```

The loop variable is **local to the loop**: it doesn't exist before the loop
starts and is removed once it ends, unlike every other variable (which is
global for the rest of the script once assigned). Because of this:

- Its name must be free when the loop starts — reusing an existing variable's
  (or a builtin's) name is an error, not a silent shadow.
- Sequential loops can reuse the same loop-variable name.
- Nested loops cannot reuse the same name — the inner loop would see the
  outer loop's variable as still-live.

### `break` / `continue`

Standard loop control, valid inside a `for each` body.

## Building a portfolio

There's an implicit portfolio object every script shares; these are the
operations that mutate it. Each has a long name and most have a short,
line-only operator alias (only the shorthand form, not the parenthesized call
form, accepts the alias):

| Function | Alias | Arguments | What it does |
|---|---|---|---|
| `add` | `+` | `TICKER, percentage` | Add a single ticker at that weight. Adding the same ticker again accumulates. |
| `add_inner` | `++` | `ETF, percentage` | Expand an ETF's basket into the portfolio, scaled by that weight; the fund stays one logical holding, not exploded into rows, until it's flattened for display/back-test. |
| `subtract` | `~` | `TICKER, percentage \| ALL%` | Carve a ticker's exposure back out — whether it was added directly or came in through a fund's basket. `ALL%` removes all of it; subtracting more than the portfolio holds is an error. |
| `subtract_inner` | `~~` | `ETF, percentage \| ALL%` | Take weight back off a fund added with `++`. Only works on a holding that was added as a fund. |
| `normalize` | — | *(none)* | Rescale all top-level holdings so their weights sum to 100%, preserving each one's relative share. |
| `print` | — | *(optional)* value | Print a value, or the whole portfolio if called with no argument. |

```
++ VOO, 100%
~ TSLA, ALL%
```

```
+ ALGN, 30%
+ XRAY, 25%
+ NVST, 20%
+ HSIC, 25%
```

`add_inner`/`subtract_inner` only work on ETFs (anything with its own basket);
calling them on a plain stock is an error — only `add`/`subtract` make sense
there. `normalize` takes no argument: it always targets 100%, not an arbitrary
cap, so weights that don't sum to 100% aren't an error on their own — just
rescale explicitly if you want them to.

## Tickers as objects

Every ticker (and the portfolio itself) is an object you can dot into.
Identity fields are always available:

```
AAPL.symbol      // "AAPL"
AAPL.name
AAPL.exchange
AAPL.type
```

### Fundamentals

Dot into any of the canonical metric names to read a company's financials —
income statement, balance sheet, or cash flow. The full vocabulary (from
`src/TickerResolver/metrics.ts`):

| Statement | Metrics |
|---|---|
| Income statement | `revenue`, `cost_of_revenue`, `gross_profit`, `gross_margin`, `research_and_development_expenses`, `general_and_administrative_expenses`, `selling_and_marketing_expenses`, `selling_general_and_administrative_expenses`, `other_expenses`, `operating_expenses`, `cost_and_expenses`, `interest_income`, `interest_expense`, `depreciation_and_amortization`, `ebitda`, `ebitda_margin`, `operating_income`, `operating_margin`, `total_other_income_expenses_net`, `income_before_tax`, `pretax_margin`, `income_tax_expense`, `net_income`, `net_margin`, `eps`, `eps_diluted`, `weighted_average_shs_out`, `weighted_average_shs_out_dil` |
| Balance sheet | `cash_and_cash_equivalents`, `short_term_investments`, `cash_and_short_term_investments`, `net_receivables`, `inventory`, `total_current_assets`, `property_plant_equipment_net`, `goodwill`, `intangible_assets`, `goodwill_and_intangible_assets`, `total_non_current_assets`, `total_assets`, `account_payables`, `short_term_debt`, `tax_payables`, `deferred_revenue`, `total_current_liabilities`, `long_term_debt`, `total_non_current_liabilities`, `total_liabilities`, `common_stock`, `shares_outstanding`, `retained_earnings`, `total_stockholders_equity`, `total_liabilities_and_stockholders_equity`, `total_investments`, `total_debt`, `net_debt` |
| Cash flow | `stock_based_compensation`, `change_in_working_capital`, `change_in_receivables`, `change_in_payables`, `acquisitions_net`, `purchases_of_investments`, `sales_maturities_of_investments`, `net_cash_from_investing`, `debt_repayment`, `common_stock_issued`, `common_stock_repurchased`, `dividends_paid`, `net_cash_from_financing`, `net_change_in_cash`, `cash_at_end_of_period`, `cash_at_beginning_of_period`, `operating_cash_flow`, `capital_expenditure`, `free_cash_flow` |

```
print(PLTR.revenue)
print(PLTR.net_income / PLTR.revenue)   // net margin, computed inline
```

### Price

`price` reads a stock's spot price as a plain number — the close of the most
recent settled trading day. Being a number, it works anywhere a number does:
comparisons, arithmetic, filtering a basket.

```
print(AAPL.price)

for each h in TEST_ETF_A:
    if h.stock.price >= 100:   // keep only names trading at $100+
        + h.stock, 10%
    end
end
```

A bare `AAPL.price` resolves to **yesterday's** close, not today's. An
in-progress session's price keeps moving, so pinning it to today would hand back
a different number every run and never settle into the cache — yesterday's close
is final. If yesterday was a non-trading day (a weekend, or a holiday like
Thanksgiving), `price` carries the most recent prior close, so it always has a
value rather than coming back empty.

> For a full historical price *series* rather than a single day, query the price
> range from the CLI (`@TICKER.price`) — see
> [Querying ticker data directly](/guide/cli#querying-ticker-data-directly).

### Per-share view

Any ticker also exposes `.per_share`, a view that divides an income-statement
line item by the weighted average share count — the same denominator `eps`
uses:

```
// TEST_STOCK_C has revenue 3000 and 100 weighted-average shares, so this is 30.
print(TEST_STOCK_C.per_share.revenue)
```

`.per_share` only makes sense for dollar-flow line items — it's not defined
for metrics that are already ratios or share counts themselves (the margins,
`eps`/`eps_diluted`, and the share-count fields).

### ETF-only facts

An ETF additionally exposes facts about the fund itself, not a company's
filings — these are always "as of now" (a fund only publishes its current
basket, there's no history to ask for):

- `holdings` — the fund's basket (see below)
- `sectors` — sector-weight breakdown
- `net_assets`, `expense_ratio`, `dividend_yield`, `portfolio_turnover`,
  `inception_date`, `leveraged`

### Walking a basket

`for each` over an ETF (or the portfolio) yields one binding per holding, with
`symbol`, `name`, `weight`, and — critically — `stock`: the underlying company
as a live ticker object, so you can reach its fundamentals through a second
hop:

```
// TEST_ETF_A holds TEST_STOCK_A..E with net_income 100/200/300/400/500;
// the >= 300 bar keeps C, D and E and drops A and B.
for each h in TEST_ETF_A:
    if h.stock.net_income >= 300:
        + h.stock, 10%
    end
end

// The loop's last statement is an `if`, which yields no value, so name the
// portfolio on its own line to make it the script's result.
PORTFOLIO
```

## Worked examples

A weighted basket, no loops needed — just add each name at its target weight
(weights don't have to sum to 100; `normalize` would rescale them if they
didn't):

```
// A "Say Cheese" portfolio: public companies in the dental industry.
//
// XRAY — Dentsply Sirona   (dental equipment & consumables)
// ALGN — Align Technology  (Invisalign clear aligners)
// HSIC — Henry Schein      (dental & medical distribution)
// NVST — Envista Holdings  (dental products, spun out of Danaher)

+ ALGN, 30%
+ XRAY, 25%
+ NVST, 20%
+ HSIC, 25%
```

Start from an index fund and carve names back out — `~ TICKER, ALL%` removes
the entire exposure to that name; the rest of the index keeps its relative
weights:

```
// S&P 500, conscience edition.
++ VOO, 100%

// --- Surveillance & defense ---
~ PLTR, ALL%
~ LMT, ALL%
~ RTX, ALL%

// --- Tobacco ---
~ PM, ALL%
~ MO, ALL%
```

Filter an ETF's holdings on a fundamentals bar, keeping only what clears it
(the full version is above, under [Walking a basket](#walking-a-basket)).

Read a per-share metric directly off a ticker:

```
print(AAPL.per_share.revenue)
```

## Gotchas

- **`AAPL 30` is a syntax error, not a runtime one.** `AAPL` lexes as a
  `TICKER`, and only an `IDENTIFIER` can head a line function call, be the
  left-hand side of an assignment, or be a `for each` loop variable — so a
  ticker can never accidentally be "called." `npm run cli -- compile` (or
  `tomin compile`) catches this before anything touches the network.
- **Variables are global except the `for each` loop variable.** Assigning
  inside an `if` or loop body is visible after it ends; a loop variable is the
  one deliberate exception and disappears when its loop does.
- **`LEFT%` does not exist.** The only percentage constant is `ALL%`.
- **`normalize` takes no argument.** It always targets 100%; it doesn't accept
  a cap like `normalize 80%`.
