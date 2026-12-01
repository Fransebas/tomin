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
	divideBars,
	PointTickerMetricKey,
	RangedTickerMetricKey, isRangedKey,
	isTickersQuery,
	parsePointKey,
	type PriceBar,
	TICKERS_QUERY,
} from "./TickerResolver/models.js";
import type { TickerListing } from "./TickerResolver/TickerDataProvider.js";
import { createProvider } from "./TickerResolver/providers/index.js";
import { createSqlCache } from "./TickerResolver/sqlite/engines/sqlCacheFactory.js";
import {
	seedTestTickers,
	TEST_ETF_SYMBOLS,
	TEST_STOCK_SYMBOLS,
} from "./TickerResolver/testFixtures.js";
import Interpreter from "./Interpreter.js";
import { createTickerResolver as createResolverHandle } from "./TickerResolver/createResolver.js";
import { BacktestCalculator } from "./backtest/BacktestCalculator.js";
import { NaiveBacktestCalculator } from "./backtest/NaiveBacktestCalculator.js";
import { TerminalBacktestRenderer } from "./backtest/TerminalBacktestRenderer.js";
import type { BacktestResult, CurvePoint } from "./backtest/types.js";
import { Portfolio } from "./builtins/Portfolio.js";
import { Position } from "./builtins/Position.js";
import { Percentage } from "./models/Percentage.js";
import TickerDataCollector from "./TickerDataCollector.js";
import { isPageable, scrollTable } from "./pager.js";
import { canonicalHash } from "./canonicalHash/index.js";
import { compile, describeTokens, describeTree, parse } from "./parse.js";
import { formatParseErrors } from "./parseErrors.js";
import { createDefaultValidator, formatDiagnostics } from "./validation/index.js";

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

// Guard for the interpreting commands: a parse tree built through error recovery
// isn't safe to interpret, so if `parse` collected any syntax errors, print them
// with the friendly formatter and exit 1 before the interpreter ever runs.
function failOnParseErrors(
	parsed: { errors: ReturnType<typeof parse>["errors"] },
	script: string,
	sourceName?: string,
): void {
	if (parsed.errors.length === 0) return;
	console.error(formatParseErrors(parsed.errors, script, sourceName));
	process.exit(1);
}

// ---- commands ----

// Options shared by the interpreting commands (`run`, `eval`, `repl`): where
// the resolver's cache lives and which provider backs a miss. `run` also carries
// the chart knobs (it draws a back-test graph by default); the others ignore them.
type RunOptions = ResolverOptions;

// `run` extends the base with the chart options plus a toggle to suppress it,
// and a `--json` flag to emit the result (a portfolio's holdings) as JSON.
type RunScriptOptions = RunOptions & ChartOptions & { graph: boolean; json: boolean };

async function runScript(
	script: string,
	opts: RunScriptOptions,
	sourceName?: string,
): Promise<void> {
	// The grammar terminates statements with NEWLINE; guarantee a trailing one
	// so a file/string without a final newline doesn't trip error recovery.
	const parsed = parse(script.endsWith("\n") ? script : script + "\n");
	failOnParseErrors(parsed, script, sourceName);

	const handle = await createResolverHandle(opts.cache, opts.source, opts.verbose);
	const interpreter = await Interpreter.createWithHandle(handle);
	try {
		let value: unknown;
		try {
			value = await interpreter.interpret(parsed.tree);
		} catch (err) {
			// A runtime (interpreter) error in `--json` mode belongs in the JSON
			// payload so a programmatic caller gets a parseable `{ error }` on
			// stdout instead of a stack trace on stderr. Still exit 1. Without
			// `--json`, rethrow to the top-level handler's stderr/stack path.
			if (opts.json) {
				console.log(
					JSON.stringify(
						{ error: err instanceof Error ? err.message : String(err) },
						null,
						2,
					),
				);
				process.exitCode = 1;
				return;
			}
			throw err;
		}
		// `--json` emits the result as structured data instead of the formatted
		// table + chart, so it can be piped. For a portfolio this mirrors the text
		// path: the resolved holdings, plus the back-test result under `backtest`
		// (omitted when `--no-graph` is passed, just as the chart would be).
		if (opts.json) {
			const json = await resultToJson(value);
			if (
				opts.graph &&
				value instanceof Portfolio &&
				value.topLevelHoldings().length > 0
			) {
				(json as Record<string, unknown>).backtest = await backtestPortfolio(
					value,
					handle.resolver,
					opts,
				);
			}
			console.log(JSON.stringify(json, null, 2));
			return;
		}
		if (value !== null && value !== undefined) {
			console.log(formatResult(value));
		}
		// A portfolio with holdings also gets its back-tested equity curve charted
		// below the list, unless `--no-graph` was passed. Anything else (a bare
		// number, an empty portfolio) has nothing to price, so the chart is skipped.
		if (
			opts.graph &&
			value instanceof Portfolio &&
			value.topLevelHoldings().length > 0
		) {
			console.log(await chartPortfolio(value, handle.resolver, opts));
		}
	} finally {
		handle.flush();
		handle.close();
	}
}

// Render an interpreter result as plain JSON-able data for `--json`. A Portfolio
// becomes its resolved basket — every fund expanded into its scaled stocks — as
// a `{ name, holdings: [{ symbol, name, weight }] }` object, where `weight` is the
// allocation in percentage points (30 for 30%). Anything else (a bare number, a
// Percentage) is returned as-is for JSON.stringify to handle.
async function resultToJson(value: unknown): Promise<unknown> {
	if (value instanceof Portfolio) {
		const holdings = await value.getHoldings();
		return {
			name: value.portfolioName,
			holdings: holdings.map((position) => ({
				symbol: position.symbol,
				name: position.name ?? null,
				weight: position.weight.getValue(),
			})),
		};
	}
	if (value instanceof Percentage) return value.getValue();
	return value ?? null;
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
					// A syntax error leaves only a recovery tree; report it the
					// friendly way and skip interpretation, but keep the session
					// alive (callback with no error) so the user can try again.
					if (parsed.errors.length > 0) {
						console.error(formatParseErrors(parsed.errors, input));
						return callback(null, undefined);
					}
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

type CompileOptions = { json: boolean };

// Dry-compile a script: parse it to check for syntax errors without interpreting
// it (no resolver, no network). Prints "ok" and exits 0 on a clean parse; lists
// each error and exits 1 otherwise, so it's usable as a CI/pre-commit gate.
function cmdCompile(file: string, opts: CompileOptions): void {
	const script = readFileSync(file, "utf8");
	// Same trailing-newline guarantee as `run`; see runScript.
	const result = compile(script.endsWith("\n") ? script : script + "\n");
	if (opts.json) {
		console.log(JSON.stringify(result, null, 2));
		if (!result.ok) process.exit(1);
		return;
	}
	if (result.ok) {
		console.log(`${file}: ok`);
		return;
	}
	console.error(formatParseErrors(result.errors, script, file));
	process.exit(1);
}

type CanonicalHashOptions = { json: boolean; tokens: boolean };

// Hash a script's canonical token form: the same script always prints the same
// digest, but comments, whitespace and blank lines are stripped first so cosmetic
// edits don't change it. Purely lexical — no resolver, no network, and a syntax
// error doesn't stop it (it hashes whatever tokens the lexer produced). Prints the
// bare hex by default so it pipes; `--json` wraps it, `--tokens` dumps the
// canonical token list it was taken over.
async function cmdCanonicalHash(
	file: string,
	opts: CanonicalHashOptions,
): Promise<void> {
	const script = readFileSync(file, "utf8");
	// One call yields the digest and the exact tokens it was taken over, so the
	// `--tokens` dump can't disagree with the hash printed above it.
	const { hash, tokens } = await canonicalHash(script);
	if (opts.json) {
		const payload: Record<string, unknown> = { file, hash };
		if (opts.tokens) payload.tokens = tokens;
		console.log(JSON.stringify(payload, null, 2));
		return;
	}
	console.log(hash);
	if (opts.tokens) {
		console.log("\n== canonical tokens ==");
		for (const label of tokens) console.log(label);
	}
}

type ValidateOptions = ResolverOptions & { json: boolean };

// `compile` plus a semantic pass: after a clean parse, check every ticker the
// script names against the investable universe and flag any that aren't in it.
// Unlike `compile`, this needs the universe, so it opens the resolver (cache ->
// provider, like `collect`) — a cold cache hits the network. Exits 1 on a syntax
// error OR an unknown ticker; prints "ok" and exits 0 when both pass.
async function cmdValidate(
	file: string,
	opts: ValidateOptions,
): Promise<void> {
	const script = readFileSync(file, "utf8");
	// Same trailing-newline guarantee as `run`; see runScript.
	const source = script.endsWith("\n") ? script : script + "\n";
	const parsed = parse(source);

	// Syntax first: a tree built through error recovery isn't worth checking
	// tickers against, and we never open the resolver for a script that won't run.
	if (parsed.errors.length > 0) {
		if (opts.json) {
			console.log(
				JSON.stringify(
					{ ok: false, errors: parsed.errors, diagnostics: [] },
					null,
					2,
				),
			);
		} else {
			console.error(formatParseErrors(parsed.errors, source, file));
		}
		process.exit(1);
	}

	const { resolver, flush, close } = await createTickerResolver(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	try {
		// Hand the resolver to the validator; each rule derives what it needs (the
		// unknown-ticker rule pulls the universe, cache-first). `run(tree)` mirrors
		// the interpreter's `interpret(tree)`. New rules become active through
		// createDefaultValidator without touching this command.
		const diagnostics = await createDefaultValidator(resolver).run(parsed.tree);
		flush();

		if (diagnostics.length === 0) {
			if (opts.json) {
				console.log(
					JSON.stringify({ ok: true, errors: [], diagnostics: [] }, null, 2),
				);
			} else {
				console.log(`${file}: ok`);
			}
			return;
		}
		if (opts.json) {
			console.log(
				JSON.stringify({ ok: false, errors: [], diagnostics }, null, 2),
			);
		} else {
			console.error(formatDiagnostics(diagnostics, source, file));
		}
		process.exit(1);
	} finally {
		close();
	}
}

function cmdParse(file: string): void {
	const script = readFileSync(file, "utf8");
	const parsed = parse(script);
	console.log("== tokens ==");
	for (const line of describeTokens(parsed)) console.log(line);
	console.log("\n== tree ==");
	for (const line of describeTree(parsed)) console.log(line);
	// `parse` collects errors instead of printing them, so surface any here —
	// non-fatal, since the token/tree dump above is the point of this command.
	if (parsed.errors.length > 0) {
		console.log("\n== errors ==");
		console.log(formatParseErrors(parsed.errors, script, file));
	}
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

type QueryOptions = ResolverOptions & { json: boolean };

// Turn a user-friendly query into a resolver key. A `price` metric (or an
// explicit `@` prefix) is a ranged key; anything else is a point key. This lets
// the caller type `RKLB.price` instead of `@RKLB.price`.
function queryToKey(raw: string): AllTickerMetricKey {
	if (raw.startsWith("@")) return raw as RangedTickerMetricKey;
	if (raw.split(".")[1] === "price") return `@${raw}` as RangedTickerMetricKey;
	return raw as PointTickerMetricKey;
}

// Answer a TickerResolver query: convert each string to a key, resolve it, and
// print the answer. Default output is a `dig`-style one-liner — the value pulled
// out of the resolver envelope, tab-separated so it pipes into cut/awk; `--json`
// dumps the full `{resolved, data|series}` envelope instead.
async function cmdQuery(queries: string[], opts: QueryOptions): Promise<void> {
	const { resolver, flush, close } = await createTickerResolver(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	try {
		for (const raw of queries) {
			const key = queryToKey(raw);
			if (isRangedKey(key)) {
				const response = await resolver.get(key as RangedTickerMetricKey);
				if (opts.json) console.log(JSON.stringify(response, null, 2));
				else printAnswer(raw, answerFromSeries(response.series));
			} else {
				const response = await resolver.get(key as PointTickerMetricKey);
				if (opts.json) console.log(JSON.stringify(response, null, 2));
				else printAnswer(raw, answerFromFacts(response.data));
			}
		}
	} finally {
		flush();
		close();
	}
}

// The single (value, period) a query resolves to, or null when nothing did.
// `period` is the fiscal period a fact is filed under, or the bar date of a
// price — the bit of context that tells you *which* value you got.
type QueryAnswer = { value: unknown; period?: string } | null;

// Pull the one fact out of a point response's nested ticker -> metric -> period
// map. A query names one ticker and one metric, so there is a single metric map
// holding a single (canonical) period; its value is the answer.
function answerFromFacts(
	data: Record<string, Record<string, Record<string, unknown>>>,
): QueryAnswer {
	for (const metrics of Object.values(data)) {
		for (const periods of Object.values(metrics)) {
			const [period, value] = Object.entries(periods)[0] ?? [];
			if (period !== undefined) return { value, period };
		}
	}
	return null;
}

// A price query's answer is the latest bar's close. The series is chronological
// (oldest first, like printSeries' head/tail), so the last bar is newest.
function answerFromSeries(series: PriceBar[]): QueryAnswer {
	const last = series[series.length - 1];
	return last ? { value: last.close, period: last.date } : null;
}

// One answer line: `query<TAB>value<TAB>(period)`, tab-separated so it pipes into
// cut/awk. A list/object value is JSON-encoded onto the single line; a miss
// prints the query with an empty value.
function printAnswer(query: string, answer: QueryAnswer): void {
	if (answer === null) {
		console.log(`${query}\t`);
		return;
	}
	const value =
		typeof answer.value === "object" && answer.value !== null
			? JSON.stringify(answer.value)
			: String(answer.value);
	const period = answer.period ? `\t(${answer.period})` : "";
	console.log(`${query}\t${value}${period}`);
}

// Exercise the RANGE batch path: many price keys resolved in one call. Default
// goes through resolver.getBatch (fetchBatch -> cache.put); --provider hits the
// provider's fetchBatch directly and prints each series, like `fetch --provider`.
// Only range (price) keys are allowed — getBatch and fetchBatch reject the rest.
async function cmdBatch(keys: string[], opts: FetchOptions): Promise<void> {
	const rangeKeys = keys.map((raw) => {
		const key = raw as AllTickerMetricKey;
		if (!isRangedKey(key)) {
			throw new Error(`batch only takes range keys (e.g. @AAPL.price), got ${raw}`);
		}
		return key as RangedTickerMetricKey;
	});

	if (opts.provider) {
		const provider = createProvider(opts.source, opts.verbose);
		const entries = await provider.fetchBatch(rangeKeys);
		for (const entry of entries) {
			printEntries(entry.key as AllTickerMetricKey, [entry], opts);
		}
		return;
	}

	const { resolver, flush, close } = await createTickerResolver(
		opts.cache,
		opts.source,
		opts.verbose,
	);
	try {
		// The thing under test: one getBatch call fans out to the provider's
		// fetchBatch, caches the result, and hands back one price series per key.
		const response = await resolver.getBatch(rangeKeys);
		flush();
		if (opts.json) {
			console.log(JSON.stringify(response, null, 2));
			return;
		}
		// Iterate the series map itself rather than indexing it by `resolved`:
		// the provider files each series under its own canonical key (today a bare
		// `@T.price.daily`), which doesn't match the from/to key `resolved` echoes,
		// so a lookup by the resolved key would come up empty.
		const seriesEntries = Object.entries(response.series) as [
			string,
			PriceBar[],
		][];
		if (seriesEntries.length === 0) {
			console.log("getBatch returned no series");
		}
		for (const [key, series] of seriesEntries) {
			printSeries(key, series, opts.all);
		}
	} finally {
		close();
	}
}

// A returned key's price series: a header line (key + bar count) plus one line
// per bar. A long series prints just its head and tail unless --all is given, so
// a multi-year daily series doesn't flood the terminal.
const SERIES_HEAD_TAIL = 5;
function printSeries(key: string, series: PriceBar[], all: boolean): void {
	console.log(`${key}  (${series.length} bar${series.length === 1 ? "" : "s"})`);
	if (series.length === 0) return;

	if (all || series.length <= SERIES_HEAD_TAIL * 2) {
		for (const bar of series) console.log(`  ${formatBar(bar)}`);
		return;
	}
	for (const bar of series.slice(0, SERIES_HEAD_TAIL)) {
		console.log(`  ${formatBar(bar)}`);
	}
	const hidden = series.length - SERIES_HEAD_TAIL * 2;
	console.log(`  ... ${hidden} more bar${hidden === 1 ? "" : "s"} (use --all to show every bar)`);
	for (const bar of series.slice(-SERIES_HEAD_TAIL)) {
		console.log(`  ${formatBar(bar)}`);
	}
}

// One price bar as a compact line: always the date and close, with adjusted
// close and volume appended only when the source supplied them.
function formatBar(bar: PriceBar): string {
	const parts = [bar.date, `close=${bar.close}`];
	if (bar.adjClose !== undefined) parts.push(`adj=${bar.adjClose}`);
	if (bar.volume !== undefined) parts.push(`vol=${bar.volume}`);
	return parts.join("  ");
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
	failOnParseErrors(parsed, script, file);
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
	const { cache, flush, close } = await createSqlCache(opts.cache);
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

// The chart knobs shared by `backtest` and `run`: the braille canvas size and
// which benchmark (if any) to overlay. `--no-benchmark` sets `benchmark` false.
type ChartOptions = {
	width: number;
	height: number;
	benchmark: string | false;
};

type BacktestOptions = RunOptions & ChartOptions & { json: boolean };

// Resolver type without naming a new import: whatever createResolverHandle hands
// back as `.resolver` (also what the back-test calculators take).
type Resolver = Awaited<ReturnType<typeof createResolverHandle>>["resolver"];

// Back-test a portfolio's basket into a BacktestResult. Given a portfolio and the
// resolver that priced it, the calculator reuses the resolver for raw price series
// (bypassing the interpreter's hydration, as it wants bare numbers), then an
// optional benchmark is overlaid: priced on its own as a single-name back-test,
// clipped to the shared window and renormalized to 1.0 at the common start so the
// lines are comparable. Plain data so a caller can render it or emit it as JSON.
// See NaiveBacktestCalculator.
async function backtestPortfolio(
	portfolio: Portfolio,
	resolver: Resolver,
	opts: ChartOptions,
): Promise<BacktestResult> {
	const result = await new BacktestCalculator(resolver).run(portfolio);

	if (opts.benchmark && result.curve.length > 0) {
		const bench = await new NaiveBacktestCalculator(resolver).run([
			new Position(opts.benchmark, new Percentage(100)),
		]);
		if (bench.curve.length > 0) {
			const [curve, benchCurve] = alignCurves(result.curve, bench.curve);
			if (curve.length > 0 && benchCurve.length > 0) {
				result.curve = curve;
				result.benchmark = { label: opts.benchmark, curve: benchCurve };
			}
		}
	}

	return result;
}

// Back-test a portfolio and render its equity curve as a terminal chart. `run` and
// `backtest` both feed a portfolio through here so the chart is identical. See
// TerminalBacktestRenderer.
async function chartPortfolio(
	portfolio: Portfolio,
	resolver: Resolver,
	opts: ChartOptions,
): Promise<string> {
	const result = await backtestPortfolio(portfolio, resolver, opts);
	const renderer = new TerminalBacktestRenderer({
		width: opts.width,
		height: opts.height,
	});
	return renderer.render(result);
}

// Interpret a script down to a Portfolio, then chart its back-tested equity curve
// in the terminal. One resolver backs both halves: the interpreter resolves the
// script's facts, and chartPortfolio reuses it for the raw price series.
async function cmdBacktest(file: string, opts: BacktestOptions): Promise<void> {
	const script = readFileSync(file, "utf8");
	const parsed = parse(script.endsWith("\n") ? script : script + "\n");
	failOnParseErrors(parsed, script, file);

	const handle = await createResolverHandle(opts.cache, opts.source, opts.verbose);
	const interpreter = await Interpreter.createWithHandle(handle);
	try {
		const value = await interpreter.interpret(parsed.tree);
		if (!(value instanceof Portfolio) || value.topLevelHoldings().length === 0) {
			fail("script did not evaluate to a portfolio with holdings to back-test");
		}
		if (opts.json) {
			const result = await backtestPortfolio(value, handle.resolver, opts);
			console.log(JSON.stringify(result, null, 2));
		} else {
			console.log(await chartPortfolio(value, handle.resolver, opts));
		}
	} finally {
		handle.flush();
		handle.close();
	}
}

// Clip two equity curves to the date range they share and renormalize each to 1.0
// at the common start, so an overlay begins both lines at the same point on the
// same x-axis and reflects performance over the identical window. ISO dates
// compare lexicographically, so plain string comparison orders them.
function alignCurves(a: CurvePoint[], b: CurvePoint[]): [CurvePoint[], CurvePoint[]] {
	const start = a[0].date > b[0].date ? a[0].date : b[0].date;
	const aEnd = a[a.length - 1].date;
	const bEnd = b[b.length - 1].date;
	const end = aEnd < bEnd ? aEnd : bEnd;

	const clip = (curve: CurvePoint[]): CurvePoint[] => {
		const window = curve.filter((p) => p.date >= start && p.date <= end);
		if (window.length === 0) return window;
		const base = window[0].value;
		return window.map((p) => ({ date: p.date, value: divideBars(p.value, base) }));
	};

	return [clip(a), clip(b)];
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

program.name("tomin").description("tomin dev CLI").showHelpAfterError();

// Each shared flag is built by one factory so its spelling and default can't
// drift between commands; only wording (and the cache-tier source default)
// varies per command, and that comes in as an argument.
// The out-of-the-box default: prices (Alpaca, ~2 years of daily bars) come
// from a different source than everything else, via the "market" route;
// fundamentals/etf/tickers fall through to the explicit `default` leg, Alpha
// Vantage — spelled out here rather than left as an implicit fallback (see
// providers/index.ts: a `routed:` string always names its own default, so
// reading the string is enough to know every source it talks to). Batch price
// reads need no separate entry — fetchBatch falls back to the "market" route
// when unset, and Alpaca is the one source with a real batch endpoint.
const DEFAULT_SOURCE = "routed:market=alpaca,default=alphavantage";

// TOMIN_SOURCE lets a default combination (e.g. a different `routed:...` mix)
// live in `.env` instead of being retyped on every invocation; an explicit
// `--source` on the command line still wins. Read lazily (not at module load)
// so a test or embedder that sets it after import still takes effect.
const sourceOption = (
	description = "Data provider to use: fmp | alphavantage | twelvedata | local | alpaca | routed:<kind>=<source>,... (e.g. routed:market=alpaca,fundamentals=fmp,default=alphavantage sends each request kind to a different source; \"default\" is required — no implicit fallback). Defaults to $TOMIN_SOURCE when set.",
	defaultSource = process.env.TOMIN_SOURCE || DEFAULT_SOURCE,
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

// The chart flags shared by `run` and `backtest`: the braille canvas size and the
// benchmark overlay (default VOO; `--no-benchmark` turns it off).
function withChartOptions(cmd: Command): Command {
	return cmd
		.option("--width <n>", "Chart width in characters", (v) => Number.parseInt(v, 10), 64)
		.option("--height <n>", "Chart height in characters", (v) => Number.parseInt(v, 10), 12)
		.option("--benchmark <symbol>", "Overlay a benchmark ticker to compare against", "VOO")
		.option("--no-benchmark", "Chart the portfolio alone, without a benchmark");
}

withChartOptions(
	withRunOptions(
		program
			.command("run")
			.description("Parse and interpret a PortfolioScript file, then chart its portfolio's back-tested equity curve")
			.argument("<file>", "PortfolioScript file to run")
			.option("--no-graph", "Skip the back-test chart; just print the result")
			.addOption(jsonOption("Print the result (a portfolio's resolved holdings) as JSON instead of a table + chart")),
	),
).action((file: string, opts: RunScriptOptions) =>
	runScript(readFileSync(file, "utf8"), opts, file),
);

withChartOptions(
	withRunOptions(
		program
			.command("backtest")
			.description("Interpret a script to a portfolio, then chart its back-tested equity curve")
			.argument("<file>", "PortfolioScript file whose portfolio to back-test")
			.addOption(jsonOption("Print the raw back-test result (equity curve + benchmark) as JSON instead of a chart")),
	),
).action((file: string, opts: BacktestOptions) => cmdBacktest(file, opts));

withRunOptions(
	program
		.command("eval")
		.description("Parse and interpret an inline script string")
		.argument("<script>", "PortfolioScript source"),
).action((script: string, opts: RunOptions) =>
	// `eval` keeps the bare print-the-result behavior: no chart (graph off makes
	// the chart knobs irrelevant).
	runScript(script, { ...opts, graph: false, width: 0, height: 0, benchmark: false, json: false }),
);

withRunOptions(
	program
		.command("repl")
		.description(
			"Interactive PortfolioScript session (state persists across lines)",
		),
).action(cmdRepl);

program
	.command("compile")
	.alias("check")
	.description("Check a script for syntax errors without running it (no network)")
	.argument("<file>", "PortfolioScript file to compile")
	.addOption(jsonOption("Print the compile result ({ ok, errors }) as JSON"))
	.action(cmdCompile)
	.addHelpText(
		"after",
		`
A dry parse: reports syntax errors and nothing else, so it's a cheap gate for CI
or a pre-commit hook. Exits 0 on a clean parse, 1 on any error. It does NOT check
that tickers or metrics exist — that only surfaces when the script runs.

Examples:
  npm run cli -- compile portfolio.ps
  npm run cli -- check portfolio.ps --json`,
	);

withRunOptions(
	program
		.command("validate")
		.alias("lint")
		.description("Check a script for syntax errors AND unknown tickers (loads the universe)")
		.argument("<file>", "PortfolioScript file to validate")
		.addOption(jsonOption("Print the result ({ ok, errors, diagnostics }) as JSON")),
)
	.action((file: string, opts: ValidateOptions) => cmdValidate(file, opts))
	.addHelpText(
		"after",
		`
Everything \`compile\` checks (syntax), plus a semantic pass: every ticker the
script names is looked up in the investable universe, and any that aren't in it
are reported with a caret, the way a syntax error is. Exits 0 when both pass, 1
on any syntax error or unknown ticker.

Unlike \`compile\`, this needs the universe, so it opens the resolver (cache ->
provider, like \`collect\`): a warm cache runs offline, a cold one falls through
to the provider (set the API key matching --source, or \`seed\` a test universe).

Examples:
  npm run cli -- validate portfolio.ps
  npm run cli -- lint portfolio.ps --json
  npm run cli -- validate portfolio.ps --cache cache.sqlite`,
	);

program
	.command("canonical-hash")
	.alias("hash")
	.description("Print a stable hash of a script's canonical token form (no execution)")
	.argument("<file>", "PortfolioScript file to hash")
	.addOption(jsonOption("Print the result ({ file, hash }) as JSON"))
	.option("--tokens", "Also print the canonical token list the hash is taken over", false)
	.action(cmdCanonicalHash)
	.addHelpText(
		"after",
		`
The same script always hashes the same, but comments, whitespace and blank lines
are stripped first (the hash is taken over the canonical token stream), so cosmetic
edits don't change it — a meaningful edit (a different ticker or weight) does. Purely
lexical: no network, and a syntax error still produces a hash. SHA-256 hex.

Examples:
  npm run cli -- canonical-hash portfolio.ps
  npm run cli -- hash portfolio.ps --tokens
  npm run cli -- canonical-hash portfolio.ps --json`,
	);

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
  TWELVEDATA_API_KEY    API key for twelvedata.com        (--source twelvedata)
  TOMIN_SOURCE          Default --source for every command, e.g.
                        "routed:market=alpaca,fundamentals=fmp,default=alphavantage"
                        — put it in .env instead of passing --source every time.

Examples:
  npm run cli -- fetch VOO.revenue AAPL.net_income
  npm run cli -- fetch VOO.revenue --provider
  npm run cli -- fetch IBM.net_income --source alphavantage --provider`,
	);

program
	.command("query")
	.alias("q")
	.description("Resolve a TickerResolver query and print the answer (cache -> provider)")
	.argument("<queries...>", "Ticker queries (e.g. AAPL.revenue, RKLB.price)")
	.addOption(sourceOption())
	.addOption(cacheOption())
	.addOption(jsonOption("Print raw JSON instead of a formatted line"))
	.addOption(verboseOption())
	.action(cmdQuery)
	.addHelpText(
		"after",
		`
A friendlier front door than \`fetch\`: it takes the plain query a user would
type and routes it for you. A \`price\` metric becomes a ranged (price-series)
query; anything else is a point (fundamentals) query. The \`@\` prefix is
optional — add it to force a ranged query.

Examples:
  npm run cli -- query AAPL.revenue
  npm run cli -- query RKLB.price
  npm run cli -- q VOO.holdings MSFT.net_income`,
	);

program
	.command("batch")
	.description("Batch-fetch RANGE (price) keys in one call (resolver.getBatch)")
	.argument("<keys...>", "Range keys (e.g. @AAPL.price @MSFT.price)")
	.addOption(sourceOption())
	.option(
		"--provider",
		"Hit the provider's fetchBatch directly and print each series",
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
	.action(cmdBatch)
	.addHelpText(
		"after",
		`
Only range (price) keys are accepted; point keys are rejected. Alpaca is the
only source that implements fetchBatch today, so use --source alpaca and set
both ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY. Default mode runs through
resolver.getBatch (returns no series yet); --provider prints the fetched bars.

Examples:
  npm run cli -- batch @AAPL.price @MSFT.price --source alpaca
  npm run cli -- batch @AAPL.price --provider --source alpaca`,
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
