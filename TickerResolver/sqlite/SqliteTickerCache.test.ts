import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CacheResponseStatus } from "../TickerCache";
import { fundamentalsKey, priceRangeKey } from "../TickerResolver";
import { openNodePointCache, type NodePointCache } from "./nodeSqliteCache";

describe("SqliteTickerCache (point metrics)", () => {
	let opened: NodePointCache | undefined;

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
		await opened.cache.put({
			key,
			value: { amount: 1234, currency: "USD" },
		});

		const res = await opened.cache.get(key);
		expect(res.status).toBe(CacheResponseStatus.HIT);
		expect(res.entries).toHaveLength(1);
		expect(res.entries[0].key).toBe(key);
		expect(res.entries[0].value).toEqual({ amount: 1234, currency: "USD" });
	});

	it("upserts: a second put for the same key overwrites", async () => {
		opened = await openNodePointCache();
		const key = fundamentalsKey("AAPL", "net_income", "2026Q1");
		await opened.cache.put({ key, value: 100 });
		await opened.cache.put({ key, value: 200 });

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
		await opened.cache.put({
			key: fundamentalsKey("AAPL", "revenue", "2026Q1"),
			value: 100,
		});
		await opened.cache.put({
			key: fundamentalsKey("AAPL", "net_income", "2026Q1"),
			value: 40,
		});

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

	it("ignores ranged entries on put and misses on getRange", async () => {
		opened = await openNodePointCache();
		const put = await opened.cache.put({
			key: priceRangeKey(
				"VOO",
				"price",
				"2022-07-09",
				"2022-07-12",
				"daily",
			),
			value: [1, 2, 3],
		});
		expect(put.error).toBeUndefined();

		const res = await opened.cache.getRange(priceRangeKey("VOO", "price"));
		expect(res.status).toBe(CacheResponseStatus.MISS);
	});

	it("persists across a flush + reopen", async () => {
		const dir = mkdtempSync(join(tmpdir(), "ticker-cache-"));
		const path = join(dir, "cache.sqlite");
		const key = fundamentalsKey("BND", "revenue", "2025Q4");
		try {
			const first = await openNodePointCache(path);
			await first.cache.put({ key, value: 42 });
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
