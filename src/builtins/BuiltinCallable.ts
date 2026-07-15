import { Enviroment } from "../Enviroment";
import { Callable } from "../models/Callable";
import { Arguments, Value } from "../models/Value";

// Wraps a plain TS function as a Callable. The wrapped function receives the
// current Enviroment as its first parameter, followed by the DSL arguments.
// Arity (the number of DSL arguments) is taken from fn.length minus that leading
// env parameter, so the function must declare each parameter explicitly (no
// defaults, no rest).
export class BuiltinCallable<A extends Value[] = Value[]> extends Callable {
	constructor(
		readonly name: string,
		private readonly fn: (env: Enviroment, ...args: A) => Value | Promise<Value>,
		private aliasesNames: string[] = []
	) {
		super();
	}

	arity(): number {
		return this.fn.length - 1;
	}

	toString(): string {
		return this.name;
	}

	aliases() : string[] {
		return this.aliasesNames
	}

	async call(env: Enviroment, args: Arguments): Promise<Value> {
		if (args.length !== this.arity()) {
			throw new Error(
				`${this.name} expects ${this.arity()} argument(s), got ${args.length}`,
			);
		}
		return this.fn(env, ...(args as A));
	}
}
