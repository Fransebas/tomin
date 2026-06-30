# etfMaker

A DSL (PortfolioScript) for describing ETF/portfolio allocation strategies, with an ANTLR4 grammar and a TypeScript interpreter.

## Key commands

| Command | Description |
|---|---|
| `npm run antlr` | Regenerate the ANTLR parser from `PortfolioScript.g4` — run this after any grammar change |
| `npm run clean` | Delete generated parser files (`src/generated/`) |
| `npm run playground` | Run `src/playground.ts` for quick manual testing |
| `npm start` | Run `src/main.ts` |
| `npm test` | Run the test suite (Vitest) |
| `npm run test:watch` | Run tests in watch mode |

## Architecture

- `PortfolioScript.g4` — ANTLR4 grammar (lexer + parser rules)
- `src/generated/` — auto-generated parser/visitor files; **do not edit by hand**
- `src/Interpreter.ts` — visitor that walks the parse tree and evaluates expressions
- `src/atoms/` — value types (e.g. `Percentage`)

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
