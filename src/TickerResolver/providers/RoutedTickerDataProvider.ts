import {
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	AllTickerMetricKey,
	PointEntry,
	RangeEntry,
	TickersEntry,
	WriteEntry,
	isRangedKey,
	isTickersQuery,
	parsePointKey,
} from "../models";
import { isMarketMetric, isEtfMetric } from "../metrics";
import { TickerDataProvider } from "../TickerDataProvider";

// A TickerDataProvider that sends each request to a different underlying
// source by request kind, e.g. prices from Alpaca, fundamentals from FMP,
// everything else from Alpha Vantage. It never merges data — exactly one
// configured source answers each request, so it fans straight through to
// whichever provider owns that route.
//
// Routing is keyed off the same metric vocabulary the rest of the resolver
// uses (see metrics.ts):
//   - "market"       a spot price, either as a range (`@AAPL.price`) or a
//                    point (`AAPL.price.2026-11-25`) — both are price data,
//                    not a statement.
//   - "etf"          fund-level facts (`holdings`, `sectors`, `net_assets`, ...).
//   - "fundamentals" everything else: income statement / balance sheet / cash
//                    flow line items.
//   - "tickers"      the investable-universe query.
// A route left unconfigured falls back to `default`.
export type RouteKind = "market" | "etf" | "fundamentals" | "tickers";

export type RoutedProviderConfig = {
	// Per-kind overrides. Any kind not present here falls back to `default`.
	routes?: Partial<Record<RouteKind, TickerDataProvider>>;
	// The source used for a kind with no entry in `routes` — Alpha Vantage,
	// unless the caller passes something else.
	default: TickerDataProvider;
	// fetchBatch has no per-kind key to route on (every batch key is a price
	// key today — see TickerDataProvider.fetchBatch); defaults to the "market"
	// route so the same source serves both single and batch price reads.
	batch?: TickerDataProvider;
	verbose?: boolean;
};

export class RoutedTickerDataProvider implements TickerDataProvider {
	private readonly verbose: boolean;

	constructor(private readonly config: RoutedProviderConfig) {
		this.verbose = config.verbose ?? false;
	}

	fetch(key: PointTickerMetricKey): Promise<PointEntry[]>;
	fetch(key: RangedTickerMetricKey): Promise<RangeEntry[]>;
	fetch(query: TickersQuery): Promise<TickersEntry[]>;
	fetch(
		key: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery,
	): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]> {
		if (isTickersQuery(key)) {
			return this.routeFor("tickers").fetch(key);
		}
		if (isRangedKey(key)) {
			// Every range key in this codebase is a price series (see
			// parseRangeKey / priceRangeKey) — there is no "ranged fundamentals".
			return this.routeFor("market").fetch(key);
		}
		const { metric } = parsePointKey(key);
		const kind: RouteKind = isMarketMetric(metric)
			? "market"
			: isEtfMetric(metric)
				? "etf"
				: "fundamentals";
		return this.routeFor(kind).fetch(key);
	}

	fetchBatch(keys: AllTickerMetricKey[]): Promise<WriteEntry[]> {
		const provider = this.config.batch ?? this.routeFor("market");
		return provider.fetchBatch(keys);
	}

	private routeFor(kind: RouteKind): TickerDataProvider {
		const provider = this.config.routes?.[kind] ?? this.config.default;
		if (this.verbose) {
			console.error(`[routed] ${kind} -> ${provider.constructor.name}`);
		}
		return provider;
	}
}
