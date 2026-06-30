# PortfolioScript Language Requirements

## Overview
A scripting language for defining and manipulating stock portfolios.

---

## 1. Syntax

### Comments
- Single-line comments start with `//`

### Statements
- Blocks are terminated with `end`

### Function Calls
- **Without parentheses:** first argument separated by a space, remaining arguments separated by commas
  ```
  add VOO , 100%
  ```
- **With parentheses:** all arguments inside, separated by commas
  ```
  sub (TESLA , ALL%)
  ```

---

## 2. Types

### Tickers
- Composed of uppercase letters (`A-Z`) and underscores (`_`)
- Underscore substitutes the dot (`.`) used in exchange notation (e.g., `BRK_B` → `BRK.B`)

### Percentages
- A number followed by `%` (e.g., `80%`, `100%`)
- Special values:
  - `ALL%` — 100% of the current holding
  - `LEFT%` — whatever percentage has not yet been allocated

### Numbers
- Integer or decimal literals (e.g., `42`, `3.14`)

### Strings
- Enclosed in double quotes (e.g., `"Hello"`)
- Concatenated with `+`

### Variables
- Prefixed with `$` (e.g., `$TOTAL_REV`)
- Property access via `.` (e.g., `$STOCK.REV`, `$STOCK.NAME`)
- Assigned with `=`
  ```
  $CURRENT_REV = $TOTAL.REV
  ```

---

## 3. Control Flow

### For Loop
```
for $VAR in <iterable>:
    ...
end
```

### If Statement
```
if <condition>:
    ...
end
```

### Operators
- Comparison: `>`, `<`, `==`, `!=`, `>=`, `<=`
- Arithmetic: `+`, `-`, `*`, `/`

---

## 4. Built-in Functions

| Function     | Description |
|--------------|-------------|
| `add TICKER , AMOUNT` | Add a stock to the portfolio with a given allocation |
| `add_inner ETF , AMOUNT` | Add the inner holdings of an ETF with a given allocation |
| `sub TICKER , AMOUNT` | Remove or reduce a holding |
| `remove_inner ETF , AMOUNT` | Remove all inner holdings of an ETF from the portfolio |
| `normalize AMOUNT` | Rescale portfolio allocations to fit within a percentage |
| `print [VALUE]` | Print the portfolio or a specific value |
| `inner ETF` | Returns the list of holdings inside an ETF |

### Shorthand Syntax (line form only)

The `add`, `add_inner`, and `sub` functions have shorthand prefixes that can be used in line form (without parentheses):

| Shorthand | Equivalent | Description |
|-----------|------------|-------------|
| `+TICKER , AMOUNT` | `add TICKER , AMOUNT` | Add a stock |
| `++TICKER , AMOUNT` | `add_inner ETF , AMOUNT` | Add inner holdings of an ETF |
| `~TICKER , AMOUNT` | `sub TICKER , AMOUNT` | Remove or reduce a holding |
| `~~TICKER , AMOUNT` | `remove_inner ETF , AMOUNT` | Remove all inner holdings of an ETF |

Examples:
```
+TSLA , 10%
++VOO , 50%
~AAPL , ALL%
~~QQQ , ALL%
```

> **Note:** These shorthands only work in line form. The parenthesized form (e.g., `+(TSLA, 10%)`) is not supported.

> **Note:** `~` is used instead of `-` to avoid ambiguity with the unary negation operator in the grammar.

---

## 5. Expressions
- Arithmetic expressions are supported inline (e.g., `PLTR.REV / $TOTAL.REV`)
- Ticker properties can be used as values (e.g., `$STOCK.REV`)
