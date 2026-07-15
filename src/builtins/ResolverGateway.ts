import { Value } from "../models/Value";
import {
	fundamentalsKey,
	parsePointKey,
	PointTickerMetricKey,
	TICKERS_QUERY,
} from "../TickerResolver/models";
import { TickerListing } from "../TickerResolver/TickerDataProvider";
import { TickerResolver } from "../TickerResolver/TickerResolver";
import { hydrate } from "./hydration";

// The single door between the interpreter and the resolver. Everything the
// interpreter reads about a ticker goes through here: it builds the resolver
// key, calls the resolver (resolver-layer types in), and hydrates the raw fact
// into an interpreter value (interpreter-layer types out).
//
// This is the one place the layer changes. It is deliberately *domain-shaped*
// (`getFact`, `getUniverse`) rather than resolver-shaped (`get(key)`), so it can
// never be mistaken for a resolver and chained into the resolver -> resolver
// recursion — that recursion must stay entirely in resolver-layer types.
export class ResolverGateway {
	constructor(private resolver: TickerResolver) { }

	// Fetch one fundamentals/ETF fact and hydrate it. `period` is optional: omit
	// it and the resolver fills the default (latest settled quarter, or LATEST for
	// ETF facts); pass it to pin a specific one. Either way the resolver echoes
	// the canonical key back under `resolved`, so we read the value out under
	// *that* key rather than the one we asked with.
	async getFact(ticker: string, metric: string, period?: string): Promise<Value> {
		const key = fundamentalsKey(ticker, metric, period);
		const result = await this.resolver.get(key);
		const resolved = result.resolved[key] as PointTickerMetricKey;
		const { ticker: t, metric: m, period: resolvedPeriod } = parsePointKey(resolved);
		const raw = result.data[t][m][resolvedPeriod!];
		return hydrate(m, raw);
	}

	// The investable universe, straight from the resolver's listing response.
	async getUniverse(): Promise<TickerListing[]> {
		const { listing } = await this.resolver.get(TICKERS_QUERY);
		return listing;
	}
}
