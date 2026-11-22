import {
	CharStream,
	CommonTokenStream,
	ErrorListener,
	type Recognizer,
	ParserRuleContext,
	Token,
} from "antlr4";
import PortfolioScriptLexer from "./generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "./generated/PortfolioScriptParser.js";
import { ProgramContext } from "./generated/PortfolioScriptParser.js";

export type Parsed = {
	tree: ProgramContext;
	lexer: PortfolioScriptLexer;
	parser: PortfolioScriptParser;
	tokens: CommonTokenStream;
	// Every syntax error hit while parsing, in source order. Empty on a clean
	// parse. Callers that want a usable tree should check this is empty first — a
	// tree built through error recovery is only as trustworthy as this list is.
	errors: ParseError[];
};

// One lexer/parser syntax error. `line` is 1-based and `column` 0-based, matching
// what ANTLR reports. Beyond ANTLR's own `message` we capture the structured bits
// needed to build a human-readable explanation (see parseErrors.ts): what token
// was actually found and what the parser would have accepted there instead.
export type ParseError = {
	line: number;
	column: number;
	// ANTLR's raw message, e.g. "extraneous input '30' expecting NEWLINE". Kept
	// for --json consumers and as a fallback when no friendly phrasing applies.
	message: string;
	// The source text of the offending token ("30", "\n" for a newline, "<EOF>").
	offendingText: string;
	// The offending token's symbolic name (TICKER, NUMBER_LIT, NEWLINE, …), or
	// null for a lexer error / anonymous literal token.
	offendingType: string | null;
	// The tokens the parser would have accepted at this point, as bare labels:
	// the literal text for a literal token ("+", ":"), the symbolic name otherwise
	// ("NEWLINE", "TICKER"). Empty for a lexer error.
	expected: string[];
};

// The outcome of a dry compile: whether the script lexed + parsed cleanly, and
// every syntax error if it didn't. No parse tree is handed back — a `compile`
// only answers "would this run?", not "what does it mean?".
export type CompileResult = {
	ok: boolean;
	errors: ParseError[];
};

// Collects every syntax error into a list instead of ANTLR's default of writing
// to stderr and recovering, so a caller can report them itself. Default error
// recovery still runs, so one bad script yields every error in a single pass —
// each one captured here with the structured context parseErrors.ts needs.
// Generic is `unknown` so the one listener attaches to both the lexer
// (ErrorListener<number>) and the parser (ErrorListener<Token>); buildParseError
// narrows the recognizer/symbol back down.
class CollectingErrorListener extends ErrorListener<unknown> {
	constructor(private readonly errors: ParseError[]) {
		super();
	}

	override syntaxError(
		recognizer: Recognizer<unknown>,
		offendingSymbol: unknown,
		line: number,
		column: number,
		message: string,
		// ANTLR's RecognitionException; present for thrown mismatches, absent for
		// the single-token insert/delete recoveries ("missing"/"extraneous input").
		e?: unknown,
	): void {
		this.errors.push(
			buildParseError(recognizer, offendingSymbol, line, column, message, e),
		);
	}
}

// Distill one ANTLR syntax-error callback into a structured ParseError. The
// offending token and the expected-token set both come straight off the callback
// (the exception when thrown, else the recognizer's current expectation), so no
// parser internals leak past this file. Humanizing these into prose is
// parseErrors.ts's job — here we only extract.
function buildParseError(
	recognizer: Recognizer<unknown>,
	offendingSymbol: unknown,
	line: number,
	column: number,
	message: string,
	e?: unknown,
): ParseError {
	// A parser recognizer carries the token-name tables; a lexer error has neither
	// a useful offending token nor an expected set we can name, so both stay empty.
	const rec = recognizer as unknown as {
		literalNames?: (string | null)[];
		symbolicNames?: (string | null)[];
		getExpectedTokens?: () => IntervalSetLike;
	};
	const symbolicNames = rec.symbolicNames ?? [];
	// Parser errors carry a Token; a lexer error's symbol isn't one we can read.
	const token = offendingSymbol as Token | null;

	const offendingType =
		token != null && token.type >= 0
			? (symbolicNames[token.type] ?? null)
			: token?.type === Token.EOF
				? "EOF"
				: null;

	return {
		line,
		column,
		message,
		offendingText: token?.text ?? "",
		offendingType,
		expected: expectedLabels(rec, e),
	};
}

// Just the shape of antlr4's IntervalSet we touch: a list of [start, stop)
// half-open token-type ranges (stop is exclusive, confirmed against the runtime).
type IntervalSetLike = { intervals?: { start: number; stop: number }[] };

// The tokens accepted at the error point, as bare labels. Prefer the exception's
// expected set (what the parser wanted when it threw); fall back to the
// recognizer's current expectation for the recovery cases that carry no
// exception. Each token type becomes its literal text ("+") or, lacking one, its
// symbolic name ("NEWLINE"); EOF is spelled out since it has neither.
function expectedLabels(
	rec: {
		literalNames?: (string | null)[];
		symbolicNames?: (string | null)[];
		getExpectedTokens?: () => IntervalSetLike;
	},
	e?: unknown,
): string[] {
	const fromException = (e as { getExpectedTokens?: () => IntervalSetLike })
		?.getExpectedTokens;
	const set =
		typeof fromException === "function"
			? fromException.call(e)
			: rec.getExpectedTokens?.();
	if (!set?.intervals) return [];

	const literalNames = rec.literalNames ?? [];
	const symbolicNames = rec.symbolicNames ?? [];
	const labels: string[] = [];
	for (const { start, stop } of set.intervals) {
		for (let type = start; type < stop; type++) {
			if (type === Token.EOF) {
				labels.push("EOF");
				continue;
			}
			// literalNames entries arrive single-quoted ("'+'"); strip to bare text.
			const literal = literalNames[type];
			if (literal) labels.push(literal.replace(/^'|'$/g, ""));
			else {
				const symbolic = symbolicNames[type];
				if (symbolic) labels.push(symbolic);
			}
		}
	}
	return labels;
}

// Lex + parse a PortfolioScript source string into a program parse tree, with
// every syntax error collected onto `.errors` (ANTLR's default stderr printing is
// suppressed). Shared by the CLI, the playground and any test harness so they all
// agree on how a script becomes a tree — and on how its errors are reported.
export function parse(script: string): Parsed {
	const errors: ParseError[] = [];
	const listener = new CollectingErrorListener(errors);

	const chars = new CharStream(script);
	const lexer = new PortfolioScriptLexer(chars);
	lexer.removeErrorListeners();
	lexer.addErrorListener(listener);

	const tokens = new CommonTokenStream(lexer);
	const parser = new PortfolioScriptParser(tokens);
	parser.removeErrorListeners();
	parser.addErrorListener(listener);
	parser.buildParseTrees = true;
	const tree = parser.program();

	return { tree, lexer, parser, tokens, errors };
}

// Dry-compile a script: lex + parse it to surface any syntax errors without
// interpreting anything. Just `parse` viewed through the "would this run?" lens —
// it catches syntax, not semantics (an unknown ticker or bad metric only surfaces
// at run). The tree it built is discarded; only the error list matters here.
export function compile(script: string): CompileResult {
	const { errors } = parse(script);
	return { ok: errors.length === 0, errors };
}

// One ticker symbol as it appears in the source, with its position. `line` is
// 1-based and `column` 0-based, matching ANTLR's token coordinates (and ParseError).
export type TickerRef = {
	symbol: string;
	line: number;
	column: number;
};

// Every TICKER token in the script, in source order, with position. A TICKER is
// always a ticker reference — variables/function names lex as IDENTIFIER (they
// must carry a lowercase letter) — so scanning the token stream catches every
// ticker in every context (a bare holding, a `.metric` chain, a call argument)
// without walking the tree. Deliberately position-bearing so a caller can point
// a caret at an unknown symbol the way a syntax error does.
export function collectTickers(parsed: Parsed): TickerRef[] {
	parsed.tokens.fill();
	const refs: TickerRef[] = [];
	for (const token of parsed.tokens.tokens) {
		if (token.type === PortfolioScriptLexer.TICKER) {
			refs.push({
				symbol: token.text ?? "",
				line: token.line,
				column: token.column,
			});
		}
	}
	return refs;
}

// A flat, human-readable dump of the token stream (name: "text").
export function describeTokens(parsed: Parsed): string[] {
	parsed.tokens.fill();
	return parsed.tokens.tokens.map(
		(t: any) =>
			`${parsed.lexer.symbolicNames[t.type] ?? t.type}: ${JSON.stringify(t.text)}`,
	);
}

// The parse tree rendered as an s-expression, one top-level statement per line.
export function describeTree(parsed: Parsed): string[] {
	const lines: string[] = [];
	const tree = parsed.tree;
	for (let i = 0; i < tree.getChildCount(); i++) {
		const child = tree.getChild(i);
		if (child instanceof ParserRuleContext) {
			lines.push(child.toStringTree(null, parsed.parser));
		}
	}
	return lines;
}
