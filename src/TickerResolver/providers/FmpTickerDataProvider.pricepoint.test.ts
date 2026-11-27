import { describe, it, expect } from "vitest";
import { FmpTickerDataProvider } from "./FmpTickerDataProvider";
import { fundamentalsKey, PointTickerMetricKey } from "../models";

// A fetch stub that routes by URL pathname, returning a canned JSON body for the
// one endpoint this test exercises. The FMP base URL is `.../stable`, so the
// price endpoint lands at `/stable/historical-price-eod/full`.
function routeFetch(routes: Record<string, unknown>): typeof fetch {
	return (async (input: RequestInfo | URL) => {
		const url = new URL(String(input));
		const body = routes[url.pathname];
		if (body === undefined) return new Response("no route", { status: 404 });
		return new Response(JSON.stringify(body), { status: 200 });
	}) as typeof fetch;
}

const provider = (fetchImpl: typeof fetch) =>
	new FmpTickerDataProvider({ apiKey: "k", fetchImpl });

describe("FmpTickerDataProvider price points", () => {
	it("fans the daily series into forward-filled per-day point facts (close)", async () => {
		const f = routeFetch({
			"/stable/historical-price-eod/full": [
				{ date: "2023-09-29", open: 10, high: 11, low: 9.5, close: 10.5, volume: 1000 },
				{ date: "2023-09-28", close: 10.2 },
				// A bar with no usable close is dropped (no point entry).
				{ date: "2023-09-27", open: 9 },
			],
		});
		// A bare-day point key routes through fetchPoint -> fetchPricePoints.
		const key = fundamentalsKey("VOO", "price", "2023-09-29");
		const entries = await provider(f).fetch(key as PointTickerMetricKey);
		const byKey = new Map(entries.map((e) => [e.key, e.value]));

		expect(byKey.get(fundamentalsKey("VOO", "price", "2023-09-28"))).toBe(10.2);
		expect(byKey.get(fundamentalsKey("VOO", "price", "2023-09-29"))).toBe(10.5);
		// forward-filled: the weekend after the last bar carries the last close
		expect(byKey.get(fundamentalsKey("VOO", "price", "2023-09-30"))).toBe(10.5);
		// nothing before the first kept bar (the dropped 2023-09-27 is not emitted)
		expect(byKey.has(fundamentalsKey("VOO", "price", "2023-09-27"))).toBe(false);
	});
});
