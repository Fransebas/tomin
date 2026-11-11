import type { Position } from "../builtins/Position";
import {
	parseRangeKey,
	priceRangeKey,
	type PriceBar,
	type RangedTickerMetricKey,
} from "../TickerResolver/models";
import type { TickerResolver } from "../TickerResolver/TickerResolver";
import type { BacktestResult } from "./types";

// Computes a portfolio's historical performance: fetches each holding's price
// history and blends them by weight into an equity curve. Pure compute — it
// knows nothing about how the result is shown (that's a BacktestRenderer's job).
// It takes the resolver directly for raw price numbers, bypassing the
// interpreter's ResolverGateway, since the math works on plain numbers and wants
// no hydration into Values.
export class NaiveBacktestCalculator {
	constructor(private readonly resolver: TickerResolver) { }

	private getPrice(stockPricesMap: Record<string, Record<string, number>>, symbol: string, date: string): number | undefined {
		return stockPricesMap[symbol] && stockPricesMap[symbol][date]
	}

	private getPriceBars(series: Record<string, PriceBar[]>): Record<string, Record<string, number>> {
		// Map of symbol -> date -> close price, for easy lookup.
		const tickerDateToPriceMap: Record<string, Record<string, number>> = {};
		for (const [key, bars] of Object.entries(series)) {
			const { ticker } = parseRangeKey(key as RangedTickerMetricKey);
			if (!tickerDateToPriceMap.hasOwnProperty(ticker)) {
				tickerDateToPriceMap[ticker] = {};
			}
			for (const bar of bars) {
				// Adjusted close is preferred for backtesting, but if it's missing, fall back to the raw close.
				tickerDateToPriceMap[ticker][bar.date] = bar.adjClose ?? bar.close;
			}
		}

		return tickerDateToPriceMap
	}

	private collectDates(tickerDateToPriceMap: Record<string, Record<string, number>>): string[] {
		return [
			...new Set(Object.values(tickerDateToPriceMap).flatMap((byDate) => Object.keys(byDate))),
		].sort();
	}

	async run(positions: Position[]): Promise<BacktestResult> {
		if (positions.length === 0) return { curve: [] };

		// Get the keys for all the positions.
		const keys = positions.map((p) => priceRangeKey(p.symbol, "price") as RangedTickerMetricKey);
		const { series } = await this.resolver.getBatch(keys);
		const tickerDateToPriceMap = this.getPriceBars(series as Record<string, PriceBar[]>);
		const dates = this.collectDates(tickerDateToPriceMap);

		const curve: { date: string; value: number }[] = [];
		let value = 1;
		const lastDateValidPriceForStock: Record<string, string> = {};
		for (const date of dates) {
			let dailyChange = 0;
			let weightSum = 0;
			for (const position of positions) {
				const todayPrice = this.getPrice(tickerDateToPriceMap, position.symbol, date);
				// No bar today (gap, not yet listed, or delisted): skip; survivors renormalize.
				if (todayPrice === undefined) continue;

				// Measure the return from the last date this holding actually traded, which
				// bridges any gap. Record today first so a later gap day can fall back to it.
				const prevValidDate = lastDateValidPriceForStock[position.symbol];
				lastDateValidPriceForStock[position.symbol] = date;
				if (prevValidDate === undefined) continue; // first price we've seen → no return yet

				const prevPrice = this.getPrice(tickerDateToPriceMap, position.symbol, prevValidDate)!;
				dailyChange += (todayPrice / prevPrice - 1) * position.weight.getPercentageValue();
				weightSum += position.weight.getPercentageValue();
			}
			// Rescale present weights back to 100% so skipped holdings don't dilute.
			if (weightSum > 0) {
				dailyChange /= weightSum;
			}
			value *= 1 + dailyChange; // compound the day's return onto the curve
			curve.push({ date, value });
		}
		return { curve };
	}
}
