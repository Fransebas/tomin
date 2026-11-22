import { describe, expect, it } from "vitest";
import { parse } from "./parse.js";
import { formatParseError, formatParseErrors } from "./parseErrors.js";

// Parse a snippet (with the trailing newline the grammar wants) and hand back the
// errors the collecting listener gathered, so a test can assert on real ANTLR
// output rather than hand-built ParseError fixtures.
function errorsFor(script: string) {
	return parse(script.endsWith("\n") ? script : script + "\n").errors;
}

describe("parse error capture", () => {
	it("collects structured context, not just a string", () => {
		const [err] = errorsFor("AAPL 30");
		expect(err.line).toBe(1);
		expect(err.offendingText).toBe("30");
		expect(err.offendingType).toBe("NUMBER_LIT");
		expect(err.expected).toContain("NEWLINE");
	});

	it("reports every error in one pass (default recovery stays on)", () => {
		expect(errorsFor("AAPL 30\nMSFT 20\n")).toHaveLength(2);
	});

	it("leaves a clean script with no errors", () => {
		expect(errorsFor("+ AAPL, 30%\n")).toHaveLength(0);
	});
});

describe("formatParseError", () => {
	it("draws a caret frame under the offending token", () => {
		const script = "AAPL 30\n";
		const [err] = errorsFor(script);
		const out = formatParseError(err, script, "wrong.ps");
		expect(out).toContain("wrong.ps:1:6");
		expect(out).toContain("1 | AAPL 30");
		// caret sits under column 6 (the "30"), two chars wide
		expect(out).toContain("|      ^^ unexpected number '30'");
		expect(out).toContain("Expected the end of the line.");
	});

	it("humanizes token classes instead of leaking NEWLINE etc.", () => {
		const script = "AAPL 30\n";
		const [err] = errorsFor(script);
		const out = formatParseError(err, script);
		expect(out).not.toContain("NEWLINE");
		expect(out).not.toContain("NUMBER_LIT");
	});

	it("suggests the allocation syntax when a ticker heads a line", () => {
		const script = "AAPL 30\n";
		const [err] = errorsFor(script);
		const out = formatParseError(err, script);
		expect(out).toContain("hint:");
		expect(out).toContain("+ AAPL, 30%");
	});

	it("flags an unclosed parenthesis", () => {
		const script = "(1 + 2\n";
		const [err] = errorsFor(script);
		const out = formatParseError(err, script);
		expect(out).toContain("unexpected end of line");
		expect(out).toContain("never closed");
	});
});

describe("formatParseErrors", () => {
	it("returns an empty string when there are no errors", () => {
		expect(formatParseErrors([], "+ AAPL, 30%\n")).toBe("");
	});

	it("headers the count and names the file", () => {
		const script = "AAPL 30\nMSFT 20\n";
		const out = formatParseErrors(errorsFor(script), script, "wrong.ps");
		expect(out).toContain("2 syntax errors in wrong.ps:");
	});
});
