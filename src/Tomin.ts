// The programmatic front door to Tomin, for projects that import this one.
//
// It mirrors the dev CLI's vocabulary (run a script, back-test it, query ticker
// data) but not its contract: every method returns domain data, never prints or
// exits. The resolver stack is opened once in `create()` and held for the
// instance's lifetime, so callers pay the cache open/flush/close dance only at
// construction and `close()`, not per call.
//
// The underlying primitives (Interpreter, the back-test calculators, the
// resolver) stay exported in their own modules; this is the ergonomic layer, not
// a wall. Reach `resolver` for anything the facade doesn't cover.

import { BacktestCalculator } from "./backtest/BacktestCalculator.js";
import { NaiveBacktestCalculator } from "./backtest/NaiveBacktestCalculator.js";
import type { BacktestResult, CurvePoint } from "./backtest/types.js";
import { Portfolio } from "./builtins/Portfolio.js";
import { Position } from "./builtins/Position.js";
import Interpreter from "./Interpreter.js";
import {
	type CanonicalHash,
	canonicalHash as canonicalHashOf,
} from "./canonicalHash/index.js";
import { Percentage } from "./models/Percentage.js";
import type { Value } from "./models/Value.js";
import { type CompileResult, compile, parse } from "./parse.js";
import {
	type AllTickerMetricKey,
	divideBars,
	isRangedKey,
	type PointTickerMetricKey,
	type RangedTickerMetricKey,
} from "./TickerResolver/models.js";
import {
	createDefaultValidator,
	type ValidateResult,
} from "./validation/index.js";
import type { ResolverHandle } from "./TickerResolver/createResolver.js";
import type {
	PointQueryResponse,
	RangeQueryResponse,
	TickerResolverImp,
} from "./TickerResolver/TickerResolver.js";
import TickerDataCollector from "./TickerDataCollector.js";

// Prices come from Alpaca (the "market" route); fundamentals/etf/tickers fall
// through to the explicit `default` leg, Alpha Vantage — a `routed:` string
// always names its own default, there is no implicit fallback (see
// providers/index.ts). Batch price reads need no separate entry — fetchBatch
// falls back to the "market" route when unset.
const DEFAULT_SOURCE = "routed:market=alpaca,default=alphavantage";

export interface TominOptions {
	/** SQLite cache file for the resolver. Default `"cache.sqlite"`. */
	cache?: string;
	/** Data provider backing a cache miss. Default `DEFAULT_SOURCE` (see Tomin.ts). */
	source?: string;
	/** Verbose provider logging. Default `false`. */
	verbose?: boolean;
}

export interface BacktestOptions {
	/**
	 * Ticker to overlay as a benchmark, priced on its own and renormalized to the
	 * portfolio's window so the two curves are comparable. Omit (or pass `false`)
	 * for no overlay.
	 */
	benchmark?: string | false;
}

// The resolver flavour the back-test calculators and `.resolver` expose.
type Resolver = TickerResolverImp;

export class Tomin {
	// Not private: TominFactory (the facade's construction front doors) builds
	// a Tomin directly from a handle + interpreter it has already assembled.
	constructor(
		private readonly handle: ResolverHandle,
		private readonly interpreter: Interpreter,
	) {}

	/**
	 * Open the resolver stack (cache + provider) and build an interpreter around
	 * it. Throws before touching the cache if the source is unknown or its API key
	 * is missing (see createProvider).
	 */
	static async create(opts: TominOptions = {}): Promise<Tomin> {
		// Dynamic import so the Node-only provider factory (local/routed,
		// node:sqlite, process.env) never lands in a web bundle's static graph.
		// The browser path uses createWebTickerResolver + fromHandle instead.
		const { createTickerResolver } = await import(
			"./TickerResolver/createResolver.js"
		);
		const handle = await createTickerResolver(
			opts.cache ?? "cache.sqlite",
			opts.source ?? DEFAULT_SOURCE,
			opts.verbose ?? false,
		);
		return Tomin.fromHandle(handle);
	}

	/**
	 * Build around an already-assembled resolver handle — e.g.
	 * `createOfflineTickerResolver()` for tests, or a shared handle. The caller
	 * owns that handle's lifecycle; `close()` here will still flush and release it.
	 */
	static async fromHandle(handle: ResolverHandle): Promise<Tomin> {
		const interpreter = await Interpreter.createWithHandle(handle);
		return new Tomin(handle, interpreter);
	}

	/** The low-level resolver, for anything the facade doesn't wrap. */
	get resolver(): Resolver {
		return this.handle.resolver;
	}

	/**
	 * Parse and interpret a PortfolioScript string down to its value — a
	 * `Portfolio` for an allocation script, or a scalar (`Percentage`, number, …)
	 * for an expression. The interpreter shares this instance's resolver, so facts
	 * resolved here warm the cache for later calls.
	 */
	async run(script: string): Promise<Value> {
		// The grammar terminates statements with NEWLINE; guarantee a trailing one
		// so a string without a final newline doesn't trip error recovery.
		const parsed = parse(script.endsWith("\n") ? script : script + "\n");
		return this.interpreter.interpret(parsed.tree);
	}

	/**
	 * Dry-compile a script: check that it lexes and parses without interpreting it.
	 * Pure syntax — no resolver, no network, no cache — so it answers "would this
	 * run?" cheaply, not "is every ticker and metric valid?". Returns
	 * `{ ok, errors }`; `ok` is true only when `errors` is empty. Unlike `run`, a
	 * syntax error never throws here — it comes back in `errors`.
	 */
	compile(script: string): CompileResult {
		// Same trailing-newline guarantee as `run`: the grammar terminates
		// statements with NEWLINE, so a missing final one would trip error recovery
		// and report a spurious error.
		return compile(script.endsWith("\n") ? script : script + "\n");
	}

	/**
	 * A stable content hash of a script: the same script always returns the same
	 * digest, but comments, whitespace and blank lines are stripped first (it hashes
	 * the canonical token form), so cosmetic edits don't change it — a meaningful
	 * one (a different ticker or weight) does. Purely lexical: no resolver, no
	 * network, and a syntax error never throws (it hashes whatever tokens lexed).
	 * Returns the SHA-256 hex `hash` and the `tokens` it was taken over (so a
	 * caller can show exactly what the digest reflects). See src/canonicalHash.
	 * Async because it hashes via Web Crypto, the one SHA-256 available in both Node
	 * and the browser (where this facade also ships).
	 */
	canonicalHash(script: string): Promise<CanonicalHash> {
		return canonicalHashOf(script);
	}

	/**
	 * Validate a script: everything `compile` checks (syntax), plus a semantic pass
	 * running the validation rule set — today, flagging any ticker not in the
	 * investable universe. Unlike `compile` this needs the universe, so it opens the
	 * resolver (cache -> provider, like `collect`): a cold cache falls through to the
	 * provider. Returns `{ ok, errors, diagnostics }`; `ok` is true only when both
	 * are empty. Never throws for a bad script — problems come back in the result.
	 * Rendering is the caller's job (see `formatParseErrors` / `formatDiagnostics`).
	 */
	async validate(script: string): Promise<ValidateResult> {
		// Same trailing-newline guarantee as `run`/`compile`.
		const parsed = parse(script.endsWith("\n") ? script : script + "\n");
		// Syntax gate: a tree built through error recovery isn't worth checking
		// tickers against, and we don't scan the universe for a script that won't run.
		if (parsed.errors.length > 0) {
			return { ok: false, errors: parsed.errors, diagnostics: [] };
		}
		const diagnostics = await createDefaultValidator(this.resolver).run(
			parsed.tree,
		);
		return { ok: diagnostics.length === 0, errors: [], diagnostics };
	}

	/**
	 * Back-test a portfolio's basket into an equity curve. With `benchmark`, the
	 * benchmark is priced as a single-name back-test, clipped to the shared window
	 * and renormalized to 1.0 at the common start, then attached as
	 * `result.benchmark`.
	 */
	async backtest(
		portfolio: Portfolio,
		opts: BacktestOptions = {},
	): Promise<BacktestResult> {
		const result = await new BacktestCalculator(this.resolver).run(portfolio);

		if (opts.benchmark && result.curve.length > 0) {
			const bench = await new NaiveBacktestCalculator(this.resolver).run([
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

	/**
	 * Convenience: `run` a script, require it to produce a non-empty portfolio,
	 * then `backtest` it. Throws if the script doesn't evaluate to a portfolio with
	 * holdings.
	 */
	async backtestScript(
		script: string,
		opts: BacktestOptions = {},
	): Promise<BacktestResult> {
		const value = await this.run(script);
		if (!(value instanceof Portfolio) || value.topLevelHoldings().length === 0) {
			throw new Error(
				"script did not evaluate to a portfolio with holdings to back-test",
			);
		}
		return this.backtest(value, opts);
	}

	/**
	 * Resolve a TickerResolver query and return the raw response envelope
	 * (`cache -> provider`). A `price` metric (or an explicit `@` prefix) is a
	 * ranged price-series query; anything else is a point fundamentals query.
	 */
	async query(
		q: string,
	): Promise<PointQueryResponse | RangeQueryResponse> {
		const key = queryToKey(q);
		return isRangedKey(key)
			? this.resolver.get(key as RangedTickerMetricKey)
			: this.resolver.get(key as PointTickerMetricKey);
	}

	/**
	 * Static pre-pass: parse the script and report the resolver keys it depends on,
	 * without interpreting it. Needs the ticker universe (via the resolver) to tell
	 * tickers from variables, so a cold cache falls through to the provider.
	 */
	async collect(script: string): Promise<AllTickerMetricKey[]> {
		const parsed = parse(script.endsWith("\n") ? script : script + "\n");
		return new TickerDataCollector(this.resolver).collect(parsed.tree);
	}

	/** Persist the cache image to disk and release it. Idempotent-ish; call once. */
	close(): void {
		this.handle.flush();
		this.handle.close();
	}
}

// Turn a user-friendly query into a resolver key. A `price` metric (or an
// explicit `@` prefix) is a ranged key; anything else is a point key. This lets
// the caller type `RKLB.price` instead of `@RKLB.price`.
function queryToKey(raw: string): AllTickerMetricKey {
	if (raw.startsWith("@")) return raw as RangedTickerMetricKey;
	if (raw.split(".")[1] === "price") return `@${raw}` as RangedTickerMetricKey;
	return raw as PointTickerMetricKey;
}

// Clip two equity curves to the date range they share and renormalize each to 1.0
// at the common start, so an overlay begins both lines at the same point on the
// same x-axis and reflects performance over the identical window. ISO dates
// compare lexicographically, so plain string comparison orders them.
function alignCurves(
	a: CurvePoint[],
	b: CurvePoint[],
): [CurvePoint[], CurvePoint[]] {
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
