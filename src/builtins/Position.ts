import { Percentage } from "../models/Percentage";

// One position in a portfolio's basket, interpreter-layer. This is the DSL-side
// twin of the resolver's `Holding` (TickerResolver/metrics.ts): same identity,
// but `weight` is a `Percentage` rather than a bare fraction, because inside the
// interpreter only `Percentage` carries "%" semantics. The resolver never
// produces this shape — the crossing from `Holding` to `Position` happens once,
// in the hydration layer (hydration.ts), at the ResolverGateway boundary.
export type Position = {
	symbol: string;
	name?: string;
	weight: Percentage;
};
