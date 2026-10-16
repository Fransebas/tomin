import { describe, it, expect } from "vitest";
import { AlpacaTickerDataProvider } from "./AlpacaTickerDataProvider";
import {
	priceRangeKey,
	Granularity,
	PriceBar,
	PointTickerMetricKey,
	TICKERS_QUERY,
	TickersQuery,
} from "../models";

// A canned two-page bars response keyed by whether the request carries a
// page_token, so the provider's pagination loop is exercised end to end.
function pagedFetch(): typeof fetch {
	const page1 = {
		bars: [
			{ t: "2021-01-04T05:00:00Z", o: 10, h: 11, l: 9, c: 10.5, v: 1000 },
			{ t: "2021-01-05T05:00:00Z", o: 10.5, h: 12, l: 10, c: 11.5, v: 1200 },
		],
		next_page_token: "PAGE2",
	};
	const page2 = {
		bars: [
			{ t: "2021-01-06T05:00:00Z", o: 11.5, h: 13, l: 11, c: 12.5, v: 1300 },
			// A bar with no close is dropped, not emitted as a null.
			{ t: "2021-01-07T05:00:00Z", o: 12.5, h: 13, l: 12 },
		],
		next_page_token: null,
	};
	return (async (input: RequestInfo | URL) => {
		const url = String(input);
		const body = url.includes("page_token=PAGE2") ? page2 : page1;
		return new Response(JSON.stringify(body), { status: 200 });
	}) as typeof fetch;
}

const KEY = priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily);

describe("AlpacaTickerDataProvider", () => {
	it("stitches paginated bars into one canonical range entry", async () => {
		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: pagedFetch(),
		});
		const entries = await provider.fetch(KEY);

		expect(entries).toHaveLength(1);
		expect(entries[0].key).toBe(KEY);
		const bars = entries[0].value as PriceBar[];
		// Three usable bars across two pages; the closeless fourth is dropped.
		expect(bars.map((b) => b.date)).toEqual([
			"2021-01-04",
			"2021-01-05",
			"2021-01-06",
		]);
		expect(bars[0]).toEqual({
			date: "2021-01-04",
			open: 10,
			high: 11,
			low: 9,
			close: 10.5,
			volume: 1000,
		});
	});

	it("sends both auth headers and honours the feed/start options", async () => {
		let seenUrl = "";
		let seenHeaders: Record<string, string> = {};
		const spyFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
			seenUrl = String(input);
			seenHeaders = (init?.headers ?? {}) as Record<string, string>;
			return new Response(
				JSON.stringify({ bars: [], next_page_token: null }),
				{ status: 200 },
			);
		}) as typeof fetch;

		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "my-id",
			apiSecret: "my-secret",
			feed: "sip",
			start: "2010-01-01",
			fetchImpl: spyFetch,
		});
		await provider.fetch(KEY);

		expect(seenHeaders["APCA-API-KEY-ID"]).toBe("my-id");
		expect(seenHeaders["APCA-API-SECRET-KEY"]).toBe("my-secret");
		expect(seenUrl).toContain("/v2/stocks/VOO/bars");
		expect(seenUrl).toContain("feed=sip");
		expect(seenUrl).toContain("start=2010-01-01");
		expect(seenUrl).toContain("adjustment=all");
	});

	it("throws a clear error on a non-OK response", async () => {
		const failFetch = (async () =>
			new Response("forbidden", { status: 403 })) as typeof fetch;
		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: failFetch,
		});
		await expect(provider.fetch(KEY)).rejects.toThrow(/403/);
	});

	it("rejects fundamentals and universe keys (price-only provider)", async () => {
		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: pagedFetch(),
		});
		await expect(
			provider.fetch("VOO.net_income" as PointTickerMetricKey),
		).rejects.toThrow(/fundamentals/);
		await expect(
			provider.fetch(TICKERS_QUERY as TickersQuery),
		).rejects.toThrow(/universe/);
	});
});
