// Public entry point for Tomin as a library. Importers get the ergonomic
// facade (Tomin) plus the primitives and types they need to work with what it
// returns. Deep imports into other modules stay possible but aren't part of the
// supported surface — add re-exports here when something becomes load-bearing.

// The front door.
export { Tomin } from "./Tomin.js";
export type { TominOptions, BacktestOptions } from "./Tomin.js";

// Domain values the facade hands back / takes in.
export { Portfolio } from "./builtins/Portfolio.js";
export { Position, CompositePosition } from "./builtins/Position.js";
export { Percentage } from "./models/Percentage.js";
export type { Value } from "./models/Value.js";

// Compile diagnostics returned by Tomin.compile.
export type { CompileResult, ParseError } from "./parse.js";

// Validation: the result and diagnostic shapes Tomin.validate returns, plus the
// renderer a caller uses to turn diagnostics into a caret report.
export type {
	Diagnostic,
	Severity,
	ValidateResult,
} from "./validation/index.js";
export { formatDiagnostics } from "./validation/index.js";

// Back-test result shapes.
export type {
	BacktestResult,
	CurvePoint,
	NamedCurve,
} from "./backtest/types.js";

// Lower-level primitives, for consumers that want to assemble the stack
// themselves rather than go through Tomin.create.
export { default as Interpreter } from "./Interpreter.js";
export { BacktestCalculator } from "./backtest/BacktestCalculator.js";
export { NaiveBacktestCalculator } from "./backtest/NaiveBacktestCalculator.js";
export {
	createTickerResolver,
	createOfflineTickerResolver,
	type ResolverHandle,
} from "./TickerResolver/createResolver.js";
export type {
	AllTickerMetricKey,
	PointTickerMetricKey,
	RangedTickerMetricKey,
	PriceBar,
} from "./TickerResolver/models.js";
