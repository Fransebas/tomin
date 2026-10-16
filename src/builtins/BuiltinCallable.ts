import { Enviroment } from "../Enviroment";
import { Callable, describeArity } from "../models/Callable";
import { Arguments, Value } from "../models/Value";

// Wraps a plain TS function as a Callable. The wrapped function receives the
// current Enviroment as its first parameter, followed by the DSL arguments.
//
// By default both the minimum and maximum accepted argument counts come from
// fn.length minus that leading env parameter — correct and unambiguous for a
// function with no optional parameters. When arguments are optional, state the
// range explicitly with `{ min, max }`: we deliberately do NOT infer it from the
// parameter list, because fn.length only reflects parameters before the first
// defaulted/rest one (and a bare TS `value?` isn't counted as optional at all),
// which makes an inferred minimum easy to get wrong. An accepted call has between
// minArity() and arity() arguments.
export class BuiltinCallable<A extends Value[] = Value[]> extends Callable {
	private readonly min: number;
	private readonly max: number;

	constructor(
		readonly name: string,
		private readonly fn: (env: Enviroment, ...args: A) => Value | Promise<Value>,
		private aliasesNames: string[] = [],
		arity?: { min: number; max: number },
	) {
		super();
		this.min = arity?.min ?? fn.length - 1;
		this.max = arity?.max ?? fn.length - 1;
	}

	arity(): number {
		return this.max;
	}

	minArity(): number {
		return this.min;
	}

	toString(): string {
		return this.name;
	}

	aliases() : string[] {
		return this.aliasesNames
	}

	async call(env: Enviroment, args: Arguments): Promise<Value> {
		if (args.length < this.minArity() || args.length > this.arity()) {
			throw new Error(
				`${this.name} expects ${describeArity(this.minArity(), this.arity())} argument(s), got ${args.length}`,
			);
		}
		return this.fn(env, ...(args as A));
	}
}
