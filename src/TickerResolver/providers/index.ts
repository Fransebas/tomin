import { TickerDataProvider } from "../TickerDataProvider";
import { FmpTickerDataProvider } from "./FmpTickerDataProvider";
import { AlphaVantageTickerDataProvider } from "./AlphaVantageTickerDataProvider";
import { LocalPriceTickerDataProvider } from "./local/LocalPriceTickerDataProvider";
import { AlpacaTickerDataProvider } from "./AlpacaTickerDataProvider";
import { TwelveDataTickerDataProvider } from "./TwelveDataTickerDataProvider";
import { RoutedTickerDataProvider, RouteKind } from "./RoutedTickerDataProvider";
import type { ConfigSource } from "./config/ConfigSource";
import { EnvConfigSource } from "./config/EnvConfigSource";

export { FmpTickerDataProvider } from "./FmpTickerDataProvider";
export { AlphaVantageTickerDataProvider } from "./AlphaVantageTickerDataProvider";
export { LocalPriceTickerDataProvider } from "./local/LocalPriceTickerDataProvider";
export { AlpacaTickerDataProvider } from "./AlpacaTickerDataProvider";
export { TwelveDataTickerDataProvider } from "./TwelveDataTickerDataProvider";
export { RoutedTickerDataProvider } from "./RoutedTickerDataProvider";
export type { RouteKind, RoutedProviderConfig } from "./RoutedTickerDataProvider";

// ---- Provider factory ----
//
// One place that knows how to build every TickerDataProvider by name. A spec
// optionally names the env var that carries the source's API key, so an unknown
// source (or a missing key) fails with a message that says exactly what to set.
// A keyless source (the local DB) omits `envKey`. Callers pick a source string;
// nobody else has to import a concrete provider class.

export type ProviderSpec = {
	// The env var that carries this source's API key, or undefined for a keyless
	// source (e.g. the local DB). When set, createProvider requires it.
	envKey?: string;
	// Build the provider from a resolved key (empty for a keyless source) + a
	// verbosity flag.
	make: (apiKey: string, verbose: boolean) => TickerDataProvider;
};

export const PROVIDERS: Record<string, ProviderSpec> = {
	fmp: {
		envKey: "FMP_API_KEY",
		make: (apiKey, verbose) => new FmpTickerDataProvider({ apiKey, verbose }),
	},
	alphavantage: {
		envKey: "ALPHAVANTAGE_API_KEY",
		make: (apiKey, verbose) =>
			new AlphaVantageTickerDataProvider({ apiKey, verbose }),
	},
	twelvedata: {
		envKey: "TWELVEDATA_API_KEY",
		make: (apiKey, verbose) =>
			new TwelveDataTickerDataProvider({ apiKey, verbose }),
	},
	local: {
		// No API key: served entirely from the local prices.sqlite DB.
		make: (_apiKey, verbose) => new LocalPriceTickerDataProvider({ verbose }),
	},
	alpaca: {
		// Alpaca needs TWO secrets, but a ProviderSpec names only one envKey. We
		// let the factory validate the key id (so a missing one fails with the same
		// actionable message as every other source) and read the secret here. A
		// missing secret fails loudly rather than sending an unauthenticated
		// request that would 403.
		envKey: "ALPACA_API_KEY_ID",
		make: (apiKeyId, verbose) => {
			const apiSecret = process.env.ALPACA_API_SECRET_KEY;
			if (!apiSecret) {
				throw new Error(
					"ALPACA_API_SECRET_KEY is not set (export it or add it to .env)",
				);
			}
			// Broker partners read market data from a DIFFERENT host than the
			// Trading API: sandbox is data.sandbox.alpaca.markets, production is
			// data.alpaca.markets. Default to sandbox (where fresh Broker keys
			// point) and let ALPACA_DATA_URL override when going to production.
			const baseUrl =
				process.env.ALPACA_DATA_URL ?? "https://data.sandbox.alpaca.markets";
			return new AlpacaTickerDataProvider({
				apiKeyId,
				apiSecret,
				baseUrl,
				verbose,
			});
		},
	},
};

// The prefix that selects the routed provider: `routed:<kind>=<source>,...`
// sends each request kind to a different named source, e.g.
// `routed:market=alpaca,fundamentals=fmp,default=alphavantage`. A kind left
// unlisted falls back to `default` — which a routed string MUST name
// explicitly; there is no implicit fallback source. Spelling it out keeps the
// string self-describing: reading it is enough to know every source it talks
// to, with nothing hidden in this factory. The special kind `batch` picks the
// source for fetchBatch (defaults to the `market` route, like
// RoutedTickerDataProvider itself).
const ROUTED_PREFIX = "routed:";
const ROUTE_KINDS: readonly RouteKind[] = ["market", "etf", "fundamentals", "tickers"];

// The source names the factory knows how to build.
export function providerSources(): string[] {
	return Object.keys(PROVIDERS);
}

// Build a provider for `source`, reading its API key from `config` (defaults
// to the environment — the same process.env lookup this always did, just
// swappable so TominFactory.createWithSettings can hand in explicit settings
// instead of reading them from process.env). Throws with an actionable
// message if the source is unknown or its key is missing; callers decide how
// to surface that (the CLI turns it into an exit).
export function createProvider(
	source: string,
	verbose = false,
	config: ConfigSource = EnvConfigSource.fromDotEnv(),
): TickerDataProvider {
	// `routed:<kind>=<source>,...` builds each leg through createProvider itself,
	// so a routed source can name any other source and its own API key
	// requirements are enforced the same way.
	if (source.startsWith(ROUTED_PREFIX)) {
		const pairs = source.slice(ROUTED_PREFIX.length).split(",").filter(Boolean);
		const routes: Partial<Record<RouteKind, TickerDataProvider>> = {};
		let defaultProvider: TickerDataProvider | undefined;
		let batchProvider: TickerDataProvider | undefined;
		for (const pair of pairs) {
			const [kind, sourceName] = pair.split("=");
			if (!kind || !sourceName) {
				throw new Error(
					`malformed routed entry "${pair}", expected "<kind>=<source>" (e.g. "market=alpaca")`,
				);
			}
			const provider = createProvider(sourceName, verbose, config);
			if (kind === "default") {
				defaultProvider = provider;
			} else if (kind === "batch") {
				batchProvider = provider;
			} else if ((ROUTE_KINDS as string[]).includes(kind)) {
				routes[kind as RouteKind] = provider;
			} else {
				throw new Error(
					`unknown route kind "${kind}" (choose one of: ${ROUTE_KINDS.join(", ")}, default, batch)`,
				);
			}
		}
		if (!defaultProvider) {
			throw new Error(
				`routed source "${source}" needs an explicit "default=<source>" entry (e.g. "default=alphavantage") — there is no implicit fallback`,
			);
		}
		return new RoutedTickerDataProvider({
			default: defaultProvider,
			routes,
			batch: batchProvider,
			verbose,
		});
	}
	const spec = PROVIDERS[source];
	if (!spec) {
		throw new Error(
			`unknown provider source "${source}" (choose one of: ${providerSources().join(", ")})`,
		);
	}
	// A keyless source (the local DB) has no envKey; pass an empty key through.
	if (spec.envKey === undefined) {
		return spec.make("", verbose);
	}
	const apiKey = config.get(spec.envKey);
	if (!apiKey) {
		throw new Error(
			`${spec.envKey} is not set (export it, add it to .env, or pass it in settings)`,
		);
	}
	return spec.make(apiKey, verbose);
}
