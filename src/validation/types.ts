// The vocabulary shared by every validation rule. A rule turns a parsed script
// into a list of Diagnostics; the Validator runs the rules and the CLI renders
// what they find. A rule receives a context and hands back findings, nothing more
// — it never touches the resolver itself (the Validator derives what rules need
// and passes it down), so a rule stays testable with a plain context.

import type { ProgramContext } from "../generated/PortfolioScriptParser.js";
import type { ParseError } from "../parse.js";
import type { TickerResolver } from "../TickerResolver/TickerResolver.js";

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

// What a rule is handed: just the parse tree to walk. Deliberately minimal and
// general — no rule-specific data (a universe, a metric table) ever leaks in here.
// A rule that needs such data derives it from the resolver it was built with (see
// ValidationRuleFactory), keeping that concept private to the one rule that cares.
// `source` is absent too: it's a rendering concern (formatDiagnostics takes it).
export type ValidationContext = {
	tree: ProgramContext;
};

// A single check. `validate` may be async so a rule can load what it needs before
// walking the (synchronous) tree. The Validator awaits each rule in turn. The
// interface is walk-agnostic: most rules extend ValidationVisitor to walk the tree,
// but a purely lexical rule (scanning the raw token stream) satisfies it too.
export interface ValidationRule {
	name: string;
	validate(ctx: ValidationContext): Diagnostic[] | Promise<Diagnostic[]>;
}

// How a rule is built. The Validator holds one resolver and hands it to each rule
// factory, so a rule closes over exactly the data access it needs and derives its
// own facts (the unknown-ticker rule turns it into the ticker universe; a purely
// syntactic rule ignores it). This is the seam that keeps rule-specific concepts
// out of the shared context — they live inside the rule, behind this factory.
export type ValidationRuleFactory = (resolver: TickerResolver) => ValidationRule;

// The outcome of a full validate pass: the syntax errors from the parse gate plus
// the rule diagnostics (only computed when syntax is clean — a tree built through
// error recovery isn't worth checking). `ok` is true only when both are empty.
// Mirrors parse.ts's CompileResult, extended with the semantic layer.
export type ValidateResult = {
	ok: boolean;
	errors: ParseError[];
	diagnostics: Diagnostic[];
};
