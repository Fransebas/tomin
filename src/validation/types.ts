// The vocabulary shared by every validation rule. A rule turns a parsed script
// into a list of Diagnostics; the Validator runs the rules and the CLI renders
// what they find. Deliberately decoupled from ANTLR and from the resolver: a rule
// receives a context and hands back findings, nothing more.

import type { ProgramContext } from "../generated/PortfolioScriptParser.js";
import type { ParseError } from "../parse.js";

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

// The resolved backdrop a Validator runs against: dependencies loaded once and
// shared by every rule, baked into the Validator at construction the way the
// Interpreter holds its resolver (not passed per-run). A bundle rather than named
// params on purpose — rules have heterogeneous needs (unknown-ticker wants the
// universe; a loop-control rule wants nothing), so a new rule's dependency is a new
// field here, never a change to `run`'s or the constructor's signature.
//
// `universe` is the investable ticker set: the caller loads it (it needs the
// resolver, i.e. possibly the network) and passes it in, keeping the framework free
// of data-access concerns. A rule that doesn't need it ignores it; a rule that does
// (unknown-ticker) reports nothing when it's absent.
export type ValidationDeps = {
	universe?: Set<string>;
};

// What a rule is handed: the parse tree to walk plus the shared deps. Mirrors the
// Interpreter, whose `interpret(tree)` likewise takes only the tree — the standing
// dependencies live on the instance. `source` is deliberately absent: it's a
// rendering concern (formatDiagnostics takes it), not something a rule's logic needs.
export type ValidationContext = ValidationDeps & {
	tree: ProgramContext;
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

// The outcome of a full validate pass: the syntax errors from the parse gate plus
// the rule diagnostics (only computed when syntax is clean — a tree built through
// error recovery isn't worth checking). `ok` is true only when both are empty.
// Mirrors parse.ts's CompileResult, extended with the semantic layer.
export type ValidateResult = {
	ok: boolean;
	errors: ParseError[];
	diagnostics: Diagnostic[];
};
