#!/usr/bin/env -S npx tsx
import { Command, Option } from "commander";
import { existsSync, readFileSync } from "node:fs";
import repl from "node:repl";
import { inspect } from "node:util";
import type {
	CacheResponse,
	CacheResponseEntry,
} from "./TickerResolver/TickerCache.js";
import { createTickerResolver } from "./TickerResolver/createResolver.js";
import {
	AllTickerMetricKey,
	PointTickerMetricKey,
	RangedTickerMetricKey, isRangedKey,
	isTickersQuery,
	parsePointKey,
	TICKERS_QUERY,
} from "./TickerResolver/models.js";
import type { TickerListing } from "./TickerResolver/TickerDataProvider.js";
import { createProvider } from "./TickerResolver/providers/index.js";
import { openNodePointCache } from "./TickerResolver/sqlite/nodeSqliteCache.js";
import {
	seedTestTickers,
	TEST_ETF_SYMBOLS,
	TEST_STOCK_SYMBOLS,
} from "./TickerResolver/testFixtures.js";
import Interpreter from "./Interpreter.js";
import TickerDataCollector from "./TickerDataCollector.js";
import { isPageable, scrollTable } from "./pager.js";
import { describeTokens, describeTree, parse } from "./parse.js";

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

// Flags shared by every command that opens the resolver stack: which provider
// backs it, where the SQLite cache lives, and logging. The per-command option
// types below extend this so a command's flags and its type can't drift apart.
type ResolverOptions = {
	source: string;
	cache: string;
	verbose: boolean;
};

type FetchOptions = ResolverOptions & {
	provider: boolean;
	all: boolean;
	json: boolean;
};

function fail(message: string): never {
	console.error(`error: ${message}`);
	process.exit(1);
}

// ---- commands ----

// Options shared by the interpreting commands (`run`, `eval`, `repl`): where
// the resolver's cache lives and which provider backs a miss.
type RunOptions = ResolverOptions;

async function runScript(script: string, opts: RunOptions): Promise<void> {
	// The grammar terminates statements with NEWLINE; guarantee a trailing one
	// so a file/string without a final newline doesn't trip error recovery.
	const parsed = parse(script.endsWith("\n") ? script : script + "\n");

	const interpreter = await Interpreter.create(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	try {
		const value = await interpreter.interpret(parsed.tree);
		if (value !== null && value !== undefined) {
			console.log(formatResult(value));
		}
	} finally {
		interpreter.close();
	}
}

// Render an interpreter result for the terminal. A type with its own toString
// (Percentage prints "30%") wins; other objects go through util.inspect so
// their fields show instead of "[object Object]".
function formatResult(value: unknown): string {
	if (typeof value !== "object" || value === null) return String(value);
	if (value.toString !== Object.prototype.toString) return value.toString();
	return inspect(value);
}

// A Portfolio result with more than this many positions is shown through the
// interactive pager (one window's worth of rows at a time) rather than dumped in
// full; it doubles as the pager's window height.
const PAGE_ROWS = 10;

// Interactive session. One Interpreter lives for the whole run so variables
// defined on one line are visible on the next; each line is parsed fresh and
// fed to it. node:repl supplies the loop (history, Ctrl+C, .exit). Parsing and
// error reporting are untouched for now: ANTLR still prints syntax errors to
// stderr and recovers, and interpret() prints each line's value itself — the
// eval below only keeps runtime throws from killing the session. Once
// interpret() returns values and parse errors are collected, this eval should
// hand results/errors to `callback` and use repl.Recoverable to get a `...`
// continuation prompt for unfinished `if`/`for` blocks.
async function cmdRepl(opts: RunOptions): Promise<void> {
	const interpreter = await Interpreter.create(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	// node:repl fires eval for the next line without waiting for an async
	// callback, so piped/pasted lines would hit the shared interpreter
	// concurrently (`x = 10` still running while `x * 3` reads). Chain every
	// line onto this queue so they run strictly in order.
	let pending: Promise<void> = Promise.resolve();
	const server = repl.start({
		prompt: "ps> ",
		// interpret() logs the value on its own, so eval always reports
		// `undefined`; this keeps the repl from echoing that too.
		ignoreUndefined: true,
		// Render results the same way `run`/`eval` do: a type with its own
		// toString (Percentage, Portfolio) wins over util.inspect, which the
		// repl's default writer would otherwise use and dump raw fields.
		writer: formatResult,
		eval: (input, _context, _file, callback) => {
			if (input.trim() === "") return callback(null, undefined);
			pending = pending.then(async () => {
				try {
					// Same trailing-newline guarantee as runScript.
					const parsed = parse(
						input.endsWith("\n") ? input : input + "\n",
					);
					let value = await interpreter.interpret(parsed.tree);
					// A value that knows how to page itself (Portfolio, and
					// anything else implementing pagePrint) gets handed to the
					// interactive pager on a TTY; we report undefined so the
					// repl does not also print it. scrollTable falls back to a
					// plain dump when it fits or there is no TTY. Everything
					// else prints the way it always has.
					if (
						isPageable(value) &&
						process.stdin.isTTY &&
						process.stdout.isTTY
					) {
						await scrollTable({
							...value.pagePrint(),
							windowSize: PAGE_ROWS,
						});
						callback(null, undefined);
					} else {
						callback(null, value);
					}
				} catch (err) {
					callback(
						err instanceof Error ? err : new Error(String(err)),
						undefined,
					);
				}
			});
		},
	});
	// `.exit`/Ctrl+D ends the session; wait for any in-flight line, then
	// flush + release the cache so fetched facts persist across sessions.
	server.on("exit", () => {
		pending.finally(() => interpreter.close());
	});
}

function cmdParse(file: string): void {
	const parsed = parse(readFileSync(file, "utf8"));
	console.log("== tokens ==");
	for (const line of describeTokens(parsed)) console.log(line);
	console.log("\n== tree ==");
	for (const line of describeTree(parsed)) console.log(line);
}

async function cmdFetch(keys: string[], opts: FetchOptions): Promise<void> {
	if (opts.provider) {
		// Provider-direct: shows the whole document the provider fans out, which
		// is what you want when testing "what does the server actually return".
		const provider = createProvider(opts.source, opts.verbose);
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

	const { resolver, flush, close } = await createTickerResolver(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	try {
		for (const raw of keys) {
			const key = raw as AllTickerMetricKey;
			console.log(`# ${raw}  (via resolver, cache ${opts.cache})`);
			const value = isRangedKey(key)
				? await resolver.get(key as RangedTickerMetricKey)
				: await resolver.get(key as PointTickerMetricKey);
			printValue(raw, value, opts);
		}
	} finally {
		flush();
		close();
	}
}

export type CacheOptions = ResolverOptions & {
	json: boolean;
	// Max rows to print for the `tickers` universe listing (0 = all). Ignored by
	// point/range keys, which carry too few entries to need capping.
	limit: number;
};

// Query the cache tier directly through the resolver's debug view. Unlike
// `fetch`, this never falls through to the provider: a miss stays a miss, so
// you can see exactly what the cache does (and doesn't) hold.
async function cmdCache(keys: string[], opts: CacheOptions): Promise<void> {
	const { resolver, flush, close } = await createTickerResolver(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	// Reach past the resolver to the raw cache tier. The debug view is gated on
	// ETF_ALLOW_DEBUG, which the CLI opts into at startup.
	const debug = resolver.debug();
	try {
		// Collect every row first so the columns can be padded to a shared width;
		// aligning needs to know the widest cell before anything is printed.
		const rows: string[][] = [];
		for (const raw of keys) {
			const key = raw as AllTickerMetricKey;
			const response = isRangedKey(key)
				? await debug.cache.get(key as RangedTickerMetricKey)
				: await debug.cache.get(key as PointTickerMetricKey);
			if (opts.json) {
				console.log(JSON.stringify(response, null, 2));
			} else if (isTickersQuery(key) && response.entries.length > 0) {
				// A tickers query (whole universe or a `tickers.etf` class filter) is
				// one entry holding a big TickerListing[]; the flat table would smear it
				// onto a single line. Print it as its own table.
				printTickersListing(
					response,
					response.entries[0].value as TickerListing[],
					opts.limit,
				);
			} else if (response.entries.length === 0) {
				// A MISS/ERROR has no entries; still emit a row so the status shows.
				rows.push(cacheRow(raw, response, undefined));
			} else {
				// One row per entry (a wildcard `all` hit yields several), labelled by
				// that entry's concrete key.
				for (const entry of response.entries) {
					rows.push(cacheRow(entry.key, response, entry));
				}
			}
		}
		if (!opts.json) printAlignedTable(rows);
	} finally {
		flush();
		close();
	}
}

// Remove keys from the cache tier directly through the resolver's debug view.
// Like `cmdCache`, this never touches the provider — it only drops what the
// cache holds. Each key reports how many stored facts it removed (the `all`
// wildcard can drop several; a plain point key drops at most one).
async function cmdCacheDelete(
	keys: string[],
	opts: CacheOptions,
): Promise<void> {
	const { resolver, flush, close } = await createTickerResolver(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	const debug = resolver.debug();
	try {
		for (const raw of keys) {
			const key = raw as AllTickerMetricKey;
			const response = await debug.cache.delete(key);
			if (opts.json) {
				console.log(JSON.stringify({ key: raw, ...response }, null, 2));
			} else if (response.error) {
				console.log(`${raw}: error: ${response.error}`);
			} else {
				console.log(`${raw}: deleted ${response.deleted}`);
			}
		}
	} finally {
		flush();
		close();
	}
}

type CollectOptions = ResolverOptions & {
	json: boolean;
};

// Static pre-pass: parse the script and report the resolver keys it depends
// on, without interpreting it. The collector needs the ticker universe (via
// the resolver, so a cold cache hits the provider) to tell tickers from
// variables.
async function cmdCollect(file: string, opts: CollectOptions): Promise<void> {
	const script = readFileSync(file, "utf8");
	// Same trailing-newline guarantee as `run`; see runScript.
	const parsed = parse(script.endsWith("\n") ? script : script + "\n");
	const { resolver, flush, close } = await createTickerResolver(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	const collector = new TickerDataCollector(resolver);
	const keys = await collector.collect(parsed.tree);
	flush();
	if (opts.json) {
		console.log(JSON.stringify(keys, null, 2));
	} else {
		console.log(`${keys.length} dependenc${keys.length === 1 ? "y" : "ies"}`);
		for (const key of keys) console.log(`  ${key}`);
	}
	close();
}

// Write the synthetic TEST_STOCK_*/TEST_ETF_* fixtures straight into the SQLite
// cache so tests and manual runs have a deterministic universe with no provider.
// Goes to the cache tier directly (no resolver/provider), then flushes the image
// back to disk. Re-runnable: point facts upsert and the universe unions on
// conflict, so re-seeding just refreshes the same rows.
async function cmdSeed(opts: { cache: string }): Promise<void> {
	const { cache, flush, close } = await openNodePointCache(opts.cache);
	try {
		await seedTestTickers(cache);
		flush();
		const stocks = TEST_STOCK_SYMBOLS.length;
		const etfs = TEST_ETF_SYMBOLS.length;
		console.log(
			`seeded ${stocks} test stocks + ${etfs} test ETFs into ${opts.cache}`,
		);
		console.log(`  stocks: ${TEST_STOCK_SYMBOLS.join(", ")}`);
		console.log(`  etfs:   ${TEST_ETF_SYMBOLS.join(", ")}`);
	} finally {
		close();
	}
}

// ---- output helpers ----

function printValue(
	label: string,
	value: unknown,
	opts: { json: boolean },
): void {
	if (opts.json) {
		console.log(JSON.stringify(value, null, 2));
	} else {
		console.log(`${label} = ${JSON.stringify(value)}`);
	}
}

// Render the reserved `tickers` universe query as a column-aligned table with a
// header row, one line per listing. The universe can run to thousands of rows,
// so `limit` caps how many print (0 = all) and a footer notes the remainder.
function printTickersListing(
	response: CacheResponse,
	listings: TickerListing[],
	limit: number,
): void {
	const total = listings.length;
	// Label with the entry's own key so a `tickers.etf` class filter reads back as
	// itself, not the bare universe.
	const label = (response.entries[0]?.key as string) ?? TICKERS_QUERY;
	console.log(
		`${label}  ${response.status}  (${total} listing${total === 1 ? "" : "s"})`,
	);
	if (total === 0) return;

	const shown = limit > 0 ? listings.slice(0, limit) : listings;
	const header = ["symbol", "name", "exchange", "type", "source"];
	const body = shown.map((l) => [
		l.symbol,
		l.name ?? "-",
		l.exchange ?? "-",
		l.type ?? "-",
		l.source.join(","),
	]);

	const widths = header.map((h, c) =>
		Math.max(h.length, ...body.map((r) => r[c].length)),
	);
	const line = (row: string[]) =>
		row.map((cell, c) => cell.padEnd(widths[c])).join("  ");

	console.log(line(header));
	console.log(widths.map((w) => "-".repeat(w)).join("  "));
	for (const row of body) console.log(line(row));

	if (limit > 0 && total > limit) {
		console.log(`... and ${total - limit} more (use --limit 0 to show all)`);
	}
}

// Turn one retrieved entry into an aligned table row (cells joined later so the
// columns share a width). Layout, once padded:
//   AAPL.revenue.2099Q1  | miss | null        | 2026-07-08T17:50:22.480Z
// `status`/`error` come from the response; `value`/`timestamp` from the entry.
// A MISS/ERROR has no entry, so the value/timestamp cells read empty. The value
// cell carries every retrieved field — a scalar prints raw, an object as
// `field=value` pairs. `--json` bypasses this and emits the raw response.
function cacheRow(
	label: string,
	response: CacheResponse,
	entry: CacheResponseEntry | undefined,
): string[] {
	const cells = [
		label,
		response.status,
		formatValue(entry?.value),
		formatTimestamp(entry?.timestamp ?? 0),
	];
	if (response.error !== undefined) cells.push(`error: ${response.error}`);
	return cells;
}

// Print rows as a ` | `-separated table, left-padding every column except the
// last to the widest cell in that column so everything lines up. Rows may have
// differing cell counts (an error tacks on an extra cell); a missing cell pads
// to empty.
function printAlignedTable(rows: string[][]): void {
	if (rows.length === 0) return;
	const columns = Math.max(...rows.map((r) => r.length));
	const widths: number[] = [];
	for (let c = 0; c < columns; c++) {
		widths[c] = Math.max(...rows.map((r) => (r[c] ?? "").length));
	}
	for (const row of rows) {
		const line = row
			.map((cell, c) =>
				c === row.length - 1 ? cell : cell.padEnd(widths[c]),
			)
			.join(" | ");
		console.log(line);
	}
}

// Collapse a stored value into one line for the compact table. A miss/absent
// value reads `null`; a scalar prints raw; an object/array flattens to
// `path=value` pairs so every field still shows without wrapping to new lines.
function formatValue(value: unknown): string {
	if (value === undefined || value === null) return "null";
	const rows = flatten(value);
	if (rows.length === 1 && rows[0][0] === "value") return rows[0][1];
	return rows.map(([path, v]) => `${path}=${v}`).join(", ");
}

// Render a stored timestamp (ms since epoch) as an ISO string, tolerating the
// missing/zero timestamps a MISS carries.
function formatTimestamp(ms: number): string {
	if (!ms) return "-";
	return new Date(ms).toISOString();
}

// Flatten a stored value into `[path, scalar]` rows so nested objects/arrays
// each land on their own line. A scalar value yields a single `value` row.
function flatten(
	value: unknown,
	prefix = "",
): Array<[string, string]> {
	if (value === null || typeof value !== "object") {
		return [[prefix || "value", formatScalar(value)]];
	}
	const rows: Array<[string, string]> = [];
	const entries: Array<[string, unknown]> = Array.isArray(value)
		? value.map((v, i) => [`[${i}]`, v])
		: Object.entries(value as Record<string, unknown>);
	if (entries.length === 0) {
		return [[prefix || "value", Array.isArray(value) ? "[]" : "{}"]];
	}
	for (const [k, v] of entries) {
		const path = prefix
			? k.startsWith("[")
				? `${prefix}${k}`
				: `${prefix}.${k}`
			: k;
		rows.push(...flatten(v, path));
	}
	return rows;
}

function formatScalar(value: unknown): string {
	if (typeof value === "string") return value;
	return String(value);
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

// Each shared flag is built by one factory so its spelling and default can't
// drift between commands; only wording (and the cache-tier source default)
// varies per command, and that comes in as an argument.
const sourceOption = (
	description = "Data provider to use: fmp | alphavantage | local | combined:<recent> (e.g. combined:alphavantage stitches the local history DB onto a fresh network tail)",
	defaultSource = "combined:alphavantage",
) => new Option("--source <name>", description).default(defaultSource);

const cacheOption = (description = "SQLite cache file for the resolver") =>
	new Option("--cache <path>", description).default("cache.sqlite");

const jsonOption = (
	description = "Print raw JSON instead of a formatted line",
) => new Option("--json", description).default(false);

const verboseOption = () =>
	new Option("-v, --verbose", "Verbose provider logging").default(false);

// The cache-tier commands (`cache`, `delete`) never call the provider — the
// source only selects whose stored keys to look at, hence the fmp default.
const cacheTierSourceOption = () =>
	sourceOption("Data provider whose key to require: fmp | alphavantage", "fmp");

// The interpreting commands take exactly the resolver flags; keep them applied
// together so `run`/`eval`/`repl` can't drift apart.
function withRunOptions(cmd: Command): Command {
	return cmd
		.addOption(sourceOption())
		.addOption(cacheOption())
		.addOption(verboseOption());
}

withRunOptions(
	program
		.command("run")
		.description("Parse and interpret a PortfolioScript file")
		.argument("<file>", "PortfolioScript file to run"),
).action((file: string, opts: RunOptions) =>
	runScript(readFileSync(file, "utf8"), opts),
);

withRunOptions(
	program
		.command("eval")
		.description("Parse and interpret an inline script string")
		.argument("<script>", "PortfolioScript source"),
).action((script: string, opts: RunOptions) => runScript(script, opts));

withRunOptions(
	program
		.command("repl")
		.description(
			"Interactive PortfolioScript session (state persists across lines)",
		),
).action(cmdRepl);

program
	.command("parse")
	.description("Tokenize and print the parse tree (no execution)")
	.argument("<file>", "PortfolioScript file to parse")
	.action(cmdParse);

program
	.command("fetch")
	.description("Fetch ticker facts from a data provider (FMP or Alpha Vantage)")
	.argument("<keys...>", "Ticker metric keys (e.g. VOO.revenue)")
	.addOption(sourceOption())
	.option(
		"--provider",
		"Hit the provider directly instead of going through the resolver (cache -> provider)",
		false,
	)
	.addOption(cacheOption())
	.option(
		"--all",
		"Show every co-fetched neighbour, not just the requested metric",
		false,
	)
	.addOption(jsonOption("Print raw JSON instead of a formatted table"))
	.addOption(verboseOption())
	.action(cmdFetch)
	.addHelpText(
		"after",
		`
Environment (set the one matching --source):
  FMP_API_KEY           API key for financialmodelingprep.com (--source fmp)
  ALPHAVANTAGE_API_KEY  API key for alphavantage.co       (--source alphavantage)

Examples:
  npm run cli -- fetch VOO.revenue AAPL.net_income
  npm run cli -- fetch VOO.revenue --provider
  npm run cli -- fetch IBM.net_income --source alphavantage --provider`,
	);

program
	.command("collect")
	.description("Collect a script's ticker data dependencies (no execution)")
	.argument("<file>", "PortfolioScript file to analyze")
	.addOption(sourceOption())
	.addOption(cacheOption())
	.addOption(jsonOption("Print keys as a JSON array"))
	.addOption(verboseOption())
	.action(cmdCollect)
	.addHelpText(
		"after",
		`
Round 1 of the collect -> resolve -> interpret loop: prints the resolver keys
a script depends on so they can be batch-fetched before the interpreter runs.
Needs the ticker universe to tell tickers from variables, so a cold cache
falls through to the provider (set the API key matching --source).

Examples:
  npm run cli -- collect portfolio.ps
  npm run cli -- collect portfolio.ps --json`,
	);

program
	.command("cache")
	.description("Query the cache tier directly (no provider fallback)")
	.argument("<keys...>", "Ticker metric keys (e.g. VOO.revenue)")
	.addOption(cacheTierSourceOption())
	.addOption(cacheOption("SQLite cache file to query"))
	.option(
		"--limit <n>",
		"Max rows to print for the `tickers` universe listing (0 = all)",
		(v) => Number.parseInt(v, 10),
		50,
	)
	.addOption(jsonOption())
	.addOption(verboseOption())
	.action(cmdCache)
	.addHelpText(
		"after",
		`
A cache HIT prints the stored value; a MISS/ERROR prints the status without
touching the provider. The reserved \`tickers\` query prints the investable
universe as a table (capped by --limit).

Examples:
  npm run cli -- cache VOO.revenue
  npm run cli -- cache VOO.revenue --cache cache.sqlite --json
  npm run cli -- cache tickers --limit 20`,
	);

program
	.command("delete")
	.alias("rm")
	.description("Remove keys from the cache tier (no provider fallback)")
	.argument("<keys...>", "Ticker metric keys (e.g. VOO.revenue.2026Q3)")
	.addOption(cacheTierSourceOption())
	.addOption(cacheOption("SQLite cache file to modify"))
	.addOption(jsonOption())
	.addOption(verboseOption())
	.action(cmdCacheDelete)
	.addHelpText(
		"after",
		`
Prints how many stored facts each key removed. A point key removes at most one;
the \`all\` metric wildcard (e.g. VOO.all.2026Q3) removes every metric held for
that ticker+period. Abbreviated keys (no period) and ranged keys are rejected /
no-ops, matching the cache's read side.

Examples:
  npm run cli -- delete VOO.revenue.2026Q3
  npm run cli -- rm VOO.all.2026Q3 --cache cache.sqlite`,
	);

program
	.command("seed")
	.description("Seed synthetic test tickers into the SQLite cache")
	.addOption(cacheOption("SQLite cache file to seed"))
	.action(cmdSeed)
	.addHelpText(
		"after",
		`
Writes a self-contained mini universe — TEST_STOCK_A…K and TEST_ETF_A/B — into
the cache with no provider call, so tests and manual runs have deterministic
data. Stock fundamentals land under the current settled quarter (the period a
bare metric key resolves to); ETF facts under LATEST. Re-runnable.

Examples:
  npm run cli -- seed
  npm run cli -- seed --cache cache.sqlite`,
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
