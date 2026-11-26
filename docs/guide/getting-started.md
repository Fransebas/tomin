# Getting started

Tomin ships a small DSL called **PortfolioScript** for describing ETF/portfolio
allocation strategies, plus a TypeScript interpreter that runs it — as a CLI
binary, or embedded in your own Node or browser app.

## Install

::: warning WIP — npm package not published yet
`tomin` hasn't shipped to npm under this name yet (the package isn't
published, and the `tomin` name may already be taken), so `npm install tomin`
below isn't live yet. Until it is, use one of the two options below instead.
:::

### Option 1: download the CLI binary

Standalone, self-contained binaries (no Node install required) are published
for each release:

[**github.com/Fransebas/tomin-releases/releases**](https://github.com/Fransebas/tomin-releases/releases/tag/v0.1.2)

Pick the one for your platform (`tomin-linux-x64`, `tomin-darwin-arm64`,
`tomin-windows-x64.exe`, …), make it executable, and run it as `tomin <command>`
everywhere this guide says `tomin`.

### Option 2: run from a checkout of this repo

```sh
git clone https://github.com/Fransebas/tomin.git
cd tomin
npm install
```

Then run everything in this guide via `npm run cli -- <command>` instead of
`tomin <command>` / `npx tomin <command>` — e.g. `npm run cli -- run my-portfolio.ps`.

### Once published

```sh
npm install tomin
```

will give you the `tomin` CLI binary and the `tomin` / `tomin/web` library
entry points in one step.

## Your first script

A PortfolioScript script builds up a portfolio by adding and removing
weighted positions. Save this as `my-portfolio.ps`:

```
++ VOO, 100%
~ TSLA, ALL%
```

`++ VOO, 100%` expands VOO (an S&P 500 ETF) into its underlying holdings at
100% weight; `~ TSLA, ALL%` then removes all exposure to Tesla, leaving the
rest of the index at its relative weights. The last statement in a script is
its result — here, the finished portfolio.

Run it:

```sh
npx tomin run my-portfolio.ps
```

This prints the resolved holdings and — for a non-empty portfolio — a
back-tested equity curve chart (pass `--no-graph` to skip it).

You can also check a script for syntax errors without touching the network or
a ticker database at all:

```sh
npx tomin compile my-portfolio.ps
```

See the [CLI reference](/guide/cli) for every command, and the
[language reference](/guide/language) for the full syntax — types, operators,
control flow, the builtin portfolio functions, and the fundamentals metrics
every ticker exposes.

## Using it as a library instead

If you're building an app around PortfolioScript rather than running it from
a terminal, see [Embedding Tomin](/guide/embedding) for the `Tomin` facade API
(`run`, `compile`, `validate`, `backtest`, …) on both Node and the browser.
