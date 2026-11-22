// The orchestrator: a Validator holds a set of rules and runs them all over one
// parsed script, concatenating every Diagnostic they report. Rules are independent
// — each walks the tree itself — so adding a check is just adding a rule to the
// set. Scripts are small, so N walks for N rules is fine; a single multiplexing
// walk is a possible later optimization.

import { unknownTickerRule } from "./rules/unknownTickers.js";
import type { Diagnostic, ValidationContext, ValidationRule } from "./types.js";

export class Validator {
	constructor(private readonly rules: ValidationRule[]) {}

	// Run every rule and return all findings, sorted into source order (by line,
	// then column) so the rendered report reads top-to-bottom regardless of which
	// rule found what. Rules may be async (they can load a dependency before
	// walking), so each is awaited in turn.
	async run(ctx: ValidationContext): Promise<Diagnostic[]> {
		const all: Diagnostic[] = [];
		for (const rule of this.rules) {
			all.push(...(await rule.validate(ctx)));
		}
		all.sort((a, b) => a.line - b.line || a.column - b.column);
		return all;
	}
}

// The standard rule set wired together. The CLI's `validate` builds its Validator
// from this, and a new rule becomes active everywhere by being added here.
export function createDefaultValidator(): Validator {
	return new Validator([unknownTickerRule]);
}
