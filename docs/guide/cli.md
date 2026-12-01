# CLI reference

Installing `tomin` gives you a `tomin` binary (run it as `tomin <command>`, or
`npx tomin <command>` without a global install) — see the [install status
note](/guide/getting-started#install) before trying that. All examples below
use `tomin`; inside this repo itself the same commands run via
`npm run cli -- <command>`.

Every command has `--help`; several also print extended usage with examples —
run e.g. `tomin compile --help` to see them.

## Running scripts

| Command | What it does |
|---|---|
| `tomin run <file>` | Parse + interpret a script, then print the result and (for a non-empty portfolio) a back-tested equity curve chart. `--no-graph` skips the chart; `--json` emits the result as JSON instead of the table/chart. |
| `tomin eval "<script>"` | Parse + interpret an inline script string; prints the result only (no chart). |
| `tomin repl` | Interactive session — state (variables, the portfolio) persists across lines. |
| `tomin backtest <file>` | Interpret a script to a portfolio and chart its back-tested equity curve directly (skips the `run` table). `--json` prints the raw back-test result instead. |

Chart options (`run`, `backtest`): `--width <n>` / `--height <n>` (braille
canvas size, default 64×12), `--benchmark <symbol>` (overlay ticker, default
`VOO`), `--no-benchmark` (chart the portfolio alone).

```sh
tomin run my-portfolio.ps
tomin run my-portfolio.ps --no-graph --json
tomin eval "++ VOO, 100% \n ~ TSLA, ALL%"
```

## Checking scripts without running them

| Command | What it does |
|---|---|
| `tomin compile <file>` (alias `check`) | Dry parse: reports syntax errors only, no network. Exits 1 on any error — a cheap CI/pre-commit gate. Does **not** check that tickers or metrics exist. |
| `tomin validate <file>` (alias `lint`) | Everything `compile` checks, plus a semantic pass: every ticker the script names is looked up in the investable universe, and unknown ones are reported like a syntax error. Needs the universe — a warm cache runs offline, a cold one falls through to the provider (so set the matching API key, or `seed` a test universe first). |
| `tomin parse <file>` | Tokenize and print the parse tree — no execution. |
| `tomin canonical-hash <file>` (alias `hash`) | A stable SHA-256 of the script's canonical token form: comments/whitespace/blank-line changes don't move it, a meaningful edit does. Purely lexical — no network, and a syntax error still hashes. `--tokens` also prints the canonical token list. |

```sh
tomin compile my-portfolio.ps
tomin validate my-portfolio.ps --json
tomin hash my-portfolio.ps --tokens
```

## Querying ticker data directly

These talk to the resolver (cache → provider) or a provider directly, outside
of any script — useful for exploring what data is available.

| Command | What it does |
|---|---|
| `tomin query <keys...>` (alias `q`) | Resolve one or more ticker queries through the resolver (e.g. `AAPL.revenue`, `@RKLB.price` for a price series). |
| `tomin fetch <keys...>` | Fetch ticker facts. Goes through the resolver (cache → provider) by default; add `--provider` to hit the data provider directly. `--all` also shows co-fetched neighbour metrics. |
| `tomin collect <file>` | Static pre-pass: report the resolver keys a script depends on, without interpreting it. |
| `tomin cache <keys...>` / `tomin delete <keys...>` (alias `rm`) | Read or remove keys directly from the SQLite cache tier, bypassing the provider. |
| `tomin seed` | Seed a self-contained synthetic universe (`TEST_STOCK_A`…`K`, `TEST_ETF_A`/`B`) into the cache — no provider call, deterministic, re-runnable. Handy for trying scripts with no API key. |

Shared flags across the data commands: `--source <name>` (`fmp` \| `alphavantage`
\| `twelvedata` \| `local` \| `alpaca` \| `routed:<kind>=<source>,...`, default
`routed:market=alpaca,default=alphavantage` — prices from Alpaca, everything
else from Alpha Vantage; a `routed:` string always spells out its own
`default=`, there is no implicit fallback), `--cache <path>` (SQLite cache
file, default `cache.sqlite`), `--json`, `-v`/`--verbose`.

Set `TOMIN_SOURCE` in `.env` to change the default `--source` without passing it
on every invocation.

```sh
tomin seed
tomin run examples/low_debt.ps        # runs offline against the seeded universe
tomin query AAPL.revenue RKLB.price
tomin fetch VOO.revenue --provider --source fmp
```

### API keys

`fetch`/`query`/`validate` fall through to a live provider on a cache miss.
Set the environment variable matching `--source`:

```
FMP_API_KEY           # --source fmp
ALPHAVANTAGE_API_KEY  # --source alphavantage
TWELVEDATA_API_KEY    # --source twelvedata
```

A `.env` file in the working directory is loaded automatically if present.
