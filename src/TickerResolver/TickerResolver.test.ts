import { afterEach, describe, expect, it } from "vitest";
import { TickerResolverImp, RangeQueryResponse } from "./TickerResolver.js";
import {
	Granularity,
	parseRangeKey,
	priceRangeKey,
	PriceBar,
	AllTickerMetricKey,
} from "./models.js";
import type { TickerDataProvider } from "./TickerDataProvider.js";
import { openNodePointCache } from "./sqlite/engines/nodeSqliteCache.js";
import type { CacheHandle } from "./sqlite/engines/CacheHandle.js";

// A stand-in provider that behaves like the real price providers: it IGNORES the
// requested window and hands back its whole fixed history under the bare,
// windowless key. `fetchCount` lets a test assert how many times it was hit.
class FakeProvider implements TickerDataProvider {
	fetchCount = 0;
	constructor(private readonly series: PriceBar[]) { }
	async fetch(key: AllTickerMetricKey): Promise<any> {
		this.fetchCount++;
		const { ticker, metric, granularity } = parseRangeKey(
			key as Parameters<typeof parseRangeKey>[0],
		);
		return [
			{
				key: priceRangeKey(
					ticker,
					metric,
					undefined,
					undefined,
					granularity ?? Granularity.Daily,
				),
				value: this.series,
			},
		];
	}
	async fetchBatch(): Promise<any> {
		throw new Error("not used");
	}
}

describe("TickerResolverImp (range, coverage-aware)", () => {
	let opened: CacheHandle | undefined;

	afterEach(() => {
		opened?.close();
		opened = undefined;
	});

	const daily = (from?: string, to?: string) =>
		priceRangeKey("VOO", "price", from, to, Granularity.Daily);

	it("serves a covered window without touching the provider", async () => {
		opened = await openNodePointCache();
		// Warm the cache so May 2026 is a complete coverage bucket (edges span the
		// whole month), with a couple of bars inside the window we'll query.
		await opened.cache.put([
			{ key: daily(), value: [
				{ date: "2026-05-01", close: 1 },
				{ date: "2026-05-08", close: 2 },
				{ date: "2026-05-11", close: 3 },
				{ date: "2026-05-31", close: 4 },
			] as PriceBar[] },
		]);
		const provider = new FakeProvider([]);
		const resolver = new TickerResolverImp(provider, opened.cache);

		const res = (await resolver.get(
			daily("2026-05-07", "2026-05-12"),
		)) as RangeQueryResponse;

		expect(provider.fetchCount).toBe(0);
		expect(res.series.map((b) => b.close)).toEqual([2, 3]);
	});

	it("serves a PARTIAL window from cache without touching the provider", async () => {
		opened = await openNodePointCache();
		// Data ends mid-week (Mon..Wed 2026-05-04..06). A query into Thu/Fri of the
		// same week is PARTIAL — the resolver serves what it has, no fetch.
		await opened.cache.put([
			{ key: daily(), value: [
				{ date: "2026-05-04", close: 1 },
				{ date: "2026-05-06", close: 3 },
			] as PriceBar[] },
		]);
		const provider = new FakeProvider([]);
		const resolver = new TickerResolverImp(provider, opened.cache);

		const res = (await resolver.get(
			daily("2026-05-04", "2026-05-08"),
		)) as RangeQueryResponse;

		expect(provider.fetchCount).toBe(0);
		expect(res.series.map((b) => b.close)).toEqual([1, 3]);
	});

	it("fetches once on a miss and returns the whole fetched series as-is", async () => {
		opened = await openNodePointCache();
		// Provider returns a wide history spanning the requested window and beyond
		// (as the real providers do — they ignore the window).
		const provider = new FakeProvider([
			{ date: "2020-01-02", close: 10 },
			{ date: "2026-05-08", close: 20 },
			{ date: "2026-05-11", close: 30 },
			{ date: "2026-11-20", close: 40 },
		]);
		const resolver = new TickerResolverImp(provider, opened.cache);

		const res = (await resolver.get(
			daily("2026-05-07", "2026-05-12"),
		)) as RangeQueryResponse;

		// A single provider call; on a miss the fetched series is returned as-is,
		// NOT trimmed to the requested window — returning more than asked is fine
		// (and matches the point path). A later cache-served read would window it.
		expect(provider.fetchCount).toBe(1);
		expect(res.series.map((b) => b.close)).toEqual([10, 20, 30, 40]);
	});

	it("fetches exactly once on a miss, with no retry loop, even if the provider returns nothing", async () => {
		opened = await openNodePointCache();
		// A provider with no data writes no coverage, so the read-back still misses.
		// We do NOT loop or retry — one fetch, then best-effort (empty) series.
		const provider = new FakeProvider([]);
		const resolver = new TickerResolverImp(provider, opened.cache);

		const res = (await resolver.get(
			daily("2026-05-07", "2026-05-12"),
		)) as RangeQueryResponse;

		expect(provider.fetchCount).toBe(1);
		expect(res.series).toEqual([]);
	});
});
