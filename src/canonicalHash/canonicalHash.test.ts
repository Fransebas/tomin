import { describe, expect, it } from "vitest";
import { canonicalHash, canonicalTokens } from "./canonicalHash.js";

// Just the digest, for the identity assertions below.
const hashOf = (script: string) => canonicalHash(script).hash;

describe("canonicalHash", () => {
	const base = "+ TEST_STOCK_A, 50%\n+ TEST_STOCK_B, 50%\n";

	it("is stable: the same script hashes the same", () => {
		expect(hashOf(base)).toBe(hashOf(base));
	});

	it("is a 64-char hex SHA-256 digest", () => {
		expect(hashOf(base)).toMatch(/^[0-9a-f]{64}$/);
	});

	it("returns the tokens the digest was taken over", () => {
		const result = canonicalHash(base);
		expect(result.tokens).toEqual(canonicalTokens(base));
	});

	it("ignores a line comment", () => {
		const withComment =
			"// pick two stocks\n+ TEST_STOCK_A, 50%\n+ TEST_STOCK_B, 50% // half each\n";
		expect(hashOf(withComment)).toBe(hashOf(base));
	});

	it("ignores a block comment", () => {
		const withComment =
			"+ TEST_STOCK_A, 50%\n/* rebalance later */\n+ TEST_STOCK_B, 50%\n";
		expect(hashOf(withComment)).toBe(hashOf(base));
	});

	it("ignores indentation and intra-line spacing", () => {
		const reindented = "+   TEST_STOCK_A,50%\n\t+ TEST_STOCK_B ,  50%\n";
		expect(hashOf(reindented)).toBe(hashOf(base));
	});

	it("ignores blank lines and a trailing newline", () => {
		const reformatted =
			"\n\n+ TEST_STOCK_A, 50%\n\n\n+ TEST_STOCK_B, 50%\n\n";
		const noTrailing = "+ TEST_STOCK_A, 50%\n+ TEST_STOCK_B, 50%";
		expect(hashOf(reformatted)).toBe(hashOf(base));
		expect(hashOf(noTrailing)).toBe(hashOf(base));
	});

	it("changes when a ticker changes", () => {
		const edited = "+ TEST_STOCK_A, 50%\n+ TEST_STOCK_C, 50%\n";
		expect(hashOf(edited)).not.toBe(hashOf(base));
	});

	it("changes when a weight changes", () => {
		const edited = "+ TEST_STOCK_A, 60%\n+ TEST_STOCK_B, 40%\n";
		expect(hashOf(edited)).not.toBe(hashOf(base));
	});

	it("emits TYPE:text labels with a single NEWLINE between statements", () => {
		const tokens = canonicalTokens(base);
		// Two statements, so exactly one separating NEWLINE, and the edges are trimmed.
		expect(tokens.filter((t) => t === "NEWLINE")).toEqual(["NEWLINE"]);
		expect(tokens).toContain("TICKER:TEST_STOCK_A");
		expect(tokens).toContain("PERCENTAGE_LIT:50%");
		// Every non-NEWLINE label is a `TYPE:text` tag.
		expect(tokens.every((t) => t === "NEWLINE" || t.includes(":"))).toBe(true);
	});
});
