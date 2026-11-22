// The base class that makes a validation rule a tree walker. It mirrors the
// pattern TickerDataCollector already uses: extend the generated visitor, override
// only the nodes a rule cares about, and let the default visitChildren traversal
// reach everything else. Where that collector accumulates resolver keys, this
// accumulates Diagnostics.
//
// A rule subclass overrides e.g. visitAtom and calls `this.report(...)` when it
// finds a problem, then `this.visitChildren(ctx)` (or visits specific children) so
// descent continues. Nothing here is async — a rule that needs I/O loads it before
// constructing the visitor (the universe arrives via the constructor), then walks
// synchronously.

import { ParserRuleContext, type Token } from "antlr4";
import type { TerminalNode } from "antlr4";
import PortfolioScriptVisitor from "../generated/PortfolioScriptVisitor.js";
import type { Diagnostic, Severity } from "./types.js";

// A TerminalNode (ctx.TICKER(), etc.) or a bare Token — `report` reads a position
// off either. The generated accessors hand back TerminalNodes; a raw Token is
// accepted too for the odd rule that already holds one.
type Positioned = Token | TerminalNode;

// Pull the underlying Token out of a TerminalNode, or pass a Token through. A
// TerminalNode exposes its Token as `.symbol`; a Token exposes its own `.line`.
function tokenOf(node: Positioned): Token {
	return "symbol" in node ? (node as unknown as { symbol: Token }).symbol : (node as Token);
}

export abstract class ValidationVisitor extends PortfolioScriptVisitor<void> {
	// Findings accumulate here as the walk proceeds; `run` returns them.
	protected readonly diagnostics: Diagnostic[] = [];

	constructor(protected readonly rule: string) {
		super();
	}

	// Walk a tree and hand back everything reported. The one entry point a rule's
	// `validate` calls: `new SomeVisitor(...).run(ctx.parsed.tree)`.
	run(tree: ParserRuleContext): Diagnostic[] {
		this.visit(tree);
		return this.diagnostics;
	}

	// Record a finding anchored at `node`. The caret's position and width come from
	// the token (its column and the length of its text); `message` is the caret
	// annotation and `note` the optional line beneath. Severity defaults to "error".
	protected report(
		node: Positioned,
		message: string,
		opts: { note?: string; severity?: Severity } = {},
	): void {
		const token = tokenOf(node);
		this.diagnostics.push({
			line: token.line,
			column: token.column,
			width: Math.max(1, token.text?.length ?? 1),
			message,
			note: opts.note,
			rule: this.rule,
			severity: opts.severity ?? "error",
		});
	}
}
