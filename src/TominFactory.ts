// Construction for Tomin, split out of the facade itself so Tomin.ts only
// has to carry the instance API.
//
// Three front doors, each its own method with its own options — a caller
// never has to learn what a "resolver" or a "handle" is to get a working
// Tomin:
//   - createFromEnv        — a named source, API keys read from process.env/.env
//   - createWithSettings   — a named source, API keys passed in directly
//   - createWithProviders  — your own TickerDataProvider instance(s), no
//                            registry, no source string at all
//
// `fromHandle` stays as the low-level escape hatch for callers who already
// have a ResolverHandle (the browser build, tests, or anything else that
// assembles the cache/provider stack itself) — not something a normal caller
// building a provider needs to reach for.

import Interpreter from "./Interpreter.js";
import { Tomin } from "./Tomin.js";
import type { ResolverHandle } from "./TickerResolver/createResolver.js";
import type { TickerDataProvider } from "./TickerResolver/TickerDataProvider.js";
import type { RouteKind } from "./TickerResolver/providers/RoutedTickerDataProvider.js";

// Prices come from Alpaca (the "market" route); fundamentals/etf/tickers fall
// through to the explicit `default` leg, Alpha Vantage — a `routed:` string
// always names its own default, there is no implicit fallback (see
// providers/index.ts). Batch price reads need no separate entry — fetchBatch
// falls back to the "market" route when unset.
const DEFAULT_SOURCE = "routed:market=alpaca,default=alphavantage";

export interface CreateFromEnvOptions {
	/** SQLite cache file for the resolver. Default `"cache.sqlite"`. */
	cache?: string;
	/**
	 * A registered source name, or a `routed:` string combining several (see
	 * createProvider). Default `"routed:market=alpaca,default=alphavantage"`.
	 */
	source?: string;
	/** Verbose provider logging. Default `false`. */
	verbose?: boolean;
}

export interface CreateWithSettingsOptions {
	/** SQLite cache file for the resolver. Default `"cache.sqlite"`. */
	cache?: string;
	/**
	 * A registered source name, or a `routed:` string combining several (see
	 * createProvider). Default `"routed:market=alpaca,default=alphavantage"`.
	 */
	source?: string;
	/** Verbose provider logging. Default `false`. */
	verbose?: boolean;
	/**
	 * The settings `source` needs (API keys, etc.), spelled out directly instead
	 * of read from the environment — e.g. `{ FMP_API_KEY: "..." }`. Keyed the same
	 * way env vars are (see each provider's settings in providers/index.ts).
	 */
	settings: Record<string, string>;
}

// One TickerDataProvider per request kind, for a caller who already built
// their own provider(s) and just wants them wired straight in — no registry,
// no source string, no API keys to name. `default` answers anything not
// named below; the rest are optional per-kind overrides. See RouteKind
// (providers/RoutedTickerDataProvider.ts) for what each kind covers.
export interface ProviderRoutes {
	/** Answers any request kind with no more specific entry below. */
	default: TickerDataProvider;
	/** Spot prices (point or range). */
	market?: TickerDataProvider;
	/** Fund-level facts (holdings, sectors, net_assets, ...). */
	etf?: TickerDataProvider;
	/** Income statement / balance sheet / cash flow line items. */
	fundamentals?: TickerDataProvider;
	/** The investable-universe query. */
	tickers?: TickerDataProvider;
	/** Batch price reads. Defaults to `market`, then `default`, if unset. */
	batch?: TickerDataProvider;
}

export interface CreateWithProvidersOptions {
	/** SQLite cache file for the resolver. Default `"cache.sqlite"`. */
	cache?: string;
	/** Verbose provider logging. Default `false`. */
	verbose?: boolean;
	/** The provider(s) to serve data requests. */
	providers: ProviderRoutes;
}

// Every option `createFromConfig` can carry, as plain JSON — no provider
// instances, since those can't round-trip through a config file.
export interface TominConfig {
	/** SQLite cache file for the resolver. Default `"cache.sqlite"`. */
	cache?: string;
	/**
	 * A registered source name, or a `routed:` string combining several (see
	 * createProvider). Default `"routed:market=alpaca,default=alphavantage"`.
	 */
	source?: string;
	/** Verbose provider logging. Default `false`. */
	verbose?: boolean;
	/**
	 * The settings `source` needs (API keys, etc.). Omit to read them from the
	 * environment instead (shell-exported vars plus a project-root `.env`),
	 * same as `createFromEnv`.
	 */
	settings?: Record<string, string>;
}

export class TominFactory {
	/**
	 * Build a Tomin from a named source, configured entirely from the
	 * environment — shell-exported vars, plus a project-root `.env` file filling
	 * any gaps (a real exported var always wins). Throws before touching the
	 * cache if the source is unknown or a required setting is missing.
	 */
	static async createFromEnv(opts: CreateFromEnvOptions = {}): Promise<Tomin> {
		const [{ createTickerResolver }, { EnvConfigSource }] = await Promise.all([
			import("./TickerResolver/createResolver.js"),
			import("./TickerResolver/providers/config/EnvConfigSource.js"),
		]);
		const handle = await createTickerResolver(
			opts.cache ?? "cache.sqlite",
			opts.source ?? DEFAULT_SOURCE,
			opts.verbose ?? false,
			EnvConfigSource.fromDotEnv(),
		);
		return TominFactory.fromHandle(handle);
	}

	/**
	 * Build a Tomin from a named source, with its settings (API keys, etc.)
	 * spelled out directly instead of read from the environment. Throws before
	 * touching the cache if the source is unknown or a required setting is
	 * missing.
	 */
	static async createWithSettings(opts: CreateWithSettingsOptions): Promise<Tomin> {
		const [{ createTickerResolver }, { ObjectConfigSource }] = await Promise.all([
			import("./TickerResolver/createResolver.js"),
			import("./TickerResolver/providers/config/ObjectConfigSource.js"),
		]);
		const handle = await createTickerResolver(
			opts.cache ?? "cache.sqlite",
			opts.source ?? DEFAULT_SOURCE,
			opts.verbose ?? false,
			new ObjectConfigSource(opts.settings),
		);
		return TominFactory.fromHandle(handle);
	}

	/**
	 * Build a Tomin straight from provider instance(s) you already built — no
	 * registry, no source string, no settings to name. A single
	 * `{ providers: { default: myProvider } }` works for "one provider, no
	 * routing"; add `market`/`etf`/`fundamentals`/`tickers`/`batch` to split
	 * request kinds across more than one.
	 */
	static async createWithProviders(opts: CreateWithProvidersOptions): Promise<Tomin> {
		const { default: defaultProvider, market, etf, fundamentals, tickers, batch } =
			opts.providers;
		const routes: Partial<Record<RouteKind, TickerDataProvider>> = {};
		if (market) routes.market = market;
		if (etf) routes.etf = etf;
		if (fundamentals) routes.fundamentals = fundamentals;
		if (tickers) routes.tickers = tickers;
		// Skip the router entirely for the common "just one provider" case —
		// no routing decision to make, so don't pay for one.
		const provider =
			Object.keys(routes).length === 0 && !batch
				? defaultProvider
				: await (async () => {
						const { RoutedTickerDataProvider } = await import(
							"./TickerResolver/providers/RoutedTickerDataProvider.js"
						);
						return new RoutedTickerDataProvider({
							default: defaultProvider,
							routes,
							batch,
							verbose: opts.verbose ?? false,
						});
					})();
		// No source string here — go straight to the provider-direct primitive
		// instead of createTickerResolver, which expects a source to resolve via
		// createProvider.
		const { openResolver } = await import("./TickerResolver/createResolver.js");
		const handle = await openResolver(opts.cache ?? "cache.sqlite", provider);
		return TominFactory.fromHandle(handle);
	}

	/**
	 * Build a Tomin from a single JSON config — either an already-parsed
	 * `TominConfig` object or a path to a JSON file holding one. Mirrors how
	 * Firebase's `cert()`/`initializeApp()` accept either a config object or a
	 * path to one: pass `settings` explicitly to configure it directly (like
	 * `createWithSettings`), or omit it to fall back to the environment (like
	 * `createFromEnv`).
	 */
	static async createFromConfig(config: TominConfig | string): Promise<Tomin> {
		const resolved = typeof config === "string" ? await TominFactory.readConfigFile(config) : config;
		return resolved.settings
			? TominFactory.createWithSettings({
					cache: resolved.cache,
					source: resolved.source,
					verbose: resolved.verbose,
					settings: resolved.settings,
				})
			: TominFactory.createFromEnv({
					cache: resolved.cache,
					source: resolved.source,
					verbose: resolved.verbose,
				});
	}

	private static async readConfigFile(path: string): Promise<TominConfig> {
		const { readFile } = await import("node:fs/promises");
		const contents = await readFile(path, "utf8");
		return JSON.parse(contents) as TominConfig;
	}

	/**
	 * Build around an already-assembled resolver handle — e.g.
	 * `createOfflineTickerResolver()` for tests, `createWebTickerResolver()` for
	 * the browser build, or a shared handle. The caller owns that handle's
	 * lifecycle; `close()` here will still flush and release it. A normal
	 * caller with a `TickerDataProvider` of their own wants `createWithProviders`
	 * instead — this is the lower-level primitive it's built on.
	 */
	static async fromHandle(handle: ResolverHandle): Promise<Tomin> {
		const interpreter = await Interpreter.createWithHandle(handle);
		return new Tomin(handle, interpreter);
	}
}
