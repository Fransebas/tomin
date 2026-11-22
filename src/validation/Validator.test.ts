import { describe, expect, it } from "vitest";
import type { ProgramContext } from "../generated/PortfolioScriptParser.js";
import { parse } from "../parse.js";
import { formatDiagnostics } from "./format.js";
import { createDefaultValidator } from "./Validator.js";
import { unknownTickerRule } from "./rules/unknownTickers.js";

// Parse a snippet (with the trailing newline the grammar wants), mirroring
// parseErrors.test.ts, and hand back just the tree — all a rule walks.
function treeOf(script: string): ProgramContext {
	return parse(script.endsWith("\n") ? script : script + "\n").tree;
}

// Validate `script` against an explicit investable universe. The rules never load
// the universe themselves; the caller supplies it (here a plain Set), baked into
// the Validator exactly as the CLI does it.
function validate(script: string, universe: string[]) {
	return createDefaultValidator({ universe: new Set(universe) }).run(
		treeOf(script),
	);
}

describe("unknownTickerRule", () => {
	it("flags a ticker absent from the universe, leaving known ones alone", async () => {
		const diagnostics = await validate("+ AAPL, 50%\n+ NOPE, 50%\n", ["AAPL"]);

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
		const diagnostics = await validate("+ FOO, 50%\n+ BAR, 50%\n", ["AAPL"]);
		expect(diagnostics.map((d) => d.message)).toEqual([
			"unknown ticker 'FOO'",
			"unknown ticker 'BAR'",
		]);
	});

	it("finds a ticker inside a nested expression, not just a bare holding", async () => {
		// The ticker hides in a `.metric` chain inside a call argument; a flat scan
		// of holdings would miss it, a tree walk doesn't.
		const diagnostics = await validate("x = (NOPE.revenue)\n", ["AAPL"]);
		expect(diagnostics.map((d) => d.message)).toEqual([
			"unknown ticker 'NOPE'",
		]);
	});

	it("reports nothing when every ticker is in the universe", async () => {
		expect(await validate("+ AAPL, 50%\n+ MSFT, 50%\n", ["AAPL", "MSFT"])).toEqual(
			[],
		);
	});

	it("reports nothing when the universe is absent (nothing to check against)", async () => {
		// No `universe` in the deps at all — the rule has nothing to check against.
		expect(unknownTickerRule.validate({ tree: treeOf("+ NOPE, 50%\n") })).toEqual(
			[],
		);
	});
});

describe("formatDiagnostics", () => {
	it("draws a caret frame under the offending symbol", async () => {
		const source = "+ AAPL, 50%\n+ NOPE, 50%\n";
		const diagnostics = await validate(source, ["AAPL"]);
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
