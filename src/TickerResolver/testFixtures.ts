// Synthetic tickers for tests and the playground — a self-contained mini
// universe that never touches a live provider. Two ETFs holding a spread of
// eleven stocks, so a script can exercise the whole path (universe lookup,
// fundamentals fetch, ETF holdings expansion, `for each`) against known values.
//
// Symbols are letter-suffixed (TEST_STOCK_A, not TEST_STOCK_0) on purpose:
// `assertTicker` (models.ts) accepts uppercase letters and `_` only, so a digit
// suffix would pass the universe table's looser check but throw the moment a
// metric key is built for it. Letters keep every code path happy and read as
// obviously synthetic.
//
// Fundamentals are filed under `latestSettledQuarter()` — the exact period a
// bare metric key (`TEST_STOCK_A.revenue`) canonicalizes to — so a reader can
// fetch them with no explicit `at`. The spot `price` (a MARKET metric) is filed
// under yesterday, the day a bare `price` resolves to; ETF facts live at LATEST
// (see cache/readme.md).

import {
	fundamentalsKey,
	latestSettledQuarter,
	yesterdayIso,
	LATEST_PERIOD,
	PointEntry,
	TICKERS_QUERY,
	TickersEntry,
	WriteEntry,
} from "./models";
import { ETF, Holding, MARKET, METRICS, SectorWeight } from "./metrics";
import { TickerCache } from "./TickerCache";
import {
	ProviderSource,
	TickerListing,
	TickerType,
} from "./TickerDataProvider";

// Eleven stocks: TEST_STOCK_A … TEST_STOCK_K.
export const TEST_STOCK_SYMBOLS: string[] = Array.from(
	{ length: 11 },
	(_, i) => `TEST_STOCK_${String.fromCharCode(65 + i)}`,
);

// Two funds: TEST_ETF_A holds the first five stocks, TEST_ETF_B the last six.
// The two baskets are disjoint (no shared holdings, no nesting) — the simplest
// arrangement to assert against; make one hold the other later if a nesting
// test needs it.
export const TEST_ETF_SYMBOLS = ["TEST_ETF_A", "TEST_ETF_B"] as const;

// A stock's fundamentals are derived from its position `i` so every value is
// predictable in a test: base = i + 1, and each metric is a round multiple of
// it (TEST_STOCK_A.revenue === 1000, TEST_STOCK_B.revenue === 2000, …).
function stockMetrics(i: number): Record<string, number> {
	const base = i + 1;
	return {
		[METRICS.income_statement.revenue]: base * 1_000,
		[METRICS.income_statement.gross_profit]: base * 600,
		[METRICS.income_statement.net_income]: base * 100,
		[METRICS.income_statement.eps]: base,
		// Constant 100 so the real-world EPS identity holds: net_income (base*100)
		// per share == eps (base). Lets per-share reads be asserted predictably
		// (revenue base*1000 per share == base*10).
		[METRICS.income_statement.weighted_average_shs_out]: 100,
		[METRICS.balance_sheet.total_assets]: base * 5_000,
		[METRICS.balance_sheet.shares_outstanding]: base * 100,
	};
}

// The holdings of each ETF, as stock indices with weights summing to exactly
// 1.0 (a fraction of net assets, per the Holding contract — hydration turns
// each into a Percentage). Baskets are disjoint slices of the stock set.
const ETF_HOLDINGS: Record<string, { indices: number[]; weights: number[] }> = {
	TEST_ETF_A: { indices: [0, 1, 2, 3, 4], weights: [0.3, 0.25, 0.2, 0.15, 0.1] },
	TEST_ETF_B: {
		indices: [5, 6, 7, 8, 9, 10],
		weights: [0.25, 0.2, 0.2, 0.15, 0.1, 0.1],
	},
};

const ETF_SECTORS: Record<string, SectorWeight[]> = {
	TEST_ETF_A: [
		{ sector: "test_sector_one", weight: 0.6 },
		{ sector: "test_sector_two", weight: 0.4 },
	],
	TEST_ETF_B: [
		{ sector: "test_sector_two", weight: 0.5 },
		{ sector: "test_sector_three", weight: 0.5 },
	],
};

// Scalar ETF profile facts, one column per fund. Ratios are fractions, not
// percents (expense_ratio 0.0003 = 3 bps), matching the real provider contract.
const ETF_PROFILE: Record<
	string,
	{
		net_assets: number;
		expense_ratio: number;
		dividend_yield: number;
		portfolio_turnover: number;
		inception_date: string;
		leveraged: boolean;
	}
> = {
	TEST_ETF_A: {
		net_assets: 1_000_000,
		expense_ratio: 0.0003,
		dividend_yield: 0.015,
		portfolio_turnover: 0.05,
		inception_date: "2020-01-01",
		leveraged: false,
	},
	TEST_ETF_B: {
		net_assets: 2_000_000,
		expense_ratio: 0.0005,
		dividend_yield: 0.02,
		portfolio_turnover: 0.1,
		inception_date: "2021-06-15",
		leveraged: false,
	},
};

function stockName(symbol: string): string {
	return `Test Stock ${symbol.slice("TEST_STOCK_".length)}`;
}

function etfName(symbol: string): string {
	return `Test ETF ${symbol.slice("TEST_ETF_".length)}`;
}

// The investable universe as a single bulk listing — every test symbol, so
// `getUniverse()` and `tickers.<class>` filters see them.
export function testTickerListings(): TickerListing[] {
	const stocks: TickerListing[] = TEST_STOCK_SYMBOLS.map((symbol) => ({
		symbol,
		source: [ProviderSource.Fmp],
		name: stockName(symbol),
		exchange: "TEST",
		type: TickerType.Stock,
	}));
	const etfs: TickerListing[] = TEST_ETF_SYMBOLS.map((symbol) => ({
		symbol,
		source: [ProviderSource.Fmp],
		name: etfName(symbol),
		exchange: "TEST",
		type: TickerType.Etf,
	}));
	return [...stocks, ...etfs];
}

function holdingsFor(etf: string): Holding[] {
	const { indices, weights } = ETF_HOLDINGS[etf];
	return indices.map((stockIdx, k) => {
		const symbol = TEST_STOCK_SYMBOLS[stockIdx];
		return { symbol, name: stockName(symbol), weight: weights[k] };
	});
}

// Every write entry the fixtures put into a cache: the universe, each stock's
// fundamentals at `period` (default: the settled quarter a bare key resolves
// to), and each ETF's profile at LATEST.
export function testWriteEntries(
	period: string = latestSettledQuarter(),
): WriteEntry[] {
	const universe: TickersEntry = {
		key: TICKERS_QUERY,
		value: testTickerListings(),
	};

	const stockFacts: PointEntry[] = TEST_STOCK_SYMBOLS.flatMap((symbol, i) =>
		Object.entries(stockMetrics(i)).map(([metric, value]) => ({
			key: fundamentalsKey(symbol, metric, period),
			value,
		})),
	);

	// The spot `price` is a MARKET metric: point-in-time, filed under a day (not
	// the settled quarter the fundamentals use). It's seeded under yesterday — the
	// day a bare `TEST_STOCK_A.price` resolves to (see yesterdayIso / resolveKey
	// Defaults) — so an offline read hits without a provider. Predictable like the
	// rest: price = base * 10, so TEST_STOCK_A.price === 10.
	const priceFacts: PointEntry[] = TEST_STOCK_SYMBOLS.map((symbol, i) => ({
		key: fundamentalsKey(symbol, MARKET.price, yesterdayIso()),
		value: (i + 1) * 10,
	}));

	const etfFacts: PointEntry[] = TEST_ETF_SYMBOLS.flatMap((etf) => {
		const profile = ETF_PROFILE[etf];
		const etfMetrics: Record<string, unknown> = {
			[ETF.holdings]: holdingsFor(etf),
			[ETF.sectors]: ETF_SECTORS[etf],
			...profile,
		};
		return Object.entries(etfMetrics).map(([metric, value]) => ({
			key: fundamentalsKey(etf, metric, LATEST_PERIOD),
			value,
		}));
	});

	return [universe, ...stockFacts, ...priceFacts, ...etfFacts];
}

// Seed a cache with the whole test universe in one batch put. The cache stores
// exactly the provider's WriteEntry shape, so this is the same path a real
// fetch would take — the seeded facts are indistinguishable from fetched ones.
export async function seedTestTickers(cache: TickerCache): Promise<void> {
	const res = await cache.put(testWriteEntries());
	if (res.error) {
		throw new Error(`Failed to seed test tickers: ${res.error}`);
	}
}
