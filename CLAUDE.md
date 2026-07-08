# etfMaker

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
| `npm run cli -- parse <file>` | Dump the token stream + parse tree (no execution) |
| `npm run cli -- fetch <key>...` | Fetch ticker facts from the FMP provider |
| `npm run cli -- -f "VOO.revenue"` | Shorthand for `fetch` |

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

## Workflow for grammar changes

1. Edit `PortfolioScript.g4`
2. Run `npm run antlr` to regenerate `src/generated/`
3. Add/update the corresponding `visit*` method in `src/Interpreter.ts`

## Language design

### Variables vs ticker symbols

Both variables and ticker symbols are plain identifiers. The distinction is by convention:

- **Tickers** are ALL_CAPS (e.g. `AAPL`, `SPY`, `BND`) — standard finance notation
- **Variables** should be lowercase or camelCase (e.g. `usEquity`, `bondAlloc`)

A pre-pass validation (not yet implemented) should reject all-uppercase variable names to make the convention a hard rule.
