import { Enviroment } from "../Enviroment";
import { Arguments, Value } from "./Value";

export abstract class Callable {
	abstract call(env: Enviroment, args: Arguments): Promise<Value>;

	// The nominal number of arguments — the most the callable accepts. Kept as the
	// general "how many arguments does this take" answer for callers that don't
	// care about optionality.
	abstract arity(): number;

	// The minimum number of arguments that must be supplied. Defaults to arity(),
	// so a callable with no optional parameters requires exactly arity() args.
	// Override (or let BuiltinCallable derive it) when trailing arguments are
	// optional and args.length may fall in [minArity(), arity()].
	minArity(): number {
		return this.arity();
	}
}

// Format an accepted argument count for error messages: "2" for a fixed arity,
// "1–2" when trailing arguments are optional.
export function describeArity(min: number, max: number): string {
	return min === max ? `${max}` : `${min}–${max}`;
}
