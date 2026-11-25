import { TickerDataProvider } from "../TickerDataProvider";
import { FmpTickerDataProvider } from "./FmpTickerDataProvider";
import { AlphaVantageTickerDataProvider } from "./AlphaVantageTickerDataProvider";
import { LocalPriceTickerDataProvider } from "./local/LocalPriceTickerDataProvider";
import { CombinedPriceTickerDataProvider } from "./CombinedPriceTickerDataProvider";
import { AlpacaTickerDataProvider } from "./AlpacaTickerDataProvider";
import { TwelveDataTickerDataProvider } from "./TwelveDataTickerDataProvider";

export { FmpTickerDataProvider } from "./FmpTickerDataProvider";
export { AlphaVantageTickerDataProvider } from "./AlphaVantageTickerDataProvider";
export { LocalPriceTickerDataProvider } from "./local/LocalPriceTickerDataProvider";
export { CombinedPriceTickerDataProvider } from "./CombinedPriceTickerDataProvider";
export { AlpacaTickerDataProvider } from "./AlpacaTickerDataProvider";
export { TwelveDataTickerDataProvider } from "./TwelveDataTickerDataProvider";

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

// The prefix that selects the combined provider: `combined:<recent>` stitches
// the local history DB onto a fresh tail from the named network source, e.g.
// `combined:alphavantage` or `combined:fmp`. The `<recent>` half is built through
// createProvider like any other source (so its API key is required), while the
// history half is always `local`.
const COMBINED_PREFIX = "combined:";

// The source names the factory knows how to build.
export function providerSources(): string[] {
	return Object.keys(PROVIDERS);
}

// Build a provider for `source`, reading its API key from the environment.
// Throws with an actionable message if the source is unknown or its key is
// missing; callers decide how to surface that (the CLI turns it into an exit).
export function createProvider(
	source: string,
	verbose = false,
): TickerDataProvider {
	// `combined:<recent>` composes the local history DB with a network feed.
	if (source.startsWith(COMBINED_PREFIX)) {
		const recentSource = source.slice(COMBINED_PREFIX.length);
		if (!recentSource) {
			throw new Error(
				`combined source needs a recent feed, e.g. "combined:alphavantage" (choose one of: ${providerSources().join(", ")})`,
			);
		}
		const history = createProvider("local", verbose);
		const recent = createProvider(recentSource, verbose);
		// Batch (price) reads route to Alpaca — the one source with a real batch
		// endpoint; the per-key feeds above can't batch without burning quota.
		const batch = createProvider("alpaca", verbose);
		return new CombinedPriceTickerDataProvider(history, recent, batch, {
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
	const apiKey = process.env[spec.envKey];
	if (!apiKey) {
		throw new Error(
			`${spec.envKey} is not set (export it or add it to .env)`,
		);
	}
	return spec.make(apiKey, verbose);
}
