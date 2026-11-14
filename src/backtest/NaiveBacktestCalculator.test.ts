import { describe, it, expect } from "vitest";
import { NaiveBacktestCalculator } from "./NaiveBacktestCalculator";
import { Position } from "../builtins/Position";
import { Percentage } from "../models/Percentage";
import {
	priceRangeKey,
	PriceBar,
	type RangedTickerMetricKey,
} from "../TickerResolver/models";
import type { TickerResolver } from "../TickerResolver/TickerResolver";

// A fake resolver whose getBatch echoes a canned price series per symbol, keyed
// the same way the calculator builds its keys (bare `@SYMBOL.price`). The other
// resolver methods are never touched by the calculator, so they throw.
function fakeResolver(seriesBySymbol: Record<string, PriceBar[]>): TickerResolver {
	const series: Record<string, PriceBar[]> = {};
	for (const [symbol, bars] of Object.entries(seriesBySymbol)) {
		series[priceRangeKey(symbol, "price") as RangedTickerMetricKey] = bars;
	}
	return {
		get: () => {
			throw new Error("not used");
		},
		getBatch: async () => ({ series, resolved: {} }),
	} as unknown as TickerResolver;
}

function position(symbol: string, weightPercent: number): Position {
	return new Position(symbol, new Percentage(weightPercent));
}

// Minimal close-only bar helper.
function bar(date: string, close: number, adjClose?: number): PriceBar {
	return adjClose === undefined ? { date, close } : { date, close, adjClose };
}

describe("NaiveBacktestCalculator", () => {
	it("returns an empty curve for no positions", async () => {
		const calc = new NaiveBacktestCalculator(fakeResolver({}));
		expect(await calc.run([])).toEqual({ curve: [] });
	});

	it("normalizes a single holding to 1.0 at the start and tracks its price ratio", async () => {
		const calc = new NaiveBacktestCalculator(
			fakeResolver({
				VOO: [bar("2021-01-04", 100), bar("2021-01-05", 110), bar("2021-01-06", 121)],
			}),
		);
		const { curve } = await calc.run([position("VOO", 100)]);
		expect(curve.map((p) => p.date)).toEqual([
			"2021-01-04",
			"2021-01-05",
			"2021-01-06",
		]);
		expect(curve[0].value.close).toBeCloseTo(1);
		expect(curve[1].value.close).toBeCloseTo(1.1);
		expect(curve[2].value.close).toBeCloseTo(1.21);
	});

	it("compounds each price field on its own series", async () => {
		const calc = new NaiveBacktestCalculator(
			fakeResolver({
				// Raw close is flat (100 -> 100); adjusted close rises 10%. Each field
				// tracks independently, so the candle carries a flat close and a +10%
				// adjClose — the renderer later picks adjClose as the line it draws.
				VOO: [bar("2021-01-04", 100, 50), bar("2021-01-05", 100, 55)],
			}),
		);
		const { curve } = await calc.run([position("VOO", 100)]);
		expect(curve[1].value.close).toBeCloseTo(1.0);
		expect(curve[1].value.adjClose).toBeCloseTo(1.1);
	});

	it("blends two holdings by weight", async () => {
		const calc = new NaiveBacktestCalculator(
			fakeResolver({
				// A: +20% (weight 50%), B: +10% (weight 50%) -> blended +15%.
				A: [bar("2021-01-04", 100), bar("2021-01-05", 120)],
				B: [bar("2021-01-04", 100), bar("2021-01-05", 110)],
			}),
		);
		const { curve } = await calc.run([position("A", 50), position("B", 50)]);
		expect(curve[1].value.close).toBeCloseTo(1.15);
	});

	it("renormalizes surviving weights when a holding has no bar that day", async () => {
		const calc = new NaiveBacktestCalculator(
			fakeResolver({
				// On 2021-01-05 only A trades; its +10% is the whole day's return
				// because the surviving weight (0.5) is rescaled back to 100%.
				A: [bar("2021-01-04", 100), bar("2021-01-05", 110), bar("2021-01-06", 120)],
				B: [bar("2021-01-04", 100), bar("2021-01-06", 100)],
			}),
		);
		const { curve } = await calc.run([position("A", 50), position("B", 50)]);
		// Day 2: only A present, +10% rescaled to full weight.
		expect(curve[1].value.close).toBeCloseTo(1.1);
		// Day 3: A measured from its last bar (110 -> 120), B bridges 100 -> 100 (flat).
		// Blended: 0.5*(120/110-1) + 0.5*0, then /1.0 -> ~0.04545, compounded onto 1.1.
		expect(curve[2].value.close).toBeCloseTo(1.15);
	});

	it("bridges a gap by measuring return from the last date the holding traded", async () => {
		const calc = new NaiveBacktestCalculator(
			fakeResolver({
				// A is a lone holding missing a middle bar. The 2021-01-06 return is
				// measured from 2021-01-04 (100 -> 121 = +21%), not from the absent day.
				A: [bar("2021-01-04", 100), bar("2021-01-06", 121)],
			}),
		);
		const { curve } = await calc.run([position("A", 100)]);
		expect(curve.map((p) => p.date)).toEqual(["2021-01-04", "2021-01-06"]);
		expect(curve[1].value.close).toBeCloseTo(1.21);
	});
});
