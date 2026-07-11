import { Callable } from "./Callable";
import { ObjectInstance } from "./ObjectInstance";
import { Percentage } from "./Percentage";

export type Arguments = Value[];
export type Value =
	number | string | boolean | null | Percentage | Arguments | Callable | ObjectInstance;

export interface Variable {
	value: Value;
	isConstant: boolean;
}
