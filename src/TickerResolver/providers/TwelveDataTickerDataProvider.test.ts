import { describe, it, expect } from "vitest";
import { TwelveDataTickerDataProvider } from "./TwelveDataTickerDataProvider";
import {
	priceRangeKey,
	fundamentalsKey,
	Granularity,
	PriceBar,
	PointTickerMetricKey,
	TICKERS_QUERY,
	TickersQuery,
} from "../models";
import { Holding, SectorWeight } from "../metrics";
import { TickerType } from "../TickerDataProvider";

// A fetch stub that routes by endpoint path, returning a canned JSON body (or a
// 200 error envelope) for each path the test exercises.
function routeFetch(
	routes: Record<string, unknown>,
	opts: { status?: number } = {},
): typeof fetch {
	return (async (input: RequestInfo | URL) => {
		const url = new URL(String(input));
		const body = routes[url.pathname];
		if (body === undefined) {
			return new Response("no route", { status: 404 });
		}
		return new Response(JSON.stringify(body), { status: opts.status ?? 200 });
	}) as typeof fetch;
}

const provider = (fetchImpl: typeof fetch) =>
	new TwelveDataTickerDataProvider({ apiKey: "k", fetchImpl });

describe("TwelveDataTickerDataProvider prices", () => {
	it("normalizes /time_series string values into canonical PriceBars", async () => {
		const f = routeFetch({
			"/time_series": {
				meta: { symbol: "VOO", interval: "1day" },
				values: [
					{
						datetime: "2023-09-29",
						open: "10.0",
						high: "11.0",
						low: "9.5",
						close: "10.5",
						volume: "1000",
					},
					// A bar with no usable close is dropped.
					{ datetime: "2023-09-28", open: "9.0" },
				],
				status: "ok",
			},
		});
		const key = priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily);
		const entries = await provider(f).fetch(key);

		expect(entries).toHaveLength(1);
		expect(entries[0].key).toBe(key);
		const bars = entries[0].value as PriceBar[];
		expect(bars).toEqual([
			{ date: "2023-09-29", open: 10, high: 11, low: 9.5, close: 10.5, volume: 1000 },
		]);
	});

	it("rejects a non-daily granularity", async () => {
		const key = priceRangeKey("VOO", "price", undefined, undefined, Granularity.Weekly);
		await expect(provider(routeFetch({})).fetch(key)).rejects.toThrow(/daily/);
	});
});

describe("TwelveDataTickerDataProvider fundamentals", () => {
	it("fans a nested statement into one entry per (metric, period), both annual and quarterly", async () => {
		const quarterRow = {
			fiscal_date: "2023-09-30",
			quarter: 3,
			year: 2023,
			sales: 1000,
			gross_profit: 400,
			operating_expense: { research_and_development: 120 },
			non_operating_interest: { income: 15, expense: 5 },
			net_income: 200,
			eps_basic: 1.25,
		};
		const annualRow = { fiscal_date: "2023-12-31", year: 2023, sales: 4000, net_income: 800 };
		// Serve annual vs quarterly reports by the `period` query param, so both
		// requests fetchPoint fires are distinct.
		const byPeriod = (async (input: RequestInfo | URL) => {
			const url = new URL(String(input));
			const period = url.searchParams.get("period");
			const rows = period === "annual" ? [annualRow] : [quarterRow];
			return new Response(
				JSON.stringify({ income_statement: rows }),
				{ status: 200 },
			);
		}) as typeof fetch;

		const entries = await provider(byPeriod).fetch(
			fundamentalsKey("VOO", "net_income", "2023Q3"),
		);
		const byKey = new Map(entries.map((e) => [e.key, e.value]));

		// Quarterly cells.
		expect(byKey.get(fundamentalsKey("VOO", "revenue", "2023Q3"))).toBe(1000);
		expect(byKey.get(fundamentalsKey("VOO", "gross_profit", "2023Q3"))).toBe(400);
		expect(
			byKey.get(fundamentalsKey("VOO", "research_and_development_expenses", "2023Q3")),
		).toBe(120);
		expect(byKey.get(fundamentalsKey("VOO", "interest_income", "2023Q3"))).toBe(15);
		expect(byKey.get(fundamentalsKey("VOO", "net_income", "2023Q3"))).toBe(200);
		expect(byKey.get(fundamentalsKey("VOO", "eps", "2023Q3"))).toBe(1.25);
		// Annual cells filed under the bare year.
		expect(byKey.get(fundamentalsKey("VOO", "revenue", "2023"))).toBe(4000);
		expect(byKey.get(fundamentalsKey("VOO", "net_income", "2023"))).toBe(800);
	});

	it("routes a balance-sheet metric to the balance_sheet endpoint", async () => {
		let seenPaths: string[] = [];
		const f = (async (input: RequestInfo | URL) => {
			const url = new URL(String(input));
			seenPaths.push(url.pathname);
			return new Response(
				JSON.stringify({
					balance_sheet: [
						{
							fiscal_date: "2023-09-30",
							quarter: 3,
							year: 2023,
							assets: { total_assets: 5000 },
						},
					],
				}),
				{ status: 200 },
			);
		}) as typeof fetch;

		const entries = await provider(f).fetch(
			fundamentalsKey("VOO", "total_assets", "2023Q3"),
		);
		expect(seenPaths).toContain("/balance_sheet");
		const byKey = new Map(entries.map((e) => [e.key, e.value]));
		expect(byKey.get(fundamentalsKey("VOO", "total_assets", "2023Q3"))).toBe(5000);
	});
});

describe("TwelveDataTickerDataProvider ETF composition", () => {
	it("fans holdings and sectors out under LATEST", async () => {
		const f = routeFetch({
			"/etfs/world/composition": {
				etf: {
					composition: {
						major_market_sectors: [
							{ sector: "Information Technology", weight: 0.3 },
						],
						top_holdings: [
							{ symbol: "AAPL", name: "Apple Inc", weight: 0.07 },
							// A row without a usable weight is dropped.
							{ symbol: "CASH" },
						],
					},
				},
				status: "ok",
			},
		});

		const entries = await provider(f).fetch(
			fundamentalsKey("VOO", "holdings", "LATEST"),
		);
		const byKey = new Map(entries.map((e) => [e.key, e.value]));

		const holdings = byKey.get(fundamentalsKey("VOO", "holdings", "LATEST")) as Holding[];
		expect(holdings).toEqual([{ symbol: "AAPL", name: "Apple Inc", weight: 0.07 }]);
		const sectors = byKey.get(fundamentalsKey("VOO", "sectors", "LATEST")) as SectorWeight[];
		expect(sectors).toEqual([{ sector: "information_technology", weight: 0.3 }]);
	});

	it("throws when the composition is empty (not an ETF / bad symbol)", async () => {
		const f = routeFetch({ "/etfs/world/composition": { etf: { composition: {} }, status: "ok" } });
		await expect(
			provider(f).fetch(fundamentalsKey("AAPL", "holdings", "LATEST")),
		).rejects.toThrow(/not an ETF/);
	});
});

describe("TwelveDataTickerDataProvider universe", () => {
	it("merges stock and ETF catalogs into one listing set", async () => {
		const f = (async (input: RequestInfo | URL) => {
			const url = new URL(String(input));
			if (url.pathname === "/stocks") {
				return new Response(
					JSON.stringify({
						count: 2,
						data: [
							{ symbol: "AAPL", name: "Apple Inc", exchange: "NASDAQ", type: "Common Stock" },
							{ symbol: "BRK.B", name: "Berkshire", exchange: "NYSE", type: "Common Stock" },
						],
						status: "ok",
					}),
					{ status: 200 },
				);
			}
			if (url.pathname === "/etfs/list") {
				return new Response(
					JSON.stringify({
						result: { count: 1, list: [{ symbol: "VOO", name: "Vanguard S&P 500" }] },
						status: "ok",
					}),
					{ status: 200 },
				);
			}
			return new Response("no route", { status: 404 });
		}) as typeof fetch;

		const entries = await provider(f).fetch(TICKERS_QUERY as TickersQuery);
		expect(entries).toHaveLength(1);
		expect(entries[0].key).toBe(TICKERS_QUERY);
		const listings = entries[0].value;
		const bySymbol = new Map(listings.map((l) => [l.symbol, l]));

		// Share-class dot is normalized to an underscore.
		expect(bySymbol.get("BRK_B")?.type).toBe(TickerType.Stock);
		expect(bySymbol.get("AAPL")?.type).toBe(TickerType.Stock);
		expect(bySymbol.get("VOO")?.type).toBe(TickerType.Etf);
	});
});

describe("TwelveDataTickerDataProvider price points", () => {
	it("fans the daily series into forward-filled per-day point facts (close)", async () => {
		const f = routeFetch({
			"/time_series": {
				meta: { symbol: "VOO", interval: "1day" },
				values: [
					{ datetime: "2023-09-29", open: "10.0", high: "11.0", low: "9.5", close: "10.5", volume: "1000" },
					{ datetime: "2023-09-28", close: "10.2" },
					// A bar with no usable close is dropped (no point entry).
					{ datetime: "2023-09-27", open: "9.0" },
				],
				status: "ok",
			},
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

describe("TwelveDataTickerDataProvider errors", () => {
	it("surfaces a 200 error envelope's message", async () => {
		const f = routeFetch({
			"/time_series": { code: 404, message: "symbol not found", status: "error" },
		});
		const key = priceRangeKey("NOPE", "price", undefined, undefined, Granularity.Daily);
		await expect(provider(f).fetch(key)).rejects.toThrow(/symbol not found/);
	});

	it("surfaces a non-OK HTTP status", async () => {
		const f = routeFetch({ "/time_series": { values: [] } }, { status: 429 });
		const key = priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily);
		await expect(provider(f).fetch(key)).rejects.toThrow(/429/);
	});
});
