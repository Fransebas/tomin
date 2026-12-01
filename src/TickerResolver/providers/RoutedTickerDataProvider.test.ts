import { describe, expect, it } from "vitest";
import {
	AllTickerMetricKey,
	TICKERS_QUERY,
	fundamentalsKey,
	priceRangeKey,
	Granularity,
} from "../models";
import { TickerDataProvider } from "../TickerDataProvider";
import { RoutedTickerDataProvider } from "./RoutedTickerDataProvider";

// A stub provider that just tags every response with its own name, so a test
// can assert which configured source a request was routed to without caring
// about the actual value.
function taggedProvider(name: string): TickerDataProvider {
	return {
		async fetch(key: AllTickerMetricKey) {
			return [{ key, value: name }] as any;
		},
		async fetchBatch(keys: AllTickerMetricKey[]) {
			return keys.map((key) => ({ key, value: name })) as any;
		},
	} as TickerDataProvider;
}

describe("RoutedTickerDataProvider", () => {
	it("routes a price range key to the market provider", async () => {
		const routed = new RoutedTickerDataProvider({
			default: taggedProvider("default"),
			routes: { market: taggedProvider("market") },
		});
		const key = priceRangeKey("AAPL", "price", undefined, undefined, Granularity.Daily);
		const [{ value }] = await routed.fetch(key);
		expect(value).toBe("market");
	});

	it("routes a spot-price point key to the market provider", async () => {
		const routed = new RoutedTickerDataProvider({
			default: taggedProvider("default"),
			routes: { market: taggedProvider("market") },
		});
		const [{ value }] = await routed.fetch(fundamentalsKey("AAPL", "price"));
		expect(value).toBe("market");
	});

	it("routes a statement metric to the fundamentals provider", async () => {
		const routed = new RoutedTickerDataProvider({
			default: taggedProvider("default"),
			routes: { fundamentals: taggedProvider("fundamentals") },
		});
		const [{ value }] = await routed.fetch(fundamentalsKey("AAPL", "revenue"));
		expect(value).toBe("fundamentals");
	});

	it("routes an ETF metric to the etf provider", async () => {
		const routed = new RoutedTickerDataProvider({
			default: taggedProvider("default"),
			routes: { etf: taggedProvider("etf") },
		});
		const [{ value }] = await routed.fetch(fundamentalsKey("VOO", "net_assets"));
		expect(value).toBe("etf");
	});

	it("routes the universe query to the tickers provider", async () => {
		const routed = new RoutedTickerDataProvider({
			default: taggedProvider("default"),
			routes: { tickers: taggedProvider("tickers") },
		});
		const [{ value }] = await routed.fetch(TICKERS_QUERY);
		expect(value).toBe("tickers");
	});

	it("falls back to default for any route not configured", async () => {
		const routed = new RoutedTickerDataProvider({ default: taggedProvider("default") });
		const [{ value }] = await routed.fetch(fundamentalsKey("AAPL", "revenue"));
		expect(value).toBe("default");
	});

	it("routes fetchBatch to the batch override when given, not the market route", async () => {
		const routed = new RoutedTickerDataProvider({
			default: taggedProvider("default"),
			routes: { market: taggedProvider("market") },
			batch: taggedProvider("batch"),
		});
		const key = priceRangeKey("AAPL", "price", undefined, undefined, Granularity.Daily);
		const [{ value }] = await routed.fetchBatch([key]);
		expect(value).toBe("batch");
	});

	it("falls back fetchBatch to the market route when no batch override is given", async () => {
		const routed = new RoutedTickerDataProvider({
			default: taggedProvider("default"),
			routes: { market: taggedProvider("market") },
		});
		const key = priceRangeKey("AAPL", "price", undefined, undefined, Granularity.Daily);
		const [{ value }] = await routed.fetchBatch([key]);
		expect(value).toBe("market");
	});
});
