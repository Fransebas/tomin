import { inspect } from "node:util";
import { Enviroment } from "../Enviroment";
import { Value } from "../models/Value";
import { BuiltinCallable } from "./BuiltinCallable";

// A type with its own toString (Percentage prints "30%") wins; other objects go
// through inspect so their fields show instead of "[object Object]".
export function stringify(value: Value): string {
	if (typeof value !== "object" || value === null) return String(value);
	// An array inherits a toString, but it's the useless one: it comma-joins its
	// elements through String(), so a list of objects (VOO.holdings) prints as
	// "[object Object],[object Object],...". Send it to inspect instead.
	if (Array.isArray(value)) return inspect(value);
	if (value.toString !== Object.prototype.toString) return value.toString();
	return inspect(value);
}

export const print = new BuiltinCallable("print", (_env: Enviroment, value: Value) => {
	console.log(stringify(value));
	return null;
});
