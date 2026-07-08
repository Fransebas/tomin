#!/usr/bin/env -S npx tsx
import { existsSync, readFileSync } from "node:fs";
import { Command } from "commander";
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

// The CLI is a sanctioned caller of the resolver's debug view; opt in so
// `resolver.debug()` doesn't throw. See TickerResolver.debug().
process.env.ETF_ALLOW_DEBUG = "1";

// A single entry point for exercising the pieces of the project by hand:
//   - `run`/`parse` walk the parser + interpreter (no network),
//   - `fetch` goes through the cache+resolver by default (with --provider it
//     hits the FMP provider directly).

type FetchOptions = {
	provider: boolean;
	all: boolean;
	json: boolean;
	verbose: boolean;
	cache: string;
};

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

function cmdParse(file: string): void {
	const parsed = parse(readFileSync(file, "utf8"));
	console.log("== tokens ==");
	for (const line of describeTokens(parsed)) console.log(line);
	console.log("\n== tree ==");
	for (const line of describeTree(parsed)) console.log(line);
}

async function cmdFetch(keys: string[], opts: FetchOptions): Promise<void> {
	const apiKey = process.env.FMP_API_KEY;
	if (!apiKey) fail("FMP_API_KEY is not set (export it or add it to .env)");

	const provider = new FmpTickerDataProvider({
		apiKey,
		verbose: opts.verbose,
	});

	if (opts.provider) {
		// Provider-direct: shows the whole document the provider fans out, which
		// is what you want when testing "what does the server actually return".
		for (const raw of keys) {
			const key = raw as AllTickerMetricKey;
			console.log(`# ${raw}  (provider-direct)`);
			const entries = isRangedKey(key)
				? await provider.fetch(key as RangedTickerMetricKey)
				: await provider.fetch(key as PointTickerMetricKey);
			printEntries(key, entries, opts);
		}
		return;
	}

	const { cache, flush, close } = await openNodePointCache(opts.cache);
	const resolver = new TickerResolverImp(provider, cache);
	try {
		for (const raw of keys) {
			const key = raw as AllTickerMetricKey;
			console.log(`# ${raw}  (via resolver, cache ${opts.cache})`);
			const value = isRangedKey(key)
				? await resolver.getRange(key as RangedTickerMetricKey)
				: await resolver.get(key as PointTickerMetricKey);
			printValue(raw, value, opts);
		}
	} finally {
		flush();
		close();
	}
}

// ---- output helpers ----

function printValue(label: string, value: unknown, opts: FetchOptions): void {
	if (opts.json) {
		console.log(JSON.stringify(value, null, 2));
	} else {
		console.log(`${label} = ${JSON.stringify(value)}`);
	}
}

function printEntries(
	key: AllTickerMetricKey,
	entries: { key: string; value: unknown }[],
	opts: FetchOptions,
): void {
	if (opts.json) {
		console.log(JSON.stringify(entries, null, 2));
		return;
	}

	let shown = entries;
	// For a point key, default to just the metric asked for (across every
	// period the document carried); --all reveals the co-fetched neighbours.
	if (!opts.all && !isRangedKey(key)) {
		try {
			const { metric } = parsePointKey(key as PointTickerMetricKey);
			shown = entries.filter(
				(e) =>
					!isRangedKey(e.key as AllTickerMetricKey) &&
					parsePointKey(e.key as PointTickerMetricKey).metric ===
						metric,
			);
		} catch {
			// Unparsable filter target: fall back to showing everything.
		}
	}

	console.log(`  ${shown.length}/${entries.length} entries`);
	for (const e of shown) {
		const v =
			typeof e.value === "object" ? JSON.stringify(e.value) : e.value;
		console.log(`  ${e.key}\t${v}`);
	}
}

// ---- dispatch ----

const program = new Command();

program.name("etfMaker").description("etfMaker dev CLI").showHelpAfterError();

program
	.command("run")
	.description("Parse and interpret a PortfolioScript file")
	.argument("<file>", "PortfolioScript file to run")
	.action((file: string) => runScript(readFileSync(file, "utf8")));

program
	.command("eval")
	.description("Parse and interpret an inline script string")
	.argument("<script>", "PortfolioScript source")
	.action((script: string) => runScript(script));

program
	.command("parse")
	.description("Tokenize and print the parse tree (no execution)")
	.argument("<file>", "PortfolioScript file to parse")
	.action(cmdParse);

program
	.command("fetch")
	.description("Fetch ticker facts from the data provider (FMP)")
	.argument("<keys...>", "Ticker metric keys (e.g. VOO.revenue)")
	.option(
		"--provider",
		"Hit the provider directly instead of going through the resolver (cache -> provider)",
		false,
	)
	.option(
		"--cache <path>",
		"SQLite cache file for the resolver",
		"cache.sqlite",
	)
	.option(
		"--all",
		"Show every co-fetched neighbour, not just the requested metric",
		false,
	)
	.option("--json", "Print raw JSON instead of a formatted table", false)
	.option("-v, --verbose", "Verbose provider logging", false)
	.action(cmdFetch)
	.addHelpText(
		"after",
		`
Environment:
  FMP_API_KEY           API key for financialmodelingprep.com (required)

Examples:
  npm run cli -- fetch VOO.revenue AAPL.net_income
  npm run cli -- fetch VOO.revenue --provider`,
	);

// `-f`/`--fetch` stays a top-level shorthand for the fetch command.
program.parseAsync(rewriteFetchShorthand(process.argv)).catch((err) => {
	console.error(err instanceof Error ? (err.stack ?? err.message) : err);
	process.exit(1);
});

// Map a leading `-f`/`--fetch` token to the `fetch` subcommand so the old
// shorthand (`npm run cli -- -f "VOO.revenue"`) keeps working.
function rewriteFetchShorthand(argv: string[]): string[] {
	const out = argv.slice();
	if (out[2] === "-f" || out[2] === "--fetch") out[2] = "fetch";
	return out;
}
