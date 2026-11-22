// Human-readable rendering of the syntax errors `parse` collects. A pure
// formatting layer — it takes a ParseError plus the original source and produces
// the prose a script author actually wants to read, with a caret pointing at the
// offending token and, where we can tell, a concrete suggestion. No ANTLR types
// cross this boundary: parse.ts has already distilled every error into the bare
// labels we humanize here.

import type { ParseError, TickerRef } from "./parse.js";

// How an offending/expected token type reads in prose. Keyed by the symbolic
// names parse.ts emits for the token *classes* (the ones with no fixed text);
// literal tokens ("+", ":") aren't here — they're shown quoted as themselves.
const TOKEN_PHRASES: Record<string, string> = {
	NEWLINE: "the end of the line",
	EOF: "the end of the file",
	TICKER: "a ticker symbol",
	IDENTIFIER: "a name",
	NUMBER_LIT: "a number",
	PERCENTAGE_LIT: "a percentage",
	STRING_LIT: "a text string",
	PERCENTAGE_CONSTANT: "ALL%",
};

// A noun for the offending token, used *without* a leading article so it slots
// into "unexpected <noun>". Paired with the token's source text below.
const FOUND_NOUNS: Record<string, string> = {
	NUMBER_LIT: "number",
	PERCENTAGE_LIT: "percentage",
	STRING_LIT: "text",
	TICKER: "ticker symbol",
	IDENTIFIER: "name",
};

// Render one expected-token label for prose: a class token through TOKEN_PHRASES,
// anything else (a literal operator/keyword) quoted as itself.
function phraseForExpected(label: string): string {
	return TOKEN_PHRASES[label] ?? `'${label}'`;
}

// "A", or "A or B", or "A, B or C" — the natural-language join for the expected
// set. Duplicates are dropped (several intervals can name the same token) and the
// order parse.ts collected them in is preserved.
function joinExpected(labels: string[]): string {
	const phrases = [...new Set(labels.map(phraseForExpected))];
	if (phrases.length === 0) return "";
	if (phrases.length === 1) return phrases[0];
	const head = phrases.slice(0, -1);
	const last = phrases[phrases.length - 1];
	return `${head.join(", ")} or ${last}`;
}

// Describe what the parser actually found, e.g. `number '30'`, `ticker symbol
// 'AAPL'`, or just `the end of the line` for the token classes that have no
// meaningful text. Slots into "unexpected <this>".
function describeFound(error: ParseError): string {
	const type = error.offendingType;
	if (type === "NEWLINE") return "end of line";
	if (type === "EOF" || error.offendingText === "<EOF>") {
		return "end of file";
	}
	const noun = type ? FOUND_NOUNS[type] : undefined;
	if (noun) return `${noun} '${error.offendingText}'`;
	// An operator or keyword literal: its own text already says everything.
	return `'${error.offendingText}'`;
}

// The explanation line that sits under the frame. The caret annotation already
// names what was found ("unexpected number '30'"), so this only adds what *would*
// have fit — "Expected the end of the line." When there's no expected set to
// report, there's nothing to add here (the caret said it all); the one exception
// is a lexer error we couldn't structure, where ANTLR's raw message is the only
// thing we have. Returns "" when there's nothing to append.
function explain(error: ParseError): string {
	const expected = joinExpected(error.expected);
	if (expected) return `Expected ${expected}.`;
	if (!error.offendingText) return error.message;
	return "";
}

// Targeted, high-confidence suggestions for the mistakes that actually recur.
// Each rule inspects the error and the source line it lands on; the first to
// match wins, and a miss just means no hint (the explanation above still stands).
function hintFor(error: ParseError, sourceLine: string): string | null {
	// A line that opens with a bare ticker and then carries more — the classic
	// `AAPL 30`. A holding needs an allocation operator and a comma before its
	// weight; a lone ticker is only ever an expression on its own.
	const tickerHead = /^\s*([A-Z][A-Z0-9_]*)\s+\S/.exec(sourceLine);
	if (tickerHead && error.expected.includes("NEWLINE")) {
		const ticker = tickerHead[1];
		return (
			`A line can't begin with a bare ticker followed by more. To weight ${ticker} ` +
			`as a holding, lead with an allocation operator and a comma: \`+ ${ticker}, 30%\` ` +
			"(`+`/`++` add, `~`/`~~` remove)."
		);
	}

	// More '(' than ')' on the line points at a parenthesis that never closes —
	// a common cause of the otherwise-opaque "no viable alternative" at line end.
	const opens = (sourceLine.match(/\(/g) ?? []).length;
	const closes = (sourceLine.match(/\)/g) ?? []).length;
	if (opens > closes && (error.offendingType === "NEWLINE" || error.offendingType === "EOF")) {
		return "A '(' on this line is never closed — add the matching ')'.";
	}

	return null;
}

// A gutter-numbered source frame with a caret run under the offending token:
//
//     2 | AAPL 30
//       |      ^^ <annotation>
//
// Shared by the syntax-error and unknown-ticker renderers so both point a caret
// the same way; only the annotation after it differs. `column` is 0-based and
// clamped into the line so a caret for an end-of-line token doesn't run off into
// empty space; `caretWidth` is floored at 1.
function sourceFrame(
	sourceLine: string,
	line: number,
	column: number,
	caretWidth: number,
	annotation: string,
): string {
	const lineNo = String(line);
	const gutter = " ".repeat(lineNo.length);
	const col = Math.min(column, sourceLine.length);
	const caret = " ".repeat(col) + "^".repeat(Math.max(1, caretWidth));
	return [
		`  ${lineNo} | ${sourceLine}`,
		`  ${gutter} | ${caret} ${annotation}`,
	].join("\n");
}

// The syntax-error frame: a caret under the offending token, annotated with what
// was found. The caret width tracks the token's text; a newline/EOF token has no
// width on the line, so it points at a single column at/after the line's end.
function renderFrame(error: ParseError, sourceLine: string): string {
	const caretWidth =
		error.offendingType === "NEWLINE" || error.offendingType === "EOF"
			? 1
			: error.offendingText.length;
	return sourceFrame(
		sourceLine,
		error.line,
		error.column,
		caretWidth,
		`unexpected ${describeFound(error)}`,
	);
}

// Render one error as its full multi-line block: location header, source frame,
// explanation, and a hint when one applies. `fileName` is optional — it only
// dresses up the header (`file:line:col` vs bare `line:col`).
export function formatParseError(
	error: ParseError,
	source: string,
	fileName?: string,
): string {
	const lines = source.split("\n");
	// error.line is 1-based; an out-of-range line (shouldn't happen) degrades to
	// an empty frame rather than throwing.
	const sourceLine = lines[error.line - 1] ?? "";
	const where = fileName
		? `${fileName}:${error.line}:${error.column + 1}`
		: `${error.line}:${error.column + 1}`;

	const parts = [where, renderFrame(error, sourceLine)];
	const explanation = explain(error);
	if (explanation) parts.push(`  ${explanation}`);
	const hint = hintFor(error, sourceLine);
	if (hint) parts.push(`  hint: ${hint}`);
	return parts.join("\n");
}

// Render every error for a script into one string: a count header followed by a
// blank-line-separated block per error. Returns "" when there are no errors so a
// caller can treat the empty string as "nothing to report".
export function formatParseErrors(
	errors: ParseError[],
	source: string,
	fileName?: string,
): string {
	if (errors.length === 0) return "";
	const header = `${errors.length} syntax error${errors.length === 1 ? "" : "s"}${
		fileName ? ` in ${fileName}` : ""
	}:`;
	const blocks = errors.map((e) => formatParseError(e, source, fileName));
	return [header, "", ...interleaveBlank(blocks)].join("\n");
}

// Render every unknown-ticker reference into one string, mirroring
// formatParseErrors: a count header followed by a blank-line-separated frame per
// reference, each pointing a caret at the symbol and noting it isn't in the
// universe. These are semantic errors (the script parsed fine) surfaced by the
// `validate` command, which — unlike `compile` — loads the ticker universe.
// Returns "" when there's nothing to report.
export function formatUnknownTickers(
	tickers: TickerRef[],
	source: string,
	fileName?: string,
): string {
	if (tickers.length === 0) return "";
	const lines = source.split("\n");
	const header = `${tickers.length} unknown ticker${
		tickers.length === 1 ? "" : "s"
	}${fileName ? ` in ${fileName}` : ""}:`;
	const blocks = tickers.map((t) => {
		const where = fileName
			? `${fileName}:${t.line}:${t.column + 1}`
			: `${t.line}:${t.column + 1}`;
		const sourceLine = lines[t.line - 1] ?? "";
		const frame = sourceFrame(
			sourceLine,
			t.line,
			t.column,
			t.symbol.length,
			`unknown ticker '${t.symbol}'`,
		);
		const note = `  '${t.symbol}' isn't in the ticker universe — check the symbol, or fetch/seed it into the cache first.`;
		return [where, frame, note].join("\n");
	});
	return [header, "", ...interleaveBlank(blocks)].join("\n");
}

// Join blocks with a blank line between them (but not a trailing one).
function interleaveBlank(blocks: string[]): string[] {
	const out: string[] = [];
	blocks.forEach((block, i) => {
		if (i > 0) out.push("");
		out.push(block);
	});
	return out;
}
