import { describe, expect, it } from "vitest";
import { parse, type Parsed } from "../parse.js";
import { formatDiagnostics } from "./format.js";
import { createDefaultValidator } from "./Validator.js";
import { unknownTickerRule } from "./rules/unknownTickers.js";
import type { ValidationContext } from "./types.js";

// Parse a snippet (with the trailing newline the grammar wants), mirroring
// parseErrors.test.ts, so tests run against a real tree rather than a fixture.
function parsed(script: string): Parsed {
	return parse(script.endsWith("\n") ? script : script + "\n");
}

// A context over `script` with an explicit investable universe. The rules never
// load the universe themselves; the caller supplies it, so here it's just a Set.
function ctxFor(script: string, universe: string[]): ValidationContext {
	const source = script.endsWith("\n") ? script : script + "\n";
	return { parsed: parse(source), source, universe: new Set(universe) };
}

describe("unknownTickerRule", () => {
	it("flags a ticker absent from the universe, leaving known ones alone", async () => {
		const ctx = ctxFor("+ AAPL, 50%\n+ NOPE, 50%\n", ["AAPL"]);
		const diagnostics = await createDefaultValidator().run(ctx);

		expect(diagnostics).toHaveLength(1);
		const [d] = diagnostics;
		expect(d.message).toBe("unknown ticker 'NOPE'");
		expect(d.rule).toBe("unknown-ticker");
		expect(d.severity).toBe("error");
		// `NOPE` sits on line 2 at column 2 (0-based), four characters wide — proving
		// the walker reads the position off the token, like the old token scan did.
		expect(d.line).toBe(2);
		expect(d.column).toBe(2);
		expect(d.width).toBe(4);
	});

	it("reports every unknown ticker a line names, in source order", async () => {
		const ctx = ctxFor("+ FOO, 50%\n+ BAR, 50%\n", ["AAPL"]);
		const diagnostics = await createDefaultValidator().run(ctx);
		expect(diagnostics.map((d) => d.message)).toEqual([
			"unknown ticker 'FOO'",
			"unknown ticker 'BAR'",
		]);
	});

	it("finds a ticker inside a nested expression, not just a bare holding", async () => {
		// The ticker hides in a `.metric` chain inside a call argument; a flat scan
		// of holdings would miss it, a tree walk doesn't.
		const ctx = ctxFor("x = (NOPE.revenue)\n", ["AAPL"]);
		const diagnostics = await createDefaultValidator().run(ctx);
		expect(diagnostics.map((d) => d.message)).toEqual([
			"unknown ticker 'NOPE'",
		]);
	});

	it("reports nothing when every ticker is in the universe", async () => {
		const ctx = ctxFor("+ AAPL, 50%\n+ MSFT, 50%\n", ["AAPL", "MSFT"]);
		expect(await createDefaultValidator().run(ctx)).toEqual([]);
	});

	it("reports nothing when the universe is absent (nothing to check against)", async () => {
		const ctx: ValidationContext = {
			parsed: parsed("+ NOPE, 50%\n"),
			source: "+ NOPE, 50%\n",
		};
		expect(unknownTickerRule.validate(ctx)).toEqual([]);
	});
});

describe("formatDiagnostics", () => {
	it("draws a caret frame under the offending symbol", async () => {
		const source = "+ AAPL, 50%\n+ NOPE, 50%\n";
		const diagnostics = await createDefaultValidator().run(
			ctxFor(source, ["AAPL"]),
		);
		const out = formatDiagnostics(diagnostics, source, "bad.ps");

		expect(out).toContain("1 problem in bad.ps:");
		expect(out).toContain("bad.ps:2:3");
		expect(out).toContain("2 | + NOPE, 50%");
		// caret under the four chars of NOPE (column 2), annotated with the message
		expect(out).toContain("|   ^^^^ unknown ticker 'NOPE'");
		expect(out).toContain("isn't in the ticker universe");
	});

	it("returns an empty string when there is nothing to report", () => {
		expect(formatDiagnostics([], "+ AAPL, 50%\n")).toBe("");
	});
});
