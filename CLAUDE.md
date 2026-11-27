# Tomin

A DSL (PortfolioScript) for describing ETF/portfolio allocation strategies, with an ANTLR4 grammar and a TypeScript interpreter.

## Key commands

| Command | Description |
|---|---|
| `npm run antlr` | Regenerate the ANTLR parser from `PortfolioScript.g4` — run this after any grammar change |
| `npm run clean` | Delete generated parser files (`src/generated/`) |
| `npm run cli -- <cmd>` | Dev CLI (`src/cli.ts`) for exercising the pieces by hand — see below |
| `npm run playground` | Run `src/playground.ts` for quick manual testing |
| `npm start` | Run `src/main.ts` |
| `npm test` | Run the test suite (Vitest) |
| `npm run test:watch` | Run tests in watch mode |

## Dev CLI (`src/cli.ts`)

One entry point for testing the parts of the project by hand:

| Command | What it does |
|---|---|
| `npm run cli -- run <file>` | Parse + interpret a PortfolioScript file |
| `npm run cli -- eval "<script>"` | Parse + interpret an inline script string |
| `npm run cli -- compile <file>` | Check a script for syntax errors without running it (no network); exits 1 on any error |
| `npm run cli -- parse <file>` | Dump the token stream + parse tree (no execution) |
| `npm run cli -- canonical-hash <file>` | Print a stable SHA-256 of the script's canonical token form — same meaning hashes the same, ignoring comments/whitespace/blank lines (alias `hash`; `--tokens` dumps the canonical tokens) |
| `npm run cli -- fetch <key>...` | Fetch ticker facts from the FMP provider |
| `npm run cli -- -f "VOO.revenue"` | Shorthand for `fetch` |
| `npm run cli -- seed` | Seed synthetic test tickers into the SQLite cache (see Test fixtures) |

`fetch` hits the provider directly by default; add `--resolve` to go through the
full cache→provider resolver (`--cache <path>`, default `cache.sqlite`). Other
flags: `--all` (show co-fetched neighbours, not just the requested metric) and
`--json`. `fetch` needs `FMP_API_KEY` in the environment.

## Architecture

- `PortfolioScript.g4` — ANTLR4 grammar (lexer + parser rules)
- `src/generated/` — auto-generated parser/visitor files; **do not edit by hand**
- `src/Interpreter.ts` — visitor that walks the parse tree and evaluates expressions
- `src/atoms/` — value types (e.g. `Percentage`)
- `cache/TickerResolver.ts` — `TickerResolver` tiered data-access interface (DNS-resolver model: cache -> recurse upstream -> canonicalize) + key constructors; key format documented in `cache/readme.md`
- `cache/TickerDataProvider.ts` — `TickerDataProvider` interface; acquires facts from a remote source (FMP, EODHD, …) on a cache miss

## Test fixtures

`src/TickerResolver/testFixtures.ts` defines a self-contained synthetic ticker
universe so tests and manual runs never touch a live provider or need an API key:

- **`TEST_STOCK_A` … `TEST_STOCK_K`** (11 stocks) — letter suffixes, *not* digits
  (`assertTicker` accepts uppercase letters + `_` only). Each carries `revenue`,
  `gross_profit`, `net_income`, `eps`, `total_assets`, `shares_outstanding` with
  predictable values derived from position: `revenue = (index+1) × 1000`,
  `net_income = (index+1) × 100`, etc. So `TEST_STOCK_A.revenue === 1000`,
  `TEST_STOCK_C.revenue === 3000`. Each also carries a spot `price` (a MARKET
  metric filed under *yesterday's day*, the day a bare `price` resolves to):
  `price = (index+1) × 10`, so `TEST_STOCK_A.price === 10`.
- **`TEST_ETF_A`, `TEST_ETF_B`** — disjoint baskets (A holds stocks A–E, B holds
  F–K, no nesting), weights summing to 1.0, plus `sectors` and the scalar profile
  facts (`net_assets`, `expense_ratio`, …).
- Stock fundamentals are filed under `latestSettledQuarter()` — the exact period a
  bare metric key canonicalizes to — so a reader can fetch them with **no explicit
  `at`**. The spot `price` is filed under *yesterday's day* (the day a bare
  `price` resolves to — today's price never settles), and ETF facts live at
  `LATEST`.

How to use them:

- **In unit tests** — call `seedTestTickers(cache)` on an in-memory cache, or build
  the entries yourself with `testWriteEntries()` / `testTickerListings()`. Pairs
  with `openNodePointCache()` (no path = in-memory) or `createOfflineTickerResolver()`.
- **In the CLI / a shared DB** — `npm run cli -- seed` writes them into `cache.sqlite`
  (re-runnable; upserts). NOTE: that cache is shared with real fetched data, so a
  real universe fetch can clobber the universe row — just re-run `seed`.

## Workflow for grammar changes

1. Edit `PortfolioScript.g4`
2. Run `npm run antlr` to regenerate `src/generated/`
3. Add/update the corresponding `visit*` method in `src/Interpreter.ts`

## Language design

### Variables vs ticker symbols

Tickers and variable/function names are **separate lexer tokens**, split by case:

- **Tickers** (`TICKER`) are ALL_CAPS — uppercase letters, digits, `_` (e.g. `AAPL`,
  `SPY`, `TEST_STOCK_A`) — standard finance notation.
- **Variables / function names** (`IDENTIFIER`) must contain a lowercase letter
  (e.g. `usEquity`, `bondAlloc`, `normalize`).

The convention is a hard rule enforced by the grammar, not just style. Only an
`IDENTIFIER` can be the callee of a line function call, the LHS of a
`var_declaration`, or a `for each` loop variable — so a ticker can never be called
or assigned. This is what makes `AAPL 30` a **syntax error** (caught by the
offline `compile` command) instead of a runtime "not callable" error: `AAPL` is a
`TICKER`, which can't head a line function call.
