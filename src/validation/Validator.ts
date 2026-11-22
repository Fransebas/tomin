// The orchestrator: a Validator holds a set of rules and runs them all over one
// parsed script, concatenating every Diagnostic they report. Rules are independent
// — each walks the tree itself — so adding a check is just adding a rule to the
// set. Scripts are small, so N walks for N rules is fine; a single multiplexing
// walk is a possible later optimization.

import type { ProgramContext } from "../generated/PortfolioScriptParser.js";
import type { TickerResolver } from "../TickerResolver/TickerResolver.js";
import { makeUnknownTickerRule } from "./rules/unknownTickers.js";
import type {
	Diagnostic,
	ValidationRule,
	ValidationRuleFactory,
} from "./types.js";

export class Validator {
	private readonly rules: ValidationRule[];

	// The resolver goes in the constructor, mirroring the Interpreter — and the
	// Validator hands it to each rule factory, so a rule closes over the data access
	// it needs. `run` then takes just the tree, interchangeable with `interpret`.
	constructor(factories: ValidationRuleFactory[], resolver: TickerResolver) {
		this.rules = factories.map((make) => make(resolver));
	}

	// Validate one parse tree: run every rule against it and return all findings,
	// sorted into source order (by line, then column) so the rendered report reads
	// top-to-bottom regardless of which rule found what. Rules may be async (a rule
	// derives its own facts before walking), so each is awaited in turn.
	async run(tree: ProgramContext): Promise<Diagnostic[]> {
		const ctx = { tree };
		const all: Diagnostic[] = [];
		for (const rule of this.rules) {
			all.push(...(await rule.validate(ctx)));
		}
		all.sort((a, b) => a.line - b.line || a.column - b.column);
		return all;
	}
}

// The standard rule set wired together over a resolver. The CLI's `validate` and
// the facade build their Validator from this; a new rule becomes active everywhere
// by being added here.
export function createDefaultValidator(resolver: TickerResolver): Validator {
	return new Validator([makeUnknownTickerRule], resolver);
}
