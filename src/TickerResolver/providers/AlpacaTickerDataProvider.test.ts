import { describe, it, expect } from "vitest";
import { AlpacaTickerDataProvider } from "./AlpacaTickerDataProvider";
import {
	priceRangeKey,
	fundamentalsKey,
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

	it("fans a price point key into forward-filled per-day facts from the same bar series", async () => {
		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: pagedFetch(),
		});
		// A bare point key (no period) routes through the same bars as the range
		// path, not the fundamentals throw.
		const entries = await provider.fetch(
			fundamentalsKey("VOO", "price") as PointTickerMetricKey,
		);
		const byKey = new Map(entries.map((e) => [e.key, e.value]));

		expect(byKey.get(fundamentalsKey("VOO", "price", "2021-01-04"))).toBe(10.5);
		expect(byKey.get(fundamentalsKey("VOO", "price", "2021-01-05"))).toBe(11.5);
		expect(byKey.get(fundamentalsKey("VOO", "price", "2021-01-06"))).toBe(12.5);
		// forward-filled: the day after the last kept bar carries its close
		expect(byKey.get(fundamentalsKey("VOO", "price", "2021-01-07"))).toBe(12.5);
		// nothing before the first bar
		expect(byKey.has(fundamentalsKey("VOO", "price", "2021-01-03"))).toBe(false);
	});
});

// A valid letter-only ticker for index n (assertTicker rejects digits), prefixed
// so every ticker is >=2 uppercase letters and distinct.
function tickerFor(n: number): string {
	let s = "";
	let x = n + 1;
	while (x > 0) {
		s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
		x = Math.floor((x - 1) / 26);
	}
	return "T" + s;
}

const rangeKey = (ticker: string) =>
	priceRangeKey(ticker, "price", undefined, undefined, Granularity.Daily);

describe("AlpacaTickerDataProvider.fetchBatch", () => {
	it("fetches many symbols via the multi-symbol endpoint, one entry per key", async () => {
		let seenUrl = "";
		const multiFetch = (async (input: RequestInfo | URL) => {
			seenUrl = String(input);
			return new Response(
				JSON.stringify({
					bars: {
						AAPL: [
							{ t: "2021-01-04T05:00:00Z", c: 10 },
							{ t: "2021-01-05T05:00:00Z", c: 11 },
						],
						MSFT: [{ t: "2021-01-04T05:00:00Z", c: 20 }],
					},
					next_page_token: null,
				}),
				{ status: 200 },
			);
		}) as typeof fetch;

		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: multiFetch,
		});
		const keys = [rangeKey("AAPL"), rangeKey("MSFT")];
		const entries = await provider.fetchBatch(keys);

		// One multi-symbol request (symbols comma-joined, URL-encoded).
		expect(seenUrl).toContain("/v2/stocks/bars?");
		expect(seenUrl).toContain("symbols=AAPL%2CMSFT");

		expect(entries).toHaveLength(2);
		expect(entries[0].key).toBe(keys[0]);
		expect((entries[0].value as PriceBar[]).map((b) => b.date)).toEqual([
			"2021-01-04",
			"2021-01-05",
		]);
		expect((entries[1].value as PriceBar[]).map((b) => b.date)).toEqual([
			"2021-01-04",
		]);
	});

	it("translates share-class tickers to Alpaca's dotted spelling and back", async () => {
		let seenUrl = "";
		const f = (async (input: RequestInfo | URL) => {
			seenUrl = String(input);
			return new Response(
				JSON.stringify({
					// Alpaca echoes the dotted spelling, not our normalized form.
					bars: { "BRK.B": [{ t: "2021-01-04T05:00:00Z", c: 300 }] },
					next_page_token: null,
				}),
				{ status: 200 },
			);
		}) as typeof fetch;

		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: f,
		});
		const key = rangeKey("BRK_B");
		const entries = await provider.fetchBatch([key]);

		// Request carries the dotted symbol (url-encoded "."), not "BRK_B".
		expect(seenUrl).toContain("symbols=BRK.B");
		// The response's dotted key is matched back to the BRK_B bucket.
		expect(entries).toHaveLength(1);
		expect(entries[0].key).toBe(key);
		expect((entries[0].value as PriceBar[]).map((b) => b.close)).toEqual([300]);
	});

	it("accumulates a symbol's bars across pages", async () => {
		const page1 = {
			bars: { AAPL: [{ t: "2021-01-04T05:00:00Z", c: 10 }] },
			next_page_token: "P2",
		};
		const page2 = {
			bars: {
				AAPL: [{ t: "2021-01-05T05:00:00Z", c: 11 }],
				MSFT: [{ t: "2021-01-04T05:00:00Z", c: 20 }],
			},
			next_page_token: null,
		};
		const f = (async (input: RequestInfo | URL) => {
			const body = String(input).includes("page_token=P2") ? page2 : page1;
			return new Response(JSON.stringify(body), { status: 200 });
		}) as typeof fetch;

		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: f,
		});
		const entries = await provider.fetchBatch([rangeKey("AAPL"), rangeKey("MSFT")]);
		const aapl = entries.find((e) => e.key.includes("AAPL"))!.value as PriceBar[];
		const msft = entries.find((e) => e.key.includes("MSFT"))!.value as PriceBar[];
		expect(aapl.map((b) => b.date)).toEqual(["2021-01-04", "2021-01-05"]);
		expect(msft.map((b) => b.date)).toEqual(["2021-01-04"]);
	});

	it("chunks more than 100 symbols into separate requests", async () => {
		const symbolsSeen: string[][] = [];
		const f = (async (input: RequestInfo | URL) => {
			const url = new URL(String(input));
			symbolsSeen.push((url.searchParams.get("symbols") ?? "").split(","));
			return new Response(
				JSON.stringify({ bars: {}, next_page_token: null }),
				{ status: 200 },
			);
		}) as typeof fetch;

		const provider = new AlpacaTickerDataProvider({
			apiKeyId: "id",
			apiSecret: "secret",
			fetchImpl: f,
		});
		// 250 distinct tickers -> 3 chunks of 100, 100, 50.
		const keys = Array.from({ length: 250 }, (_, i) => rangeKey(tickerFor(i)));
		await provider.fetchBatch(keys);

		expect(symbolsSeen.map((c) => c.length)).toEqual([100, 100, 50]);
	});
});
