import { ObjectInstance } from "../models/ObjectInstance";
import { Percentage } from "../models/Percentage";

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
	) {
		super();
		this.values.set("symbol", { value: symbol, isConstant: true });
		this.values.set("name", { value: name ?? null, isConstant: true });
		this.values.set("weight", { value: weight, isConstant: true });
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
	) {
		super(symbol, weight, name);
	}
}
