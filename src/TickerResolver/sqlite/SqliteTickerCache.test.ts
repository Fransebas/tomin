import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CacheResponseStatus } from "../TickerCache";
import { fundamentalsKey, Granularity, priceRangeKey, PriceBar, TICKERS_QUERY } from "../models";
import { ProviderSource, TickerType, type TickerListing } from "../TickerDataProvider";
import { openNodePointCache } from "./engines/nodeSqliteCache";
import type { CacheHandle } from "./engines/CacheHandle";

describe("SqliteTickerCache (point metrics)", () => {
	let opened: CacheHandle | undefined;

	afterEach(() => {
		opened?.close();
		opened = undefined;
	});

	it("misses on an unknown key", async () => {
		opened = await openNodePointCache();
		const res = await opened.cache.get(
			fundamentalsKey("VOO", "revenue", "2026Q3"),
		);
		expect(res.status).toBe(CacheResponseStatus.MISS);
	});

	it("returns a stored value on hit, round-tripping the JSON value", async () => {
		opened = await openNodePointCache();
		const key = fundamentalsKey("VOO", "revenue", "2026Q3");
		await opened.cache.put([{
			key,
			value: { amount: 1234, currency: "USD" },
		}]);

		const res = await opened.cache.get(key);
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.entries).toHaveLength(1);
		expect(res.entries[0].key).toBe(key);
		expect(res.entries[0].value).toEqual({ amount: 1234, currency: "USD" });
	});

	it("upserts: a second put for the same key overwrites", async () => {
		opened = await openNodePointCache();
		const key = fundamentalsKey("AAPL", "net_income", "2026Q1");
		await opened.cache.put([{ key, value: 100 }]);
		await opened.cache.put([{ key, value: 200 }]);

		const res = await opened.cache.get(key);
		expect(res.entries[0].value).toBe(200);
	});

	it("errors on an abbreviated key (no period) rather than guessing", async () => {
		opened = await openNodePointCache();
		const res = await opened.cache.get(fundamentalsKey("VOO", "revenue"));
		expect(res.status).toBe(CacheResponseStatus.ERROR);
		expect(res.error).toMatch(/period/i);
	});

	it("returns one entry per metric for an `all` wildcard hit", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([
			{ key: fundamentalsKey("AAPL", "revenue", "2026Q1"), value: 100 },
			{ key: fundamentalsKey("AAPL", "net_income", "2026Q1"), value: 40 },
		]);

		const res = await opened.cache.get(
			fundamentalsKey("AAPL", "all", "2026Q1"),
		);
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.entries).toHaveLength(2);
		const byKey = Object.fromEntries(
			res.entries.map((e) => [e.key, e.value]),
		);
		expect(byKey["AAPL.revenue.2026Q1"]).toBe(100);
		expect(byKey["AAPL.net_income.2026Q1"]).toBe(40);
	});

	it("misses (empty entries) on an `all` wildcard with nothing stored", async () => {
		opened = await openNodePointCache();
		const res = await opened.cache.get(
			fundamentalsKey("AAPL", "all", "2026Q1"),
		);
		expect(res.status).toBe(CacheResponseStatus.MISS);
		expect(res.entries).toEqual([]);
	});

	it("misses on a ranged get with nothing stored", async () => {
		opened = await openNodePointCache();
		const res = await opened.cache.get(
			priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily),
		);
		expect(res.status).toBe(CacheResponseStatus.MISS);
		expect(res.entries).toEqual([]);
	});

	it("errors on an abbreviated range key (no granularity) rather than defaulting", async () => {
		opened = await openNodePointCache();
		const res = await opened.cache.get(priceRangeKey("VOO", "price"));
		expect(res.status).toBe(CacheResponseStatus.ERROR);
		expect(res.error).toMatch(/granularity/i);
	});

	it("errors on an unknown granularity rather than a raw SQL failure", async () => {
		opened = await openNodePointCache();
		// parseRangeKey only casts the granularity segment, so a bogus one reaches
		// the cache; it should be rejected cleanly, not build `range_bar_hourly`.
		const res = await opened.cache.get(
			priceRangeKey("VOO", "price", undefined, undefined, "hourly" as never),
		);
		expect(res.status).toBe(CacheResponseStatus.ERROR);
		expect(res.error).toMatch(/granularity/i);
	});

	it("fans out a written series and reads the whole thing back windowless", async () => {
		opened = await openNodePointCache();
		const bars: PriceBar[] = [
			{ date: "2022-07-11", open: 380, high: 385, low: 379, close: 384, adjClose: 383, volume: 1000 },
			{ date: "2022-07-08", close: 375 }, // only the guaranteed fields
			{ date: "2022-07-12", close: 381 },
		];
		// Providers hand the whole history back under the bare windowless key.
		const put = await opened.cache.put([
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily), value: bars },
		]);
		expect(put.error).toBeUndefined();

		const res = await opened.cache.get(
			priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily),
		);
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.entries).toHaveLength(1);
		const got = res.entries[0].value as PriceBar[];
		// Returned newest-last (ORDER BY date), not in insertion order.
		expect(got.map((b) => b.date)).toEqual(["2022-07-08", "2022-07-11", "2022-07-12"]);
		// A full bar round-trips byte-identical...
		expect(got[1]).toEqual(bars[0]);
		// ...and a sparse one keeps its absent fields omitted, not null.
		expect(got[0]).toEqual({ date: "2022-07-08", close: 375 });
	});

	it("serves a sub-window from a stored series", async () => {
		opened = await openNodePointCache();
		const bars: PriceBar[] = [
			{ date: "2022-07-08", close: 1 },
			{ date: "2022-07-09", close: 2 },
			{ date: "2022-07-11", close: 3 },
			{ date: "2022-07-12", close: 4 },
			{ date: "2022-07-13", close: 5 },
		];
		await opened.cache.put([
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily), value: bars },
		]);

		const res = await opened.cache.get(
			priceRangeKey("VOO", "price", "2022-07-09", "2022-07-12", Granularity.Daily),
		);
		expect(res.status).toBe(CacheResponseStatus.HIT);
		// Inclusive bounds; the requested key is echoed back.
		expect(res.entries[0].key).toBe(
			priceRangeKey("VOO", "price", "2022-07-09", "2022-07-12", Granularity.Daily),
		);
		const got = res.entries[0].value as PriceBar[];
		expect(got.map((b) => b.close)).toEqual([2, 3, 4]);
	});

	it("misses a window entirely in empty weeks past the stored data", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{
			key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily),
			value: [{ date: "2022-07-08", close: 1 }] as PriceBar[],
		}]);

		// The window sits months after the one stored bar, in weeks that hold no
		// data at all → MISS (a real hole to fetch), not the forgiven leading edge.
		const res = await opened.cache.get(
			priceRangeKey("VOO", "price", "2023-01-01", "2023-01-31", Granularity.Daily),
		);
		expect(res.status).toBe(CacheResponseStatus.MISS);
		expect(res.entries).toEqual([]);
	});

	it("upserts a bar on a re-put of the same date", async () => {
		opened = await openNodePointCache();
		const key = priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily);
		await opened.cache.put([{ key, value: [{ date: "2022-07-08", close: 1 }] as PriceBar[] }]);
		await opened.cache.put([{ key, value: [{ date: "2022-07-08", close: 99 }] as PriceBar[] }]);

		const res = await opened.cache.get(
			priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily),
		);
		const got = res.entries[0].value as PriceBar[];
		expect(got).toEqual([{ date: "2022-07-08", close: 99 }]);
	});

	it("keeps granularities in separate tables", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily), value: [{ date: "2022-07-08", close: 1 }] as PriceBar[] },
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Weekly), value: [{ date: "2022-07-08", close: 7 }] as PriceBar[] },
		]);

		const daily = await opened.cache.get(priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily));
		const weekly = await opened.cache.get(priceRangeKey("VOO", "price", undefined, undefined, Granularity.Weekly));
		expect((daily.entries[0].value as PriceBar[])[0].close).toBe(1);
		expect((weekly.entries[0].value as PriceBar[])[0].close).toBe(7);
	});

	it("deletes a series and reports the row count", async () => {
		opened = await openNodePointCache();
		const key = priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily);
		await opened.cache.put([{
			key,
			value: [
				{ date: "2022-07-08", close: 1 },
				{ date: "2022-07-09", close: 2 },
			] as PriceBar[],
		}]);

		const del = await opened.cache.delete(
			priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily),
		);
		expect(del.deleted).toBe(2);
		const res = await opened.cache.get(
			priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily),
		);
		expect(res.status).toBe(CacheResponseStatus.MISS);
	});

	it("honors an abbreviated delete, fanning across every granularity it covers", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily), value: [{ date: "2022-07-08", close: 1 }, { date: "2022-07-09", close: 2 }] as PriceBar[] },
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Weekly), value: [{ date: "2022-07-08", close: 7 }] as PriceBar[] },
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Monthly), value: [{ date: "2022-07-01", close: 30 }] as PriceBar[] },
		]);

		// No granularity segment: deletes everything the key covers, all 3 tables.
		const del = await opened.cache.delete(priceRangeKey("VOO", "price"));
		expect(del.deleted).toBe(4);

		for (const g of [
			Granularity.Daily,
			Granularity.Weekly,
			Granularity.Monthly,
		] as const) {
			const res = await opened.cache.get(
				priceRangeKey("VOO", "price", undefined, undefined, g),
			);
			expect(res.status).toBe(CacheResponseStatus.MISS);
		}
	});

	it("scopes an abbreviated delete to the ticker/metric window, leaving neighbours", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([
			{ key: priceRangeKey("VOO", "price", undefined, undefined, Granularity.Daily), value: [{ date: "2022-07-08", close: 1 }] as PriceBar[] },
			{ key: priceRangeKey("SPY", "price", undefined, undefined, Granularity.Daily), value: [{ date: "2022-07-08", close: 2 }] as PriceBar[] },
		]);

		await opened.cache.delete(priceRangeKey("VOO", "price"));

		// SPY is untouched by a VOO delete.
		const spy = await opened.cache.get(
			priceRangeKey("SPY", "price", undefined, undefined, Granularity.Daily),
		);
		expect(spy.status).toBe(CacheResponseStatus.HIT);
	});

	it("misses on the tickers query with nothing stored", async () => {
		opened = await openNodePointCache();
		const res = await opened.cache.get(TICKERS_QUERY);
		expect(res.status).toBe(CacheResponseStatus.MISS);
		expect(res.entries).toEqual([]);
	});

	it("round-trips the tickers universe as a single bulk entry", async () => {
		opened = await openNodePointCache();
		const listings: TickerListing[] = [
			{ symbol: "AAPL", source: [ProviderSource.Fmp], name: "Apple Inc.", exchange: "NASDAQ", type: TickerType.Stock },
			{ symbol: "BND", source: [ProviderSource.Fmp], type: TickerType.Etf }, // best-effort fields omitted
		];
		await opened.cache.put([{ key: TICKERS_QUERY, value: listings }]);

		const res = await opened.cache.get(TICKERS_QUERY);
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.entries).toHaveLength(1);
		expect(res.entries[0].key).toBe(TICKERS_QUERY);
		const got = res.entries[0].value as TickerListing[];
		expect(got).toHaveLength(2);
		const aapl = got.find((l) => l.symbol === "AAPL");
		expect(aapl).toEqual(listings[0]);
		// Omitted best-effort fields stay omitted, not null.
		const bnd = got.find((l) => l.symbol === "BND");
		expect(bnd).toEqual({ symbol: "BND", source: [ProviderSource.Fmp], type: TickerType.Etf });
	});

	it("filters the universe to one instrument class with `tickers.<class>`", async () => {
		opened = await openNodePointCache();
		const listings: TickerListing[] = [
			{ symbol: "AAPL", source: [ProviderSource.Fmp], type: TickerType.Stock },
			{ symbol: "BND", source: [ProviderSource.Fmp], type: TickerType.Etf },
			{ symbol: "AGG", source: [ProviderSource.Fmp], type: TickerType.Etf },
		];
		await opened.cache.put([{ key: TICKERS_QUERY, value: listings }]);

		const res = await opened.cache.get("tickers.etf");
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.entries).toHaveLength(1);
		// The filtered query echoes its own key, not the bare `tickers`.
		expect(res.entries[0].key).toBe("tickers.etf");
		const got = res.entries[0].value as TickerListing[];
		expect(got.map((l) => l.symbol).sort()).toEqual(["AGG", "BND"]);
	});

	it("misses when no symbol of the requested class is cached", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{
			key: TICKERS_QUERY,
			value: [{ symbol: "AAPL", source: [ProviderSource.Fmp], type: TickerType.Stock }] as TickerListing[],
		}]);

		const res = await opened.cache.get("tickers.etf");
		expect(res.status).toBe(CacheResponseStatus.MISS);
		expect(res.entries).toEqual([]);
	});

	it("skips an un-normalized symbol but stores the rest of the batch", async () => {
		opened = await openNodePointCache();
		const res = await opened.cache.put([{
			key: TICKERS_QUERY,
			value: [
				{ symbol: "AAPL", source: [ProviderSource.Fmp], type: TickerType.Stock },
				{ symbol: "BRK.B", source: [ProviderSource.Fmp], type: TickerType.Stock }, // should have been normalized to BRK_B
			] as TickerListing[],
		}]);
		expect(res.error).toBeUndefined();

		// The malformed symbol is dropped; its valid neighbour still lands.
		const read = await opened.cache.get(TICKERS_QUERY);
		expect(read.status).toBe(CacheResponseStatus.HIT);
		const got = read.entries[0].value as TickerListing[];
		expect(got.map((l) => l.symbol)).toEqual(["AAPL"]);
	});

	it("unions `source` across providers on a re-put of the same symbol", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{
			key: TICKERS_QUERY,
			value: [{ symbol: "AAPL", source: [ProviderSource.Fmp], type: TickerType.Stock }] as TickerListing[],
		}]);
		await opened.cache.put([{
			key: TICKERS_QUERY,
			value: [{ symbol: "AAPL", source: [ProviderSource.AlphaVantage], name: "Apple Inc.", type: TickerType.Stock }] as TickerListing[],
		}]);

		const res = await opened.cache.get(TICKERS_QUERY);
		const got = res.entries[0].value as TickerListing[];
		expect(got).toHaveLength(1);
		expect(got[0].source.sort()).toEqual(["alphavantage", "fmp"]);
		// COALESCE fills the newly-supplied name without a second source row.
		expect(got[0].name).toBe("Apple Inc.");
	});

	it("persists across a flush + reopen", async () => {
		const dir = mkdtempSync(join(tmpdir(), "ticker-cache-"));
		const path = join(dir, "cache.sqlite");
		const key = fundamentalsKey("BND", "revenue", "2025Q4");
		try {
			const first = await openNodePointCache(path);
			await first.cache.put([{ key, value: 42 }]);
			first.flush();
			first.close();

			const second = await openNodePointCache(path);
			const res = await second.cache.get(key);
			second.close();
			expect(res.status).toBe(CacheResponseStatus.HIT);
			expect(res.entries[0].value).toBe(42);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("SqliteTickerCache (range coverage)", () => {
	let opened: CacheHandle | undefined;

	afterEach(() => {
		opened?.close();
		opened = undefined;
	});

	const daily = (from?: string, to?: string) =>
		priceRangeKey("VOO", "price", from, to, Granularity.Daily);

	// A July-2022 series whose min/max span the whole month, with holes in the
	// middle (a weekend, a holiday) — so the month is a COMPLETE coverage bucket
	// even though some days have no bar.
	const julyWithGaps: PriceBar[] = [
		{ date: "2022-07-01", close: 1 },
		{ date: "2022-07-05", close: 2 }, // 2nd..4th absent (weekend + holiday)
		{ date: "2022-07-20", close: 3 },
		{ date: "2022-07-31", close: 4 },
	];

	it("hits a sub-window inside a completed month even across a no-bar day", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{ key: daily(), value: julyWithGaps }]);

		// 2022-07-02..04 have no bar, yet the month is covered → HIT, no gaps.
		const res = await opened.cache.get(daily("2022-07-02", "2022-07-10"));
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.missing).toEqual([]);
	});

	// A series ending mid-week: bars Mon..Wed 2026-05-04..06 (ISO week Mon 05-04 –
	// Sun 05-10). No clock needed — the week boundary does the work.
	const throughWed: PriceBar[] = [
		{ date: "2026-05-04", close: 1 },
		{ date: "2026-05-06", close: 3 },
	];

	it("is a HIT when the query only asks through the last fetched day", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{ key: daily(), value: throughWed }]);

		// Asking exactly up to the data's end is a clean hit — Thu/Fri aren't asked
		// for, so nothing is missing (the Tuesday-fetch fix).
		const res = await opened.cache.get(daily("2026-05-04", "2026-05-06"));
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.missing).toEqual([]);
	});

	it("is PARTIAL when the query reaches later days of the data's own week", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{ key: daily(), value: throughWed }]);

		// Thu/Fri are in the same ISO week as the data → PARTIAL, not MISS; the
		// cache reports nothing to fetch and hands back the bars it has.
		const res = await opened.cache.get(daily("2026-05-04", "2026-05-08"));
		expect(res.status).toBe(CacheResponseStatus.PARTIAL);
		expect(res.missing).toEqual([]);
		expect((res.entries[0]?.value as PriceBar[])?.map((b) => b.close)).toEqual([1, 3]);
	});

	it("is a MISS once the query crosses into a wholly empty week", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{ key: daily(), value: throughWed }]);

		// Mon/Tue 05-11..12 are a fresh week with no data → MISS, and that empty
		// week is the only thing reported missing (the partial tail is not).
		const res = await opened.cache.get(daily("2026-05-04", "2026-05-12"));
		expect(res.status).toBe(CacheResponseStatus.MISS);
		expect(res.missing).toEqual([daily("2026-05-11", "2026-05-12")]);
	});

	it("forgives the leading edge before the earliest data (young ticker)", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{ key: daily(), value: [
			{ date: "2020-03-16", close: 1 }, { date: "2020-03-31", close: 2 },
		] as PriceBar[] }]);

		// A window reaching years before the first bar is not a miss — there is no
		// older history to fetch.
		const res = await opened.cache.get(daily("2016-01-01", "2020-03-31"));
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.missing).toEqual([]);
	});

	it("reports an interior empty week between two disjoint fetches as a MISS", async () => {
		// January and March fetched separately leave February un-fetched. An
		// interior empty week is a real hole, unlike the forgiven leading edge.
		opened = await openNodePointCache();
		await opened.cache.put([{ key: daily(), value: [
			{ date: "2022-01-01", close: 1 }, { date: "2022-01-31", close: 2 },
		] as PriceBar[] }]);
		await opened.cache.put([{ key: daily(), value: [
			{ date: "2022-03-01", close: 3 }, { date: "2022-03-31", close: 4 },
		] as PriceBar[] }]);

		const res = await opened.cache.get(daily("2022-02-09", "2022-02-15"));
		expect(res.status).toBe(CacheResponseStatus.MISS);
		expect(res.missing).toEqual([daily("2022-02-09", "2022-02-15")]);
	});

	it("drops coverage on delete, so a later windowed read re-misses", async () => {
		opened = await openNodePointCache();
		await opened.cache.put([{ key: daily(), value: julyWithGaps }]);
		// Covered before the delete.
		expect((await opened.cache.get(daily("2022-07-05", "2022-07-10"))).status)
			.toBe(CacheResponseStatus.HIT);

		await opened.cache.delete(daily());

		const res = await opened.cache.get(daily("2022-07-05", "2022-07-10"));
		expect(res.status).toBe(CacheResponseStatus.MISS);
	});
});
