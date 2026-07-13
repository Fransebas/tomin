import { Arguments, Value } from "./Value";

export abstract class Callable {
	abstract call(args: Arguments): Promise<Value>;

	abstract arity(): number;
}
