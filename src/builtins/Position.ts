import { ObjectInstance } from "../models/ObjectInstance";
import { Percentage } from "../models/Percentage";
// Type-only: a Position points at its underlying stock, but `StockTickerObj`
// already imports `Position`, so importing the value here would close a runtime
// cycle. Only the type crosses this edge.
import type { StockTickerObj } from "./StockTickerObj";

// One position in a portfolio's basket, interpreter-layer. This is the DSL-side
// twin of the resolver's `Holding` (TickerResolver/metrics.ts): same identity,
// but `weight` is a `Percentage` rather than a bare fraction, because inside the
// interpreter only `Percentage` carries "%" semantics. The resolver never
// produces this shape — the crossing from `Holding` to `Position` happens once,
// in the hydration layer (hydration.ts), at the ResolverGateway boundary.
//
// It is an ObjectInstance so a `for each holding in <etf>` loop yields values the
// loop body can dot into (`holding.symbol`, `holding.name`, `holding.weight`).
// The same fields stay exposed directly for the portfolio arithmetic in Portfolio.
export class Position extends ObjectInstance {
	constructor(
		readonly symbol: string,
		readonly weight: Percentage,
		readonly name?: string,
		// The underlying stock as a live, lazily-fetching ticker object. Set for
		// positions born from a real basket (an ETF's holdings) or a `+ TICKER` add,
		// so the loop body can reach fundamentals via a second hop:
		// `holding.stock.net_income`. Undefined for synthetic positions (carve-out
		// legs, benchmarks) that have only a symbol/weight — dotting `.stock` on
		// those throws the normal "no such field" error.
		readonly stock?: StockTickerObj,
	) {
		super();
		this.values.set("symbol", { value: symbol, isConstant: true });
		this.values.set("name", { value: name ?? null, isConstant: true });
		this.values.set("weight", { value: weight, isConstant: true });
		if (stock) {
			this.values.set("stock", { value: stock, isConstant: true });
		}
	}
}

// A fund held with its basket intact (added with `++`). It *is* a Position — same
// symbol/weight/name identity — so it can be passed and stored anywhere a Position
// is; it just carries `inner`, the fund's own holdings at their fund-relative weights
// (e.g. TSLA at 7.71% of VOO). Still a plain model: Portfolio owns the logic that
// expands it into its weighted constituents.
export class CompositePosition extends Position {
	constructor(
		symbol: string,
		weight: Percentage,
		readonly inner: Position[],
		name?: string,
		stock?: StockTickerObj,
	) {
		super(symbol, weight, name, stock);
	}
}
