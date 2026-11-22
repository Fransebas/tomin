// Syntax highlighting for PortfolioScript, built on the real ANTLR lexer so the
// colours can never drift from the language the interpreter actually accepts.
//
// This is the framework-agnostic core of the CodeMirror extension: it turns
// source text into a flat list of `{ from, to, type }` spans. The extension
// (./extension.ts) maps each `type` to a CSS class; the theme (./theme.ts)
// colours those classes. Because we run `PortfolioScriptLexer`, the hard cases
// are already decided for us — the ticker-vs-identifier split, multi-line
// `/* */` comments, percentage literals, and the word-shaped operators
// (`of`, `and`, `or`, `xor`).
//
// Everything this feature needs lives under src/codemirror/; the only thing it
// reaches outside the folder is the generated lexer, which it treats as
// read-only input.

import { CharStream } from "antlr4";
import PortfolioScriptLexer from "../generated/PortfolioScriptLexer.js";

// The highlight categories a theme needs to style. Kept deliberately small and
// semantic rather than one-per-token, so themes stay simple.
export type HighlightTokenType =
	| "keyword" // if / else / for / each / in / end
	| "operatorKeyword" // word-shaped operators: of / and / or / xor
	| "operator" // + ++ ~ ~~ ^ - * / = == != > >= < <= %
	| "ticker" // ALL_CAPS symbols: VOO, AAPL, TEST_STOCK_A
	| "variable" // identifiers (contain a lowercase letter)
	| "number" // numeric + percentage literals
	| "string" // "double-quoted" string literals
	| "constant" // ALL% and other percentage constants
	| "punctuation" // ( ) { } [ ] , : . $ _
	| "comment"; // // line and /* block */ comments

// One highlighted span. `from`/`to` are 0-based character offsets into the
// source, `to` exclusive — the half-open convention CodeMirror expects, so the
// extension can hand them straight to a decoration.
export type HighlightSpan = {
	from: number;
	to: number;
	type: HighlightTokenType;
};

const L = PortfolioScriptLexer;

// Token type (the integer the lexer emits) -> highlight category. The inline
// literal operators (`+`, `of`, `and`, …) are ANTLR's auto-numbered T__n
// tokens; the named ones come from the grammar's lexer rules. Anything absent
// here (WS, NEWLINE, EOF) produces no span.
const TOKEN_TYPE_TO_CATEGORY: ReadonlyMap<number, HighlightTokenType> = new Map([
	// Keywords.
	[L.IF, "keyword"],
	[L.ELSE, "keyword"],
	[L.FOR, "keyword"],
	[L.EACH, "keyword"],
	[L.IN, "keyword"],
	[L.END, "keyword"],

	// Word-shaped operators (T__8='of', T__14='and', T__15='xor', T__16='or').
	[L.T__8, "operatorKeyword"],
	[L.T__14, "operatorKeyword"],
	[L.T__15, "operatorKeyword"],
	[L.T__16, "operatorKeyword"],

	// Symbolic operators: + ++ ~ ~~ ^ - * / > >= < <= !=
	[L.T__0, "operator"],
	[L.T__1, "operator"],
	[L.T__2, "operator"],
	[L.T__3, "operator"],
	[L.T__4, "operator"],
	[L.T__5, "operator"],
	[L.T__6, "operator"],
	[L.T__7, "operator"],
	[L.T__9, "operator"],
	[L.T__10, "operator"],
	[L.T__11, "operator"],
	[L.T__12, "operator"],
	[L.T__13, "operator"],
	[L.ASSIGN, "operator"],
	[L.EQQ, "operator"],
	[L.PERCENT, "operator"],

	// Literals.
	[L.NUMBER_LIT, "number"],
	[L.PERCENTAGE_LIT, "number"],
	[L.STRING_LIT, "string"],
	[L.PERCENTAGE_CONSTANT, "constant"],

	// Names.
	[L.TICKER, "ticker"],
	[L.IDENTIFIER, "variable"],

	// Punctuation / grouping.
	[L.L_PAREN, "punctuation"],
	[L.R_PAREN, "punctuation"],
	[L.L_CURLY, "punctuation"],
	[L.R_CURLY, "punctuation"],
	[L.L_BRACKET, "punctuation"],
	[L.R_BRACKET, "punctuation"],
	[L.COMMA, "punctuation"],
	[L.COLON, "punctuation"],
	[L.DOT, "punctuation"],
	[L.DOLLAR, "punctuation"],
	[L.UNDERSCORE, "punctuation"],

	// Comments (emitted on the HIDDEN channel, but still returned by the lexer).
	[L.LOCK_COMMENT, "comment"],
	[L.LINE_COMMENT, "comment"],
]);

// Lex `source` and return every highlightable token as a span, in document
// order. Lexer errors are swallowed: a half-typed script should still colour the
// part that lexed, never throw. Tokens with no category (whitespace, newlines)
// and zero-width tokens (EOF) are dropped.
export function highlightSpans(source: string): HighlightSpan[] {
	const lexer = new PortfolioScriptLexer(new CharStream(source));
	// We colour what we can; diagnostics are the compiler's job, not ours.
	lexer.removeErrorListeners();

	const spans: HighlightSpan[] = [];
	for (const token of lexer.getAllTokens()) {
		const type = TOKEN_TYPE_TO_CATEGORY.get(token.type);
		if (type === undefined) continue;
		// ANTLR `stop` is the inclusive index of the last char; make `to` exclusive.
		const from = token.start;
		const to = token.stop + 1;
		if (to <= from) continue;
		spans.push({ from, to, type });
	}
	return spans;
}
