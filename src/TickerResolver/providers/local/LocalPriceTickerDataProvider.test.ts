import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Granularity, PriceBar, priceRangeKey, TICKERS_QUERY } from "../../models";
import { ProviderSource, TickerListing, TickerType } from "../../TickerDataProvider";
import { LocalPriceTickerDataProvider } from "./LocalPriceTickerDataProvider";

// Build a throwaway DB with the exact schema buildLocalPriceDb.ts writes, so the
// test needs neither the real 1.9 GB prices.sqlite nor a network. Symbols are
// seeded in raw Stooq spelling (BRK-B, ABR_D) to exercise the normalize-on-the-
// way-out / denormalize-on-the-way-in mapping.
function seedDb(path: string): void {
	const db = new DatabaseSync(path);
	db.exec(`
		CREATE TABLE tickers (
			symbol   TEXT PRIMARY KEY,
			exchange TEXT NOT NULL,
			type     TEXT NOT NULL
		);
		CREATE TABLE prices (
			symbol TEXT NOT NULL,
			date   TEXT NOT NULL,
			open   REAL,
			high   REAL,
			low    REAL,
			close  REAL NOT NULL,
			volume INTEGER,
			PRIMARY KEY (symbol, date)
		) WITHOUT ROWID;
	`);

	const t = db.prepare(
		"INSERT INTO tickers (symbol, exchange, type) VALUES (?, ?, ?)",
	);
	t.run("AAPL", "nasdaq", "stock");
	t.run("BRK-B", "nyse", "stock"); // hyphen share class -> normalizes to BRK_B
	t.run("ABR_D", "nyse", "stock"); // underscore share class -> stays ABR_D
	t.run("SPY", "nysemkt", "etf");

	const p = db.prepare(
		`INSERT INTO prices (symbol, date, open, high, low, close, volume)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
	);
	// Inserted out of date order on purpose: the provider sorts ascending.
	p.run("AAPL", "2026-01-03", 11, 12, 10, 11.5, 2000);
	p.run("AAPL", "2026-01-02", 10, 11, 9, 10.5, 1000);
	// A bar with NULL open/high/low/volume — those become absent PriceBar fields.
	p.run("AAPL", "2026-01-04", null, null, null, 12.25, null);
	p.run("BRK-B", "2026-01-02", 500, 505, 498, 502, 50);
	db.close();
}

describe("LocalPriceTickerDataProvider", () => {
	let dir: string;
	let provider: LocalPriceTickerDataProvider;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "local-price-"));
		const dbPath = join(dir, "prices.sqlite");
		seedDb(dbPath);
		provider = new LocalPriceTickerDataProvider({ dbPath });
	});

	afterEach(() => {
		provider.close();
		rmSync(dir, { recursive: true, force: true });
	});

	it("serves a daily price series under the bare canonical key, sorted ascending", async () => {
		const entries = await provider.fetch(
			priceRangeKey("AAPL", "price", undefined, undefined, Granularity.Daily),
		);
		expect(entries).toHaveLength(1);
		expect(entries[0].key).toBe(
			priceRangeKey("AAPL", "price", undefined, undefined, Granularity.Daily),
		);
		const bars = entries[0].value as PriceBar[];
		expect(bars.map((b: PriceBar) => b.date)).toEqual([
			"2026-01-02",
			"2026-01-03",
			"2026-01-04",
		]);
		expect(bars[0]).toEqual({
			date: "2026-01-02",
			open: 10,
			high: 11,
			low: 9,
			close: 10.5,
			volume: 1000,
		});
	});

	it("coerces NULL OHLCV columns to undefined PriceBar fields (never null)", async () => {
		const [{ value: bars }] = await provider.fetch(priceRangeKey("AAPL", "price"));
		const last = bars.at(-1);
		expect(last.close).toBe(12.25);
		expect(last.open).toBeUndefined();
		expect(last.high).toBeUndefined();
		expect(last.low).toBeUndefined();
		expect(last.volume).toBeUndefined();
	});

	it("maps a normalized share-class ticker back to its raw DB spelling", async () => {
		// BRK_B (DSL-safe) must reach the DB row stored as BRK-B.
		const [{ value: bars }] = await provider.fetch(priceRangeKey("BRK_B", "price"));
		expect(bars).toHaveLength(1);
		expect(bars[0].close).toBe(502);
	});

	it("resolves a symbol whose raw DB spelling already uses an underscore", async () => {
		// ABR_D normalizes to itself; must still be found even with no price rows.
		const [{ value: bars }] = await provider.fetch(priceRangeKey("ABR_D", "price"));
		expect(bars).toEqual([]);
	});

	it("throws a clear error for an unknown symbol", async () => {
		await expect(
			provider.fetch(priceRangeKey("NOPE", "price")),
		).rejects.toThrow(/no symbol "NOPE"/);
	});

	it("throws for a non-price range metric", async () => {
		await expect(
			provider.fetch(priceRangeKey("AAPL", "volume")),
		).rejects.toThrow(/only serves the "price"/);
	});

	it("throws for a non-daily granularity", async () => {
		await expect(
			provider.fetch(
				priceRangeKey("AAPL", "price", undefined, undefined, Granularity.Weekly),
			),
		).rejects.toThrow(/only serves daily/);
	});

	it("throws on a point (fundamentals) key — the dump has no statements", async () => {
		await expect(
			provider.fetch("AAPL.revenue" as never),
		).rejects.toThrow(/no fundamentals/);
	});

	it("returns the whole universe under the bare tickers key, normalized", async () => {
		const entries = await provider.fetch(TICKERS_QUERY);
		expect(entries).toHaveLength(1);
		expect(entries[0].key).toBe(TICKERS_QUERY);
		const bySymbol = Object.fromEntries(
			entries[0].value.map((l: TickerListing) => [l.symbol, l]),
		);
		expect(Object.keys(bySymbol).sort()).toEqual([
			"AAPL",
			"ABR_D",
			"BRK_B",
			"SPY",
		]);
		expect(bySymbol.BRK_B).toMatchObject({
			source: [ProviderSource.Local],
			exchange: "nyse",
			type: TickerType.Stock,
		});
		expect(bySymbol.SPY.type).toBe(TickerType.Etf);
	});
});
