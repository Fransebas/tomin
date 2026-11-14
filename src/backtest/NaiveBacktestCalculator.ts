import type { Position } from "../builtins/Position";
import {
	addBars,
	divideBars,
	multiplyBars,
	parseRangeKey,
	PRICE_FIELDS,
	priceRangeKey,
	scaleBar,
	subtractBars,
	type PriceBar,
	type RangedTickerMetricKey,
} from "../TickerResolver/models";
import type { TickerResolver } from "../TickerResolver/TickerResolver";
import type { BacktestResult, CurvePoint } from "./types";

// Full bars of 1s / 0s, used as the identity operands for the per-field math:
// `change + ONE_BAR` turns returns into growth factors; `ZERO_BAR` is the
// starting accumulator for a day's blend. They carry every field, but the
// intersection semantics of the bar ops narrow results back to the fields the
// real bars actually have. `date` is irrelevant and overwritten on use.
const ONE_BAR: PriceBar = { date: "", open: 1, high: 1, low: 1, close: 1, adjClose: 1 };
const ZERO_BAR: PriceBar = { date: "", open: 0, high: 0, low: 0, close: 0, adjClose: 0 };

// Computes a portfolio's historical performance: fetches each holding's price
// history and blends them by weight into an equity curve. Pure compute — it
// knows nothing about how the result is shown (that's a BacktestRenderer's job).
// It takes the resolver directly for raw price bars, bypassing the interpreter's
// ResolverGateway, since the math works on plain numbers and wants no hydration
// into Values.
//
// The curve's value is itself a PriceBar: each OHLC field compounds its own
// series (open vs. open, close vs. close, …) so the result is a candle per day,
// not a single number. The blend is unchanged per field — a weighted sum of each
// holding's daily return, renormalized to the weight actually present that day.
export class NaiveBacktestCalculator {
	constructor(private readonly resolver: TickerResolver) { }

	private getBar(barsBySymbolDate: Record<string, Record<string, PriceBar>>, symbol: string, date: string): PriceBar | undefined {
		return barsBySymbolDate[symbol] && barsBySymbolDate[symbol][date];
	}

	private indexBars(series: Record<string, PriceBar[]>): Record<string, Record<string, PriceBar>> {
		// Map of symbol -> date -> bar, for easy lookup.
		const barsBySymbolDate: Record<string, Record<string, PriceBar>> = {};
		for (const [key, bars] of Object.entries(series)) {
			const { ticker } = parseRangeKey(key as RangedTickerMetricKey);
			if (!barsBySymbolDate.hasOwnProperty(ticker)) {
				barsBySymbolDate[ticker] = {};
			}
			for (const bar of bars) {
				barsBySymbolDate[ticker][bar.date] = bar;
			}
		}

		return barsBySymbolDate;
	}

	private collectDates(barsBySymbolDate: Record<string, Record<string, PriceBar>>): string[] {
		return [
			...new Set(Object.values(barsBySymbolDate).flatMap((byDate) => Object.keys(byDate))),
		].sort();
	}

	// The portfolio's starting candle: 1.0 for every price field that any holding
	// carries on the first date, so each field's curve begins normalized at 1.0.
	// `close` is always present (the PriceBar type guarantees it).
	private seedBar(barsBySymbolDate: Record<string, Record<string, PriceBar>>, positions: Position[], firstDate: string): PriceBar {
		const seed: PriceBar = { date: firstDate, close: 1 };
		for (const position of positions) {
			const bar = this.getBar(barsBySymbolDate, position.symbol, firstDate);
			if (bar === undefined) continue;
			for (const field of PRICE_FIELDS) {
				if (bar[field] !== undefined) seed[field] = 1;
			}
		}
		return seed;
	}

	async run(positions: Position[]): Promise<BacktestResult> {
		if (positions.length === 0) return { curve: [] };

		// Get the keys for all the positions.
		const keys = positions.map((p) => priceRangeKey(p.symbol, "price") as RangedTickerMetricKey);
		const { series } = await this.resolver.getBatch(keys);
		const barsBySymbolDate = this.indexBars(series as Record<string, PriceBar[]>);
		const dates = this.collectDates(barsBySymbolDate);
		if (dates.length === 0) return { curve: [] };

		const curve: CurvePoint[] = [];
		let value = this.seedBar(barsBySymbolDate, positions, dates[0]);
		const lastValidDateForStock: Record<string, string> = {};
		for (const date of dates) {
			// The day's blended return, now a bar (one return per field) rather than a
			// single number, plus the total weight behind it for renormalization.
			let change = ZERO_BAR;
			let weightSum = 0;
			for (const position of positions) {
				const todayBar = this.getBar(barsBySymbolDate, position.symbol, date);
				// No bar today (gap, not yet listed, or delisted): skip; survivors renormalize.
				if (todayBar === undefined) continue;

				// Measure the return from the last date this holding actually traded, which
				// bridges any gap. Record today first so a later gap day can fall back to it.
				const prevValidDate = lastValidDateForStock[position.symbol];
				lastValidDateForStock[position.symbol] = date;
				if (prevValidDate === undefined) continue; // first bar we've seen → no return yet

				const prevBar = this.getBar(barsBySymbolDate, position.symbol, prevValidDate)!;
				const weight = position.weight.getPercentageValue();
				// This holding's per-field return (today/prev − 1), weighted, added to the blend.
				const ret = subtractBars(divideBars(todayBar, prevBar), ONE_BAR);
				change = addBars(change, scaleBar(ret, weight));
				weightSum += weight;
			}
			// Rescale present weights back to 100% so skipped holdings don't dilute.
			if (weightSum > 0) {
				change = scaleBar(change, 1 / weightSum);
			}
			// Compound the day's return onto the curve: value *= 1 + change, per field.
			value = multiplyBars(value, addBars(change, ONE_BAR));
			curve.push({ date, value: { ...value, date } });
		}
		return { curve };
	}
}
