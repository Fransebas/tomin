import { Enviroment } from "../Enviroment";
import { Value } from "../models/Value";
import { BuiltinCallable } from "./BuiltinCallable";
import { GlobalObjects } from "./BuiltinsRegistry";

// A type with its own toString (Percentage prints "30%") wins; other objects go
// through inspectValue so their fields show instead of "[object Object]".
export function stringify(env: Enviroment, value: Value = env.get(GlobalObjects.PORTFOLIO)): string {
	if (typeof value !== "object" || value === null) return String(value);
	// An array inherits a toString, but it's the useless one: it comma-joins its
	// elements through String(), so a list of objects (VOO.holdings) prints as
	// "[object Object],[object Object],...". Format it ourselves instead.
	if (Array.isArray(value)) return inspectValue(value);
	if (value.toString !== Object.prototype.toString) return value.toString();
	return inspectValue(value);
}

// A portable pretty-printer for the plain array/object fallback — the values
// (ObjectInstance, Callable, arrays of them) that lack a useful toString.
// Deliberately NOT node:util's inspect: `print` is a shared interpreter builtin,
// so a node:util import lands in the web bundle, where there is no `util` module
// and the bundler's stub throws on load. A nested value that carries its own
// toString (Percentage -> "30%") renders through it; everything else is walked.
// A WeakSet guards against cycles so a self-referential object prints "[Circular]"
// instead of recursing forever.
function inspectValue(value: unknown, seen: WeakSet<object> = new WeakSet()): string {
	if (typeof value !== "object" || value === null) {
		return typeof value === "string" ? JSON.stringify(value) : String(value);
	}
	if (!Array.isArray(value) && value.toString !== Object.prototype.toString) {
		return value.toString();
	}
	if (seen.has(value)) return "[Circular]";
	seen.add(value);

	if (Array.isArray(value)) {
		return `[ ${value.map((v) => inspectValue(v, seen)).join(", ")} ]`;
	}
	const entries = Object.entries(value as Record<string, unknown>).map(
		([k, v]) => `${k}: ${inspectValue(v, seen)}`,
	);
	return `{ ${entries.join(", ")} }`;
}

export const print = new BuiltinCallable(
	"print",
	(env: Enviroment, value?: Value) => {
		console.log(stringify(env, value));
		return null;
	},
	[],
	{ min: 0, max: 1 }, // the value argument is optional; bare print shows the portfolio
);
