import type { Position } from "../builtins/Position";
import type { TickerResolver } from "../TickerResolver/TickerResolver";
import type { BacktestResult } from "./types";

// Computes a portfolio's historical performance: fetches each holding's price
// history and blends them by weight into an equity curve. Pure compute — it
// knows nothing about how the result is shown (that's a BacktestRenderer's job).
// It takes the resolver directly for raw price numbers, bypassing the
// interpreter's ResolverGateway, since the math works on plain numbers and wants
// no hydration into Values.
export class BacktestCalculator {
	constructor(private readonly resolver: TickerResolver) {}

	async run(positions: Position[]): Promise<BacktestResult> {
		// TODO: fetch each holding's price series via the resolver and blend them
		// by weight into a normalized curve. The algorithm is its own session.
		throw new Error("BacktestCalculator.run not implemented");
	}
}
