import { Percentage } from "../models/Percentage";
import { Value } from "../models/Value";
import { ETF, Holding } from "../TickerResolver/metrics";
import { Position } from "./Position";

// The per-metric hydration registry: for each metric that needs it, how to turn
// its resolver-layer value into an interpreter value. This is where the layer
// change actually *means* something — the ResolverGateway routes a raw fact
// through here, and the result is an interpreter-owned value that carries the
// right semantics (a weight becomes a Percentage, not a bare number).
//
// It is a pure data transform: raw fact in, interpreter value out, no I/O and no
// object-graph wiring. A holding's link to its live stock is NOT established here
// (that needs the ticker registry, which this layer can't and shouldn't reach) —
// it is attached in ETFStockTickerObj.getHoldings, where the lookup lives.
//
// When metrics become currency/kind-aware objects, this is the one place that
// grows: register a metric's hydrator here (e.g. `revenue -> new Money(raw,
// currency)`) and every reader gets the typed value for free. No caller has to
// know a fact's kind — the metric definition owns that here.

// A resolver `Holding` (weight as a fraction of net assets, 0.0771 = 7.71%) ->
// an interpreter `Position` (weight as a Percentage). The `* 100` is the whole
// reason this crossing lives in exactly one place: get it wrong and every weight
// is off by 100x. The position is "bare" — no `stock` — until the ETF enriches it.
export function toPosition(raw: Holding): Position {
	return new Position(raw.symbol, new Percentage(raw.weight * 100), raw.name);
}

// Raw fact in (resolver-layer, effectively `any` — see FactValue), interpreter
// value out. Kept `any`-in on purpose: the resolver's fact map is untyped, and
// each hydrator narrows its own input.
type Hydrator = (raw: any) => any;

// Metrics not listed here are scalar facts that need no wrapping *today*. That
// is exactly the set that changes when metrics become typed objects.
const HYDRATORS: Record<string, Hydrator> = {
	[ETF.holdings]: (raw: Holding[]) => raw.map(toPosition),
};

// Turn a raw resolver fact into its interpreter value. Unknown/scalar metrics
// pass through unchanged.
export function hydrate(metric: string, raw: any): Value {
	const hydrator = HYDRATORS[metric];
	return hydrator ? hydrator(raw) : raw;
}
