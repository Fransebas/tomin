import { Value } from "./Value";

/**
 * A value the `for each … in …` loop can walk over. Any value class that can
 * yield a finite sequence of Values implements this; the interpreter checks for
 * it with `isIterable` before driving a for loop. `toIterable` is async because
 * producing the sequence may require a resolver round-trip (e.g. an ETF fetching
 * its holdings).
 */
export interface Iterable {
	toIterable(): Promise<Value[]>;
}

// `Value` is a union that only some members satisfy structurally, so we probe
// for the method at runtime rather than relying on `instanceof`.
export function isIterable(value: Value): value is Value & Iterable {
	return (
		typeof value === "object" &&
		value !== null &&
		typeof (value as Partial<Iterable>).toIterable === "function"
	);
}
