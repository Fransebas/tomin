// Public entry point for the browser build. Same facade as the Node entry, but
// the data layer is browser-safe: the sqlite-wasm/OPFS cache engine plus the
// WebDataProvider, which proxies to the host app's backend instead of holding
// vendor API keys. Nothing here imports the Node provider factory, so the local
// history DB provider (node:sqlite) and process.env never enter the web graph.

export { EtfMaker } from "./EtfMaker.js";
export type { EtfMakerOptions, BacktestOptions } from "./EtfMaker.js";

export {
	createWebTickerResolver,
	type WebResolverOptions,
} from "./TickerResolver/createWebResolver.js";
export {
	WebDataProvider,
	type WebDataProviderOptions,
} from "./TickerResolver/providers/WebDataProvider.js";

// Domain values the facade hands back / takes in.
export { Portfolio } from "./builtins/Portfolio.js";
export { Position, CompositePosition } from "./builtins/Position.js";
export { Percentage } from "./models/Percentage.js";
export type { Value } from "./models/Value.js";
export type {
	BacktestResult,
	CurvePoint,
	NamedCurve,
} from "./backtest/types.js";
// A dry syntax compile (lex + parse, no interpreter, no resolver, no cache), so a
// browser host can check "would this script run?" without opening the OPFS cache
// that EtfMaker construction otherwise requires.
export { compile } from "./parse.js";
export type { CompileResult, ParseError } from "./parse.js";

import { EtfMaker } from "./EtfMaker.js";
import {
	createWebTickerResolver,
	type WebResolverOptions,
} from "./TickerResolver/createWebResolver.js";

// One-call sugar for the browser: build the backend-proxy resolver and hand it to
// the facade. Mirrors EtfMaker.create() on the Node side.
export async function createWebEtfMaker(
	opts: WebResolverOptions,
): Promise<EtfMaker> {
	return EtfMaker.fromHandle(await createWebTickerResolver(opts));
}
