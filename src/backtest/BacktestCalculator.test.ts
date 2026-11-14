import { describe, it, expect } from "vitest";
import { BacktestCalculator } from "./BacktestCalculator";
import type { Portfolio } from "../builtins/Portfolio";
import { Position } from "../builtins/Position";
import { Percentage } from "../models/Percentage";
import {
	priceRangeKey,
	PriceBar,
	type RangedTickerMetricKey,
} from "../TickerResolver/models";
import type { TickerResolver } from "../TickerResolver/TickerResolver";

// Same canned-series resolver the naive calculator's test uses. It records which
// keys were asked for, so we can assert the smart path fetches only the top-level
// symbols (the fund + the carved names), not a flattened basket.
function fakeResolver(seriesBySymbol: Record<string, PriceBar[]>): {
	resolver: TickerResolver;
	requested: RangedTickerMetricKey[];
} {
	const series: Record<string, PriceBar[]> = {};
	for (const [symbol, bars] of Object.entries(seriesBySymbol)) {
		series[priceRangeKey(symbol, "price") as RangedTickerMetricKey] = bars;
	}
	const requested: RangedTickerMetricKey[] = [];
	const resolver = {
		get: () => {
			throw new Error("not used");
		},
		getBatch: async (keys: RangedTickerMetricKey[]) => {
			requested.push(...keys);
			return { series, resolved: {} };
		},
	} as unknown as TickerResolver;
	return { resolver, requested };
}

// The calculator only ever calls topLevelHoldings(), so a stand-in with just that
// method is enough — no interpreter or gateway needed.
function portfolioWith(holdings: Position[]): Portfolio {
	return { topLevelHoldings: () => holdings } as unknown as Portfolio;
}

function bar(date: string, close: number): PriceBar {
	return { date, close };
}

describe("BacktestCalculator (smart)", () => {
	it("prices only the top-level holdings, not a flattened basket", async () => {
		const { resolver, requested } = fakeResolver({
			F: [bar("2021-01-04", 100), bar("2021-01-05", 110)],
		});
		await new BacktestCalculator(resolver).run(
			portfolioWith([new Position("F", new Percentage(100))]),
		);
		// A `++ F` fund is one series — F itself — never its constituents.
		expect(requested).toEqual([priceRangeKey("F", "price")]);
	});

	it("reconstructs a carve-out from the fund price minus the carved name's price", async () => {
		// Fund F rises +15% (100 -> 115); its carried constituents are never fetched.
		// C is carved out (weight 20% of the portfolio) and rises +50% (100 -> 150).
		// "F without C" = (rF - 0.2*rC) / (1 - 0.2) = (15% - 10%) / 0.8 = +6.25%.
		const { resolver } = fakeResolver({
			F: [bar("2021-01-04", 100), bar("2021-01-05", 115)],
			C: [bar("2021-01-04", 100), bar("2021-01-05", 150)],
		});
		const { curve } = await new BacktestCalculator(resolver).run(
			portfolioWith([
				new Position("F", new Percentage(100)),
				new Position("C", new Percentage(-20)), // `~ C` stored as a negative leg
			]),
		);
		expect(curve[0].value.close).toBeCloseTo(1);
		expect(curve[1].value.close).toBeCloseTo(1.0625);
	});

	it("returns an empty curve for a portfolio with no holdings", async () => {
		const { resolver } = fakeResolver({});
		expect(await new BacktestCalculator(resolver).run(portfolioWith([]))).toEqual({
			curve: [],
		});
	});
});
