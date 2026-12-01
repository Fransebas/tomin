# Embedding Tomin

Use `tomin` as a library when you want to run PortfolioScript from your own
app instead of the CLI. There are two entry points:

- **`tomin`** — the Node build. Full data layer, including the local history
  DB provider and the vendor API providers.
- **`tomin/web`** — the browser build. The data layer is browser-safe: an
  OPFS-backed sqlite-wasm cache plus a `WebDataProvider` that proxies to your
  own backend instead of holding vendor API keys in the client.

::: warning WIP
Not published yet. `tomin` hasn't shipped to npm under this name yet (the
package isn't published, and the `tomin` name may already be taken) — the
install command below is the intended shape, not something you can run today.
:::

```sh
npm install tomin
```

The web build additionally needs `@sqlite.org/sqlite-wasm` (an optional peer
dependency — Node-only consumers don't need it) and some one-time bundler
config, so it can load its `sqlite3.wasm` asset correctly. See the
[README's "Bundler setup for the web build"](https://github.com/Fransebas/tomin#bundler-setup-for-the-web-build)
section for the Vite/Webpack snippets.

## The `Tomin` facade

Everything goes through one class with the same shape on both entry points —
it mirrors the CLI's vocabulary (run a script, back-test it, query ticker
data), but every method returns plain data instead of printing or exiting.

### Node

```ts
import { Tomin } from "tomin";

const tomin = await Tomin.create({
  cache: "cache.sqlite",                             // default
  source: "routed:market=alpaca,default=alphavantage", // default: prices from Alpaca, everything else from Alpha Vantage
  verbose: false,
});

const portfolio = await tomin.run("++ VOO, 100%\n~ TSLA, ALL%\n");
// portfolio is a Portfolio instance (or a plain number/string/boolean for a
// bare-expression script)

tomin.close(); // flushes and releases the cache when you're done
```

### Browser

```ts
import { createWebTomin } from "tomin/web";

const tomin = await createWebTomin({
  // WebDataProvider options — proxy requests to your own backend
});

const portfolio = await tomin.run("++ VOO, 100%\n~ TSLA, ALL%\n");
```

`createWebTomin` is one-call sugar for building the browser resolver and
handing it to `Tomin.fromHandle` — use `Tomin.fromHandle(handle)` directly if
you've already assembled a resolver handle yourself (e.g. a shared handle
across multiple `Tomin` instances, or in tests via
`createOfflineTickerResolver()`).

## Methods

| Method | Signature | What it does |
|---|---|---|
| `run(script)` | `(string) => Promise<Value>` | Parse + interpret a script down to its result value — a `Portfolio` for an allocation script, or a scalar (`Percentage`, number, string, boolean) for an expression. Throws on a runtime error. |
| `compile(script)` | `(string) => CompileResult` | Dry syntax check — lex + parse only, no resolver, no network. Returns `{ ok, errors }`; never throws, a syntax error comes back in `errors`. |
| `validate(script)` | `(string) => Promise<ValidateResult>` | Everything `compile` checks, plus a semantic pass flagging any ticker not in the investable universe. Needs the resolver (cache → provider on a miss). Returns `{ ok, errors, diagnostics }`. |
| `canonicalHash(script)` | `(string) => Promise<CanonicalHash>` | A stable SHA-256 of the script's canonical token form — unaffected by comments/whitespace/blank lines, so cosmetic edits don't change it. Purely lexical; never throws. |
| `backtest(portfolio, opts?)` | `(Portfolio, BacktestOptions) => Promise<BacktestResult>` | Back-test a `Portfolio`'s basket into an equity curve. `opts.benchmark` overlays a single ticker, clipped and renormalized to the portfolio's window. |
| `backtestScript(script, opts?)` | `(string, BacktestOptions) => Promise<BacktestResult>` | Convenience: `run` the script, require a non-empty `Portfolio` result, then `backtest` it. |
| `query(q)` | `(string) => Promise<PointQueryResponse \| RangeQueryResponse>` | Resolve one ticker query (e.g. `"AAPL.revenue"`, or `"RKLB.price"` / `"@RKLB.price"` for a price series) through the resolver. |
| `collect(script)` | `(string) => Promise<AllTickerMetricKey[]>` | Static pre-pass: the resolver keys a script depends on, without interpreting it. Needs the universe, so a cold cache falls through to the provider. |
| `close()` | `() => void` | Flush the cache to disk and release it. Call once when you're done with the instance. |
| `resolver` | getter | The underlying `TickerResolver`, for anything the facade doesn't wrap. |

```ts
const { ok, errors } = tomin.compile(userScript);
if (!ok) {
  // errors: ParseError[] — render with formatDiagnostics / your own UI
}

const { diagnostics } = await tomin.validate(userScript);

const result = await tomin.backtestScript(userScript, { benchmark: "VOO" });
// result.curve, result.benchmark
```

## Error handling

`run` throws on a runtime error (e.g. an unknown ticker, a type error in an
expression) — catch it, or gate the call behind `compile`/`validate` first if
you want structured diagnostics instead of an exception. `compile`, `canonicalHash`,
and `validate` never throw for a bad script; problems come back in their
result object instead.

## Lower-level primitives

The facade isn't a wall — `Interpreter`, `BacktestCalculator`,
`NaiveBacktestCalculator`, and `createTickerResolver`/`createOfflineTickerResolver`
(Node) or `createWebTickerResolver` (browser) are all exported from the same
entry points, for callers that want to assemble the stack themselves rather
than go through `Tomin.create`.
