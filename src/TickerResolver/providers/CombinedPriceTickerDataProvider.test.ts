import { describe, expect, it } from "vitest";
import {
	Granularity,
	PriceBar,
	RangeEntry,
	TickersEntry,
	TICKERS_QUERY,
	priceRangeKey,
	AllTickerMetricKey,
	isTickersQuery,
	isRangedKey,
} from "../models";
import {
	ProviderSource,
	TickerDataProvider,
	TickerListing,
	TickerType,
} from "../TickerDataProvider";
import {
	CombinedPriceTickerDataProvider,
	stitchSeries,
} from "./CombinedPriceTickerDataProvider";

// A stub provider driven by canned responses keyed by what it is asked for, so a
// test can stand up either side of the composite without a DB or a network. A key
// mapped to an Error makes that side throw (an unknown symbol, a point key).
function stubProvider(responses: {
	range?: PriceBar[] | Error;
	universe?: TickerListing[] | Error;
	point?: Record<string, unknown> | Error;
}): TickerDataProvider {
	return {
		async fetch(key: AllTickerMetricKey) {
			if (isTickersQuery(key)) {
				if (responses.universe instanceof Error) throw responses.universe;
				return [{ key: TICKERS_QUERY, value: responses.universe ?? [] }] as TickersEntry[];
			}
			if (isRangedKey(key)) {
				if (responses.range instanceof Error) throw responses.range;
				return [{ key, value: responses.range ?? [] }] as RangeEntry[];
			}
			if (responses.point instanceof Error) throw responses.point;
			return [{ key, value: responses.point ?? {} }] as any;
		},
	} as TickerDataProvider;
}

function bar(date: string, close: number): PriceBar {
	return { date, close };
}

const priceKey = priceRangeKey("AAPL", "price", undefined, undefined, Granularity.Daily);

describe("stitchSeries", () => {
	it("appends only recent bars strictly after history's last date", () => {
		const history = [bar("2020-01-01", 1), bar("2020-01-02", 2)];
		const recent = [bar("2020-01-02", 99), bar("2020-01-03", 3), bar("2020-01-04", 4)];
		// The overlapping 2020-01-02 keeps the HISTORY value (2), not recent's 99.
		expect(stitchSeries(history, recent)).toEqual([
			bar("2020-01-01", 1),
			bar("2020-01-02", 2),
			bar("2020-01-03", 3),
			bar("2020-01-04", 4),
		]);
	});

	it("returns recent alone when history is empty, sorted", () => {
		const recent = [bar("2020-01-03", 3), bar("2020-01-01", 1)];
		expect(stitchSeries([], recent)).toEqual([bar("2020-01-01", 1), bar("2020-01-03", 3)]);
	});

	it("returns history alone when recent is empty", () => {
		const history = [bar("2020-01-01", 1), bar("2020-01-02", 2)];
		expect(stitchSeries(history, [])).toEqual(history);
	});
});

describe("CombinedPriceTickerDataProvider", () => {
	it("stitches both sides into one series under the bare daily key", async () => {
		const history = stubProvider({ range: [bar("2020-01-01", 1), bar("2020-01-02", 2)] });
		const recent = stubProvider({ range: [bar("2020-01-02", 99), bar("2020-01-03", 3)] });
		const combined = new CombinedPriceTickerDataProvider(history, recent);

		const entries = await combined.fetch(priceKey);
		expect(entries).toHaveLength(1);
		expect(entries[0].key).toBe(priceKey);
		expect((entries[0].value as PriceBar[]).map((b) => b.date)).toEqual([
			"2020-01-01",
			"2020-01-02",
			"2020-01-03",
		]);
	});

	it("falls back to the other side when one throws (symbol in only one feed)", async () => {
		const history = stubProvider({ range: new Error("no symbol") });
		const recent = stubProvider({ range: [bar("2020-01-03", 3)] });
		const combined = new CombinedPriceTickerDataProvider(history, recent);

		const [{ value: bars }] = await combined.fetch(priceKey);
		expect(bars).toEqual([bar("2020-01-03", 3)]);
	});

	it("throws a combined error only when BOTH sides fail", async () => {
		const history = stubProvider({ range: new Error("no local symbol") });
		const recent = stubProvider({ range: new Error("network 404") });
		const combined = new CombinedPriceTickerDataProvider(history, recent);

		await expect(combined.fetch(priceKey)).rejects.toThrow(/no local symbol[\s\S]*network 404/);
	});

	it("delegates a point (fundamentals) key to the recent provider", async () => {
		const history = stubProvider({ range: new Error("no fundamentals") });
		const recent = stubProvider({ point: { revenue: 1000 } });
		const combined = new CombinedPriceTickerDataProvider(history, recent);

		const [{ value }] = await combined.fetch("AAPL.revenue" as any);
		expect(value).toEqual({ revenue: 1000 });
	});

	it("unions universes by symbol, merging source arrays", async () => {
		const history = stubProvider({
			universe: [
				{ symbol: "AAPL", source: [ProviderSource.Local], type: TickerType.Stock, exchange: "nasdaq" },
				{ symbol: "OLD", source: [ProviderSource.Local], type: TickerType.Stock },
			],
		});
		const recent = stubProvider({
			universe: [
				{ symbol: "AAPL", source: [ProviderSource.AlphaVantage], type: TickerType.Stock, name: "Apple" },
				{ symbol: "NEW", source: [ProviderSource.AlphaVantage], type: TickerType.Etf },
			],
		});
		const combined = new CombinedPriceTickerDataProvider(history, recent);

		const [{ value }] = await combined.fetch(TICKERS_QUERY);
		const bySymbol = Object.fromEntries((value as TickerListing[]).map((l) => [l.symbol, l]));
		expect(Object.keys(bySymbol).sort()).toEqual(["AAPL", "NEW", "OLD"]);
		// AAPL is in both: sources union, history's exchange kept, recent's name filled in.
		expect(bySymbol.AAPL.source.sort()).toEqual([ProviderSource.AlphaVantage, ProviderSource.Local].sort());
		expect(bySymbol.AAPL.exchange).toBe("nasdaq");
		expect(bySymbol.AAPL.name).toBe("Apple");
	});

	it("keeps one side's universe when the other throws", async () => {
		const history = stubProvider({ universe: [{ symbol: "OLD", source: [ProviderSource.Local], type: TickerType.Stock }] });
		const recent = stubProvider({ universe: new Error("listing endpoint down") });
		const combined = new CombinedPriceTickerDataProvider(history, recent);

		const [{ value }] = await combined.fetch(TICKERS_QUERY);
		expect((value as TickerListing[]).map((l) => l.symbol)).toEqual(["OLD"]);
	});
});
