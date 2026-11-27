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
	// Canned fetchBatch result: one range entry per requested key, each carrying
	// these bars. Lets a test see which provider the composite routed a batch to.
	batch?: PriceBar[] | Error;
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
		async fetchBatch(keys: AllTickerMetricKey[]) {
			if (responses.batch instanceof Error) throw responses.batch;
			return keys.map((key) => ({ key, value: responses.batch ?? [] })) as RangeEntry[];
		},
	} as TickerDataProvider;
}

// A batch source that fails if ever reached: the stitch tests never batch, so
// this guarantees nothing silently routes a batch through them.
const noBatch = stubProvider({ batch: new Error("batch not expected in this test") });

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
		const combined = new CombinedPriceTickerDataProvider(history, recent, noBatch);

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
		const combined = new CombinedPriceTickerDataProvider(history, recent, noBatch);

		const [{ value: bars }] = await combined.fetch(priceKey);
		expect(bars).toEqual([bar("2020-01-03", 3)]);
	});

	it("throws a combined error only when BOTH sides fail", async () => {
		const history = stubProvider({ range: new Error("no local symbol") });
		const recent = stubProvider({ range: new Error("network 404") });
		const combined = new CombinedPriceTickerDataProvider(history, recent, noBatch);

		await expect(combined.fetch(priceKey)).rejects.toThrow(/no local symbol[\s\S]*network 404/);
	});

	it("delegates a point (fundamentals) key to the recent provider", async () => {
		const history = stubProvider({ range: new Error("no fundamentals") });
		const recent = stubProvider({ point: { revenue: 1000 } });
		const combined = new CombinedPriceTickerDataProvider(history, recent, noBatch);

		const [{ value }] = await combined.fetch("AAPL.revenue" as any);
		expect(value).toEqual({ revenue: 1000 });
	});

	it("stitches a price POINT key from both sides into one fact per day", async () => {
		// Each side serves only a range; the composite converts the stitched series
		// to point facts, so a price point never reaches a side's fundamentals path.
		const history = stubProvider({
			range: [bar("2020-01-01", 1), bar("2020-01-02", 2)],
			point: new Error("local has no point path"),
		});
		const recent = stubProvider({
			range: [bar("2020-01-02", 99), bar("2020-01-03", 3)],
			point: new Error("network point path is fundamentals-only"),
		});
		const combined = new CombinedPriceTickerDataProvider(history, recent, noBatch);

		const entries = await combined.fetch("AAPL.price.2020-01-03" as any);
		const byKey = new Map<string, unknown>(entries.map((e) => [e.key as string, e.value]));
		expect(byKey.get("AAPL.price.2020-01-01")).toBe(1);
		// overlap keeps history's value (2), not recent's 99
		expect(byKey.get("AAPL.price.2020-01-02")).toBe(2);
		expect(byKey.get("AAPL.price.2020-01-03")).toBe(3);
		// forward-filled past the last bar: a later day carries the last close (3)
		expect(byKey.get("AAPL.price.2020-01-06")).toBe(3);
		// nothing before the first bar
		expect(byKey.has("AAPL.price.2019-12-31")).toBe(false);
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
		const combined = new CombinedPriceTickerDataProvider(history, recent, noBatch);

		const [{ value }] = await combined.fetch(TICKERS_QUERY);
		const bySymbol = Object.fromEntries((value as TickerListing[]).map((l) => [l.symbol, l]));
		expect(Object.keys(bySymbol).sort()).toEqual(["AAPL", "NEW", "OLD"]);
		// AAPL is in both: sources union, history's exchange kept, recent's name filled in.
		expect(bySymbol.AAPL.source.sort()).toEqual([ProviderSource.AlphaVantage, ProviderSource.Local].sort());
		expect(bySymbol.AAPL.exchange).toBe("nasdaq");
		expect(bySymbol.AAPL.name).toBe("Apple");
	});

	it("routes fetchBatch to the batch source, not the stitched feeds", async () => {
		// Both stitch feeds would throw if batched; only the dedicated batch source
		// answers, proving the composite delegates batch reads to it alone.
		const history = stubProvider({ batch: new Error("local has no batch") });
		const recent = stubProvider({ batch: new Error("network batch would burn quota") });
		const batch = stubProvider({ batch: [bar("2020-01-01", 1), bar("2020-01-02", 2)] });
		const combined = new CombinedPriceTickerDataProvider(history, recent, batch);

		const msftKey = priceRangeKey("MSFT", "price", undefined, undefined, Granularity.Daily);
		const entries = await combined.fetchBatch([priceKey, msftKey]);
		expect(entries.map((e) => e.key)).toEqual([priceKey, msftKey]);
		expect((entries[0].value as PriceBar[]).map((b) => b.date)).toEqual([
			"2020-01-01",
			"2020-01-02",
		]);
	});

	it("keeps one side's universe when the other throws", async () => {
		const history = stubProvider({ universe: [{ symbol: "OLD", source: [ProviderSource.Local], type: TickerType.Stock }] });
		const recent = stubProvider({ universe: new Error("listing endpoint down") });
		const combined = new CombinedPriceTickerDataProvider(history, recent, noBatch);

		const [{ value }] = await combined.fetch(TICKERS_QUERY);
		expect((value as TickerListing[]).map((l) => l.symbol)).toEqual(["OLD"]);
	});
});
