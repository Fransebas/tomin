// The vocabulary shared by every validation rule. A rule turns a parsed script
// into a list of Diagnostics; the Validator runs the rules and the CLI renders
// what they find. Deliberately decoupled from ANTLR and from the resolver: a rule
// receives a context and hands back findings, nothing more.

import type { Parsed } from "../parse.js";

// Whether a finding should fail the run or merely warn. Only "error" is produced
// today; "warning" exists so a future rule can flag something non-fatal without a
// schema change. The CLI's exit code keys off whether any "error" was reported.
export type Severity = "error" | "warning";

// One positioned finding. The position fields are exactly what the caret frame in
// parseErrors.ts consumes, so a Diagnostic renders the same way a syntax error
// does: `line` is 1-based, `column` 0-based (matching ANTLR's token coordinates),
// and `width` is the caret run under the offending text (floored at 1 by the
// renderer). `message` is the annotation printed after the caret ("unknown ticker
// 'XYZ'"); `note` is an optional explanation line beneath the frame. `rule` names
// the rule that produced it, for grouping/filtering and debugging.
export type Diagnostic = {
	line: number;
	column: number;
	width: number;
	message: string;
	note?: string;
	rule: string;
	severity: Severity;
};

// What a rule is handed. `parsed` is the already-parsed tree (rules never re-parse)
// and `source` the original text (for any rule that wants to inspect a line). The
// optional `universe` is the investable ticker set: the caller loads it (it needs
// the resolver, i.e. possibly the network) and passes it in, so the framework
// itself stays free of data-access concerns. A rule that doesn't need it ignores
// it; a rule that does (unknown-ticker) returns nothing when it's absent.
export type ValidationContext = {
	parsed: Parsed;
	source: string;
	universe?: Set<string>;
};

// A single check. `validate` may be async so a rule can load an I/O-backed
// dependency before walking the (synchronous) tree — the same shape
// TickerDataCollector uses (await the universe, then visit). The Validator awaits
// each rule in turn. The interface is deliberately walk-agnostic: most rules
// extend ValidationVisitor to walk the tree, but a purely lexical rule (one that
// scans the raw token stream) satisfies this contract just as well.
export interface ValidationRule {
	name: string;
	validate(ctx: ValidationContext): Diagnostic[] | Promise<Diagnostic[]>;
}
