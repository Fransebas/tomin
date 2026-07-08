import { TickerDataProvider } from "../TickerDataProvider";
import { FmpTickerDataProvider } from "./FmpTickerDataProvider";
import { AlphaVantageTickerDataProvider } from "./AlphaVantageTickerDataProvider";

export { FmpTickerDataProvider } from "./FmpTickerDataProvider";
export { AlphaVantageTickerDataProvider } from "./AlphaVantageTickerDataProvider";

// ---- Provider factory ----
//
// One place that knows how to build every TickerDataProvider by name. Each spec
// names the env var that carries the source's API key, so an unknown source (or
// a missing key) fails with a message that says exactly what to set. Callers
// pick a source string; nobody else has to import a concrete provider class.

export type ProviderSpec = {
	// The env var that carries this source's API key.
	envKey: string;
	// Build the provider from a resolved key + verbosity flag.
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
};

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
	const spec = PROVIDERS[source];
	if (!spec) {
		throw new Error(
			`unknown provider source "${source}" (choose one of: ${providerSources().join(", ")})`,
		);
	}
	const apiKey = process.env[spec.envKey];
	if (!apiKey) {
		throw new Error(
			`${spec.envKey} is not set (export it or add it to .env)`,
		);
	}
	return spec.make(apiKey, verbose);
}
