import type { Portfolio } from "../builtins/Portfolio";
import type { TickerResolver } from "../TickerResolver/TickerResolver";
import { NaiveBacktestCalculator } from "./NaiveBacktestCalculator";
import type { BacktestResult } from "./types";

// Smart back-test over a whole Portfolio. It prices only the portfolio's
// TOP-LEVEL holdings — a `++` fund counts as its own single price series, not
// its hundreds of constituents — and lets `~` carve-outs ride as negative short
// legs. That reconstructs the full-expansion result from a handful of series
// instead of all of them, because a fund's return already IS the weighted sum of
// its holdings: subtracting a carved name's weighted return out of the fund's
// return (and renormalizing by the weight that remains) leaves exactly the
// return of the basket without that name. See src/backtest/backtest.md for the
// worked algebra.
//
// The per-position blend itself is unchanged — it's the same engine the naive
// calculator runs, since a carve-out is just a negative-weighted position and
// the engine's own `/= weightSum` is the renormalization. "Smart" is purely the
// choice of WHAT to price (top-level, not flattened); the Portfolio keeps both
// views so the caller picks.
export class BacktestCalculator {
	private readonly blend: NaiveBacktestCalculator;

	constructor(resolver: TickerResolver) {
		this.blend = new NaiveBacktestCalculator(resolver);
	}

	async run(portfolio: Portfolio): Promise<BacktestResult> {
		return this.blend.run(portfolio.topLevelHoldings());
	}
}
