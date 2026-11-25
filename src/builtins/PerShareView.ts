import { ObjectInstance } from "../models/ObjectInstance";
import { Value } from "../models/Value";
import { isPerShareMetric, METRICS } from "../TickerResolver/metrics";
// Type-only: PerShareView wraps a StockTickerObj, but StockTickerObj imports
// PerShareView as a value to build it in its constructor. Importing the value
// here would close a runtime cycle; only the type crosses this edge (same
// pattern as Position -> StockTickerObj).
import type { StockTickerObj } from "./StockTickerObj";

// The per-share view of a stock's income statement, reached as `AAPL.per_share`.
// For any eligible metric it divides the line item by the weighted average share
// count — the same denominator `eps` uses — so e.g. `AAPL.per_share.revenue` is
// revenue per share.
//
// It holds the parent StockTickerObj and composes its `get`, rather than talking
// to the gateway directly: that reuses the stock's memoization and key routing,
// and keeps this object a pure derivation over facts the stock already knows how
// to fetch. Both reads omit a period, so both resolve to the same latest settled
// quarter — numerator and denominator stay period-aligned.
export class PerShareView extends ObjectInstance {
	constructor(private stock: StockTickerObj) {
		super();
	}

	override async get(metric: string): Promise<Value> {
		if (this.values.has(metric)) {
			return this.values.get(metric)!.value;
		}
		if (!isPerShareMetric(metric)) {
			throw new Error(`${metric} has no meaningful per-share form`);
		}

		const [value, shares] = await Promise.all([
			this.stock.get(metric),
			this.stock.get(METRICS.income_statement.weighted_average_shs_out),
		]);
		if (typeof value !== "number" || typeof shares !== "number" || shares === 0) {
			throw new Error(`cannot compute ${metric} per share`);
		}

		const result = value / shares;
		this.values.set(metric, { value: result, isConstant: true });
		return result;
	}
}
