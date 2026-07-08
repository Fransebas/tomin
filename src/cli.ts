#!/usr/bin/env -S npx tsx
import { existsSync, readFileSync } from "node:fs";
import { parse, describeTokens, describeTree } from "./parse.js";
import Interpreter from "./Interpreter.js";
import {
    AllTickerMetricKey,
    PointTickerMetricKey,
    RangedTickerMetricKey,
    TickerResolverImp,
    isRangedKey,
    parsePointKey,
} from "../TickerResolver/TickerResolver.js";
import { FmpTickerDataProvider } from "../TickerResolver/FmpTickerDataProvider.js";
import { openNodePointCache } from "../TickerResolver/sqlite/nodeSqliteCache.js";

// Load a project-root .env (git-ignored) so FMP_API_KEY and friends can live in
// a file instead of the shell. Anything already in the real environment wins.
if (existsSync(".env")) process.loadEnvFile(".env");

// A single entry point for exercising the pieces of the project by hand:
//   - `run`/`parse` walk the parser + interpreter (no network),
//   - `fetch` exercises the FMP provider and (with --resolve) the cache+resolver.
// Deliberately dependency-free: a hand-rolled arg split keeps `npm run cli`
// usable without pulling in a CLI framework.

const USAGE = `etfMaker dev CLI

Usage:
  npm run cli -- <command> [options]

Commands:
  run <file>            Parse and interpret a PortfolioScript file
  eval "<script>"       Parse and interpret an inline script string
  parse <file>          Tokenize and print the parse tree (no execution)
  fetch <key>...        Fetch ticker facts from the data provider (FMP)
  -f <key>              Shorthand for \`fetch\`  (e.g. -f "VOO.revenue")

Fetch options:
  --resolve             Go through the full resolver (cache -> provider)
                        instead of hitting the provider directly
  --cache <path>        SQLite cache file for --resolve (default: cache.sqlite)
  --all                 Show every co-fetched neighbour, not just the
                        requested metric
  --json                Print raw JSON instead of a formatted table

Environment:
  FMP_API_KEY           API key for financialmodelingprep.com (required by fetch)

Examples:
  npm run cli -- run PortfolioScript_example
  npm run cli -- eval "print 1 + 6"
  npm run cli -- parse PortfolioScript_example
  npm run cli -- fetch VOO.revenue AAPL.net_income
  npm run cli -- -f "VOO.revenue" --resolve
`;

type Flags = {
    resolve: boolean;
    all: boolean;
    json: boolean;
    verbose: boolean;
    cache: string;
    positionals: string[];
};

function parseFlags(args: string[]): Flags {
    const flags: Flags = {
        resolve: false,
        all: false,
        json: false,
        verbose: false,
        cache: "cache.sqlite",
        positionals: [],
    };
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        switch (arg) {
            case "--resolve":
                flags.resolve = true;
                break;
            case "--all":
                flags.all = true;
                break;
            case "--json":
                flags.json = true;
                break;
            case "--verbose":
            case "-v":
                flags.verbose = true;
                break;
            case "--cache":
                flags.cache = args[++i];
                if (flags.cache === undefined) fail("--cache needs a path");
                break;
            default:
                if (arg.startsWith("--")) fail(`Unknown option: ${arg}`);
                flags.positionals.push(arg);
        }
    }
    return flags;
}

function fail(message: string): never {
    console.error(`error: ${message}`);
    process.exit(1);
}

// ---- commands ----

function runScript(script: string): void {
    // The grammar terminates statements with NEWLINE; guarantee a trailing one
    // so a file/string without a final newline doesn't trip error recovery.
    const parsed = parse(script.endsWith("\n") ? script : script + "\n");
    const interpreter = new Interpreter();
    interpreter.interpret(parsed.tree);
}

function cmdRun(flags: Flags): void {
    const file = flags.positionals[0];
    if (file === undefined) fail("run needs a file path");
    runScript(readFileSync(file, "utf8"));
}

function cmdEval(flags: Flags): void {
    const script = flags.positionals[0];
    if (script === undefined) fail("eval needs a script string");
    runScript(script);
}

function cmdParse(flags: Flags): void {
    const file = flags.positionals[0];
    if (file === undefined) fail("parse needs a file path");
    const parsed = parse(readFileSync(file, "utf8"));
    console.log("== tokens ==");
    for (const line of describeTokens(parsed)) console.log(line);
    console.log("\n== tree ==");
    for (const line of describeTree(parsed)) console.log(line);
}

async function cmdFetch(flags: Flags): Promise<void> {
    if (flags.positionals.length === 0) fail("fetch needs at least one key");

    const apiKey = process.env.FMP_API_KEY;
    if (!apiKey) fail("FMP_API_KEY is not set (export it or add it to .env)");

    const provider = new FmpTickerDataProvider({ apiKey, verbose: flags.verbose });

    if (flags.resolve) {
        const { cache, flush, close } = await openNodePointCache(flags.cache);
        const resolver = new TickerResolverImp(provider, cache);
        try {
            for (const raw of flags.positionals) {
                const key = raw as AllTickerMetricKey;
                console.log(`# ${raw}  (via resolver, cache ${flags.cache})`);
                const value = isRangedKey(key)
                    ? await resolver.getRange(key as RangedTickerMetricKey)
                    : await resolver.get(key as PointTickerMetricKey);
                printValue(raw, value, flags);
            }
        } finally {
            flush();
            close();
        }
        return;
    }

    // Provider-direct: shows the whole document the provider fans out, which is
    // what you want when testing "what does the server actually return".
    for (const raw of flags.positionals) {
        const key = raw as AllTickerMetricKey;
        console.log(`# ${raw}  (provider-direct)`);
        const entries = isRangedKey(key)
            ? await provider.fetch(key as RangedTickerMetricKey)
            : await provider.fetch(key as PointTickerMetricKey);
        printEntries(raw, key, entries, flags);
    }
}

// ---- output helpers ----

function printValue(label: string, value: unknown, flags: Flags): void {
    if (flags.json) {
        console.log(JSON.stringify(value, null, 2));
    } else {
        console.log(`${label} = ${JSON.stringify(value)}`);
    }
}

function printEntries(
    label: string,
    key: AllTickerMetricKey,
    entries: { key: string; value: unknown }[],
    flags: Flags,
): void {
    if (flags.json) {
        console.log(JSON.stringify(entries, null, 2));
        return;
    }

    let shown = entries;
    // For a point key, default to just the metric asked for (across every
    // period the document carried); --all reveals the co-fetched neighbours.
    if (!flags.all && !isRangedKey(key)) {
        try {
            const { metric } = parsePointKey(key as PointTickerMetricKey);
            shown = entries.filter(
                (e) => !isRangedKey(e.key as AllTickerMetricKey)
                    && parsePointKey(e.key as PointTickerMetricKey).metric === metric,
            );
        } catch {
            // Unparsable filter target: fall back to showing everything.
        }
    }

    console.log(`  ${shown.length}/${entries.length} entries`);
    for (const e of shown) {
        const v = typeof e.value === "object" ? JSON.stringify(e.value) : e.value;
        console.log(`  ${e.key}\t${v}`);
    }
}

// ---- dispatch ----

async function main(): Promise<void> {
    const argv = process.argv.slice(2);
    if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") {
        console.log(USAGE);
        return;
    }

    // `-f`/`--fetch` is a top-level shorthand for the fetch command.
    let command = argv[0];
    let rest = argv.slice(1);
    if (command === "-f" || command === "--fetch") command = "fetch";

    const flags = parseFlags(rest);

    switch (command) {
        case "run":
            cmdRun(flags);
            break;
        case "eval":
            cmdEval(flags);
            break;
        case "parse":
            cmdParse(flags);
            break;
        case "fetch":
            await cmdFetch(flags);
            break;
        default:
            fail(`Unknown command: ${command}\n\n${USAGE}`);
    }
}

main().catch((err) => {
    console.error(err instanceof Error ? err.stack ?? err.message : err);
    process.exit(1);
});
