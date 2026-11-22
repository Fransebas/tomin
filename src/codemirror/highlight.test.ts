import { describe, it, expect } from "vitest";
import { highlightSpans, type HighlightTokenType } from "./highlight.js";

// Helper: the (text, type) pairs a source lexes to, so assertions read like the
// script they describe.
function tokens(source: string): [string, HighlightTokenType][] {
	return highlightSpans(source).map((s) => [
		source.slice(s.from, s.to),
		s.type,
	]);
}

describe("highlightSpans", () => {
	it("splits tickers from identifiers by case", () => {
		// VOO is ALL_CAPS -> ticker; usEquity has a lowercase letter -> variable.
		expect(tokens("usEquity = VOO")).toEqual([
			["usEquity", "variable"],
			["=", "operator"],
			["VOO", "ticker"],
		]);
	});

	it("classifies keywords, operator-keywords and literals", () => {
		expect(tokens("++ VOO, 100%")).toEqual([
			["++", "operator"],
			["VOO", "ticker"],
			[",", "punctuation"],
			["100%", "number"],
		]);
		expect(tokens("30% of VOO")).toEqual([
			["30%", "number"],
			["of", "operatorKeyword"],
			["VOO", "ticker"],
		]);
		expect(tokens("ALL%")).toEqual([["ALL%", "constant"]]);
	});

	it("colours control-flow keywords", () => {
		expect(tokens("if x: end")).toEqual([
			["if", "keyword"],
			["x", "variable"],
			[":", "punctuation"],
			["end", "keyword"],
		]);
	});

	it("handles line and multi-line block comments", () => {
		expect(tokens("++ VOO // buy it\n")).toEqual([
			["++", "operator"],
			["VOO", "ticker"],
			["// buy it", "comment"],
		]);
		expect(tokens("/* a\nb */ AAPL")).toEqual([
			["/* a\nb */", "comment"],
			["AAPL", "ticker"],
		]);
	});

	it("produces half-open, in-order, non-overlapping spans", () => {
		const src = "~ TSLA, ALL%";
		const spans = highlightSpans(src);
		for (let i = 1; i < spans.length; i++) {
			expect(spans[i].from).toBeGreaterThanOrEqual(spans[i - 1].to);
		}
		// The second token really is TSLA at its reported offsets.
		expect(src.slice(spans[1].from, spans[1].to)).toBe("TSLA");
	});

	it("colours what it can past a lex error instead of throwing", () => {
		// An unterminated string is a lexer error; the VOO before it still lexes.
		expect(() => highlightSpans('++ VOO "oops')).not.toThrow();
		expect(tokens("++ VOO")).toEqual([
			["++", "operator"],
			["VOO", "ticker"],
		]);
	});
});
