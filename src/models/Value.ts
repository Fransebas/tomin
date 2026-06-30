import { Callable } from "./Callable";
import { Percentage } from "./Percentage";

export type Arguments = Value[];
export type Value = number | string | boolean | null | Percentage | Arguments | Callable;

export interface Variable {
    value: Value;
    isConstant: boolean;
}