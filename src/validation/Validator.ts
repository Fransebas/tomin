// The orchestrator: a Validator holds a set of rules and runs them all over one
// parsed script, concatenating every Diagnostic they report. Rules are independent
// — each walks the tree itself — so adding a check is just adding a rule to the
// set. Scripts are small, so N walks for N rules is fine; a single multiplexing
// walk is a possible later optimization.

import type { ProgramContext } from "../generated/PortfolioScriptParser.js";
import { unknownTickerRule } from "./rules/unknownTickers.js";
import type {
	Diagnostic,
	ValidationDeps,
	ValidationRule,
} from "./types.js";

export class Validator {
	// Deps go in the constructor, mirroring the Interpreter's resolver — so `run`
	// below can take just the tree, interchangeable with `interpret(tree)`.
	constructor(
		private readonly rules: ValidationRule[],
		private readonly deps: ValidationDeps,
	) {}

	// Validate one parse tree: run every rule against it and return all findings,
	// sorted into source order (by line, then column) so the rendered report reads
	// top-to-bottom regardless of which rule found what. Rules may be async (a rule
	// could load something before walking), so each is awaited in turn.
	async run(tree: ProgramContext): Promise<Diagnostic[]> {
		const ctx = { tree, ...this.deps };
		const all: Diagnostic[] = [];
		for (const rule of this.rules) {
			all.push(...(await rule.validate(ctx)));
		}
		all.sort((a, b) => a.line - b.line || a.column - b.column);
		return all;
	}
}

// The standard rule set wired together over a set of deps. The CLI's `validate`
// loads the universe and builds its Validator from this; a new rule becomes active
// everywhere by being added here.
export function createDefaultValidator(deps: ValidationDeps): Validator {
	return new Validator([unknownTickerRule], deps);
}
