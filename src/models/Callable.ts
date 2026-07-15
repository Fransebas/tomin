import { Enviroment } from "../Enviroment";
import { Arguments, Value } from "./Value";

export abstract class Callable {
	abstract call(env: Enviroment, args: Arguments): Promise<Value>;

	abstract arity(): number;
}
