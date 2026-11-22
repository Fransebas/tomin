import { describe, it, expect } from "vitest";
import { CharStream, CommonTokenStream } from "antlr4";
import PortfolioScriptLexer from "./generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "./generated/PortfolioScriptParser.js";
import Interpreter from "./Interpreter.js";
import { Percentage } from "./models/Percentage.js";
import { createOfflineTickerResolver } from "./TickerResolver/createResolver.js";

async function evaluate(script: string) {
	const chars = new CharStream(script);
	const lexer = new PortfolioScriptLexer(chars);
	const tokens = new CommonTokenStream(lexer);
	const parser = new PortfolioScriptParser(tokens);
	parser.buildParseTrees = true;
	const tree = parser.program();
	const interpreter = await Interpreter.createWithHandle(
		await createOfflineTickerResolver(),
	);
	try {
		return await interpreter.visit(tree);
	} finally {
		interpreter.close();
	}
}

describe("arithmetic", () => {
	it("adds two numbers", async () => expect(await evaluate("1 + 2")).toBe(3));
	it("subtracts two numbers", async () => expect(await evaluate("10 - 3")).toBe(7));
	it("multiplies two numbers", async () => expect(await evaluate("3 * 4")).toBe(12));
	it("divides two numbers", async () => expect(await evaluate("10 / 2")).toBe(5));
	it("respects parentheses", async () => expect(await evaluate("(1 + 6) * 7")).toBe(49));
	it("evaluates the last statement", async () =>
		expect(await evaluate("1 + 1\n3 + 3")).toBe(6));
	it("unary minus in expression", async () => expect(await evaluate("(-5 + 6)")).toBe(1));
	it("unary minus in expression", async () => expect(await evaluate("-5 + 6")).toBe(1));
});

describe("string", () => {
	it("concatenates two strings", async () =>
		expect(await evaluate('"hello" + " world"')).toBe("hello world"));
});

describe("percentage", () => {
	it("adds two percentages", async () =>
		expect(await evaluate("30% + 20%")).toEqual(new Percentage(50)));
	it("subtracts two percentages", async () =>
		expect(await evaluate("50% - 10%")).toEqual(new Percentage(40)));
	it("multiplies two percentages", async () =>
		expect(await evaluate("50% * 2%")).toEqual(new Percentage(100)));
	it("divides two percentages", async () =>
		expect(await evaluate("50% / 2%")).toEqual(new Percentage(25)));
});

describe("of operator", () => {
	it("computes percentage of a number", async () =>
		expect(await evaluate("50% of 200")).toBe(100));
	it("computes 10% of 50", async () => expect(await evaluate("10% of 50")).toBe(5));
	it("0% of anything is 0", async () => expect(await evaluate("0% of 999")).toBe(0));
	it("100% of a number is the number itself", async () =>
		expect(await evaluate("100% of 42")).toBe(42));
	it("over 100% scales beyond the value", async () =>
		expect(await evaluate("200% of 50")).toBe(100));
	it("floating point percentage", async () =>
		expect(await evaluate("33.33% of 100")).toBeCloseTo(33.33));
});

describe("floating point", () => {
	it("adds decimals", async () => expect(await evaluate("1.5 + 2.5")).toBe(4));
	it("multiplies decimals", async () => expect(await evaluate("1.5 * 4")).toBe(6));
	it("divides decimals", async () => expect(await evaluate("7.5 / 2.5")).toBe(3));
	it("0.1 + 0.2 floating point imprecision", async () =>
		expect(await evaluate("0.1 + 0.2")).toBeCloseTo(0.3));
	it("leading-dot number literal", async () => expect(await evaluate(".5 + .5")).toBe(1));
});

describe("scientific notation", () => {
	it("parses 1e3", async () => expect(await evaluate("1e3")).toBe(1000));
	it("parses 2.5e2", async () => expect(await evaluate("2.5e2")).toBe(250));
	it("adds scientific notation numbers", async () =>
		expect(await evaluate("1e2 + 1e2")).toBe(200));
});

describe("operator precedence", () => {
	it("multiplication before addition", async () =>
		expect(await evaluate("2 + 3 * 4")).toBe(14));
	it("parentheses override precedence", async () =>
		expect(await evaluate("(2 + 3) * 4")).toBe(20));
	it("left-to-right subtraction", async () =>
		expect(await evaluate("10 - 2 - 3")).toBe(5));
	it("mixed precedence", async () => expect(await evaluate("2 * 3 + 4 * 5")).toBe(26));
});

describe("boundary values", () => {
	it("zero times anything is zero", async () =>
		expect(await evaluate("0 * 999")).toBe(0));
	it("adding zero is identity", async () => expect(await evaluate("42 + 0")).toBe(42));
	it("dividing by zero gives Infinity", async () =>
		expect(await evaluate("1 / 0")).toBe(Infinity));
	it("zero divided by zero gives NaN", async () =>
		expect(await evaluate("0 / 0")).toBeNaN());
	it("large number multiplication", async () =>
		expect(await evaluate("1000000 * 1000000")).toBe(1e12));
	it("negative result from subtraction", async () =>
		expect(await evaluate("1 - 10")).toBe(-9));
});

describe("exponentiation", () => {
	it("squares a number", async () => expect(await evaluate("2 ^ 2")).toBe(4));
	it("cubes a number", async () => expect(await evaluate("3 ^ 3")).toBe(27));
	it("power of zero is one", async () => expect(await evaluate("99 ^ 0")).toBe(1));
	it("power of one is itself", async () => expect(await evaluate("7 ^ 1")).toBe(7));
	it("zero to any positive power is zero", async () =>
		expect(await evaluate("0 ^ 5")).toBe(0));
	it("fractional exponent gives square root", async () =>
		expect(await evaluate("9 ^ 0.5")).toBe(3));
	it("negative exponent gives reciprocal", async () =>
		expect(await evaluate("2 ^ -1")).toBeCloseTo(0.5));
	it("chains with multiplication (precedence)", async () =>
		expect(await evaluate("2 * 3 ^ 2")).toBe(18));
	it("throws on non-number operands", async () =>
		await expect(evaluate('"a" ^ 2')).rejects.toThrow());
});

describe("nested expressions", () => {
	it("multiplies two sums", async () =>
		expect(await evaluate("(1 + 2) * (3 + 4)")).toBe(21));
	it("divides product of nested groups", async () =>
		expect(await evaluate("((2 + 3) * (4 - 1)) / (1 + 2)")).toBe(5));
	it("subtracts a deeply nested product", async () =>
		expect(await evaluate("10 - (2 * (3 + 1))")).toBe(2));
	it("percentage of a nested arithmetic result", async () =>
		expect(await evaluate("50% of (10 * (2 + 8))")).toBe(50));
});

describe("right-associative exponentiation", () => {
	it("2^3^2 is 2^(3^2) = 512, not (2^3)^2 = 64", async () =>
		expect(await evaluate("2^3^2")).toBe(512));
	it("2^2^3 is 2^(2^3) = 256, not (2^2)^3 = 64", async () =>
		expect(await evaluate("2^2^3")).toBe(256));
});

describe("comparison operators", () => {
	it("1 < 2 is true", async () => expect(await evaluate("1 < 2")).toBe(true));
	it("2 < 1 is false", async () => expect(await evaluate("2 < 1")).toBe(false));
	it("2 > 1 is true", async () => expect(await evaluate("2 > 1")).toBe(true));
	it("1 > 2 is false", async () => expect(await evaluate("1 > 2")).toBe(false));
	it("2 >= 2 is true", async () => expect(await evaluate("2 >= 2")).toBe(true));
	it("1 >= 2 is false", async () => expect(await evaluate("1 >= 2")).toBe(false));
	it("2 <= 2 is true", async () => expect(await evaluate("2 <= 2")).toBe(true));
	it("3 <= 2 is false", async () => expect(await evaluate("3 <= 2")).toBe(false));
	it('"b" > "a" is true', async () => expect(await evaluate('"b" > "a"')).toBe(true));
	it('"a" < "b" is true', async () => expect(await evaluate('"a" < "b"')).toBe(true));
	it('"a" >= "a" is true', async () => expect(await evaluate('"a" >= "a"')).toBe(true));
	it("30% > 20% is true", async () => expect(await evaluate("30% > 20%")).toBe(true));
	it("10% < 50% is true", async () => expect(await evaluate("10% < 50%")).toBe(true));
	it("25% >= 25% is true", async () => expect(await evaluate("25% >= 25%")).toBe(true));
	it("throws on mixed-type operands", async () =>
		await expect(evaluate('1 < "a"')).rejects.toThrow());
});

describe("logic operators", () => {
	it("true and true is true", async () =>
		expect(await evaluate("1 < 2 and 3 < 4")).toBe(true));
	it("true and false is false", async () =>
		expect(await evaluate("1 < 2 and 4 < 3")).toBe(false));
	it("false and true is false", async () =>
		expect(await evaluate("2 < 1 and 3 < 4")).toBe(false));
	it("false and false is false", async () =>
		expect(await evaluate("2 < 1 and 4 < 3")).toBe(false));

	it("true or true is true", async () =>
		expect(await evaluate("1 < 2 or 3 < 4")).toBe(true));
	it("true or false is true", async () =>
		expect(await evaluate("1 < 2 or 4 < 3")).toBe(true));
	it("false or true is true", async () =>
		expect(await evaluate("2 < 1 or 3 < 4")).toBe(true));
	it("false or false is false", async () =>
		expect(await evaluate("2 < 1 or 4 < 3")).toBe(false));

	it("true xor false is true", async () =>
		expect(await evaluate("1 < 2 xor 4 < 3")).toBe(true));
	it("false xor true is true", async () =>
		expect(await evaluate("2 < 1 xor 3 < 4")).toBe(true));
	it("true xor true is false", async () =>
		expect(await evaluate("1 < 2 xor 3 < 4")).toBe(false));
	it("false xor false is false", async () =>
		expect(await evaluate("2 < 1 xor 4 < 3")).toBe(false));

	it("throws and on non-boolean", async () =>
		await expect(evaluate("1 and 2")).rejects.toThrow());
	it("throws or on non-boolean", async () =>
		await expect(evaluate("1 or 2")).rejects.toThrow());
	it("throws xor on non-boolean", async () =>
		await expect(evaluate("1 xor 2")).rejects.toThrow());
});

describe("logic operator precedence", () => {
	// Precedence: and > xor > or

	// `true or (false and false)` = true; if or>=and: `(true or false) and false` = false
	it("and binds tighter than or", async () =>
		expect(await evaluate("1 < 2 or 2 < 1 and 2 < 1")).toBe(true));

	// `true xor (false and false)` = true; if xor>=and: `(true xor false) and false` = false
	it("and binds tighter than xor", async () =>
		expect(await evaluate("1 < 2 xor 2 < 1 and 2 < 1")).toBe(true));

	// `(true xor true) or false` = false; if or>=xor: `true xor (true or false)` = false (same — use different case)
	// `false or (true xor true)` = false; if xor<=or: `(false or true) xor true` = false (same again)
	// Distinguishable case: `true or (false xor true)` = true; if or>=xor: `(true or false) xor true` = false
	it("xor binds tighter than or", async () =>
		expect(await evaluate("1 < 2 or 2 < 1 xor 1 < 2")).toBe(true));
});

describe("equality", () => {
	it("1 == 1 is true", async () => expect(await evaluate("1 == 1")).toBe(true));
	it("1 == 2 is false", async () => expect(await evaluate("1 == 2")).toBe(false));
	it("1 != 2 is true", async () => expect(await evaluate("1 != 2")).toBe(true));
	it("1 != 1 is false", async () => expect(await evaluate("1 != 1")).toBe(false));
	it('"a" == "a" is true', async () => expect(await evaluate('"a" == "a"')).toBe(true));
	it('"a" == "b" is false', async () => expect(await evaluate('"a" == "b"')).toBe(false));
	it('"a" != "b" is true', async () => expect(await evaluate('"a" != "b"')).toBe(true));
	it("50% == 50% is true", async () => expect(await evaluate("50% == 50%")).toBe(true));
	it("50% == 40% is false", async () => expect(await evaluate("50% == 40%")).toBe(false));
	it("50% != 40% is true", async () => expect(await evaluate("50% != 40%")).toBe(true));
	it("50% != 50% is false", async () => expect(await evaluate("50% != 50%")).toBe(false));
	it('mixed type: 1 == "1" is false', async () =>
		expect(await evaluate('1 == "1"')).toBe(false));
	it("mixed type: 50% == 50 is false", async () =>
		expect(await evaluate("50% == 50")).toBe(false));

	it("equality on arithmetic result: (1+2) == 3", async () =>
		expect(await evaluate("(1 + 2) == 3")).toBe(true));
	it("equality on percentage result: (10%+40%) == 50%", async () =>
		expect(await evaluate("(10% + 40%) == 50%")).toBe(true));
	it('equality on string concat: "he"+"llo" == "hello"', async () =>
		expect(await evaluate('"he" + "llo" == "hello"')).toBe(true));

	it("chained: (1==1) and (2==2) and (3==3)", async () =>
		expect(await evaluate("1 == 1 and 2 == 2 and 3 == 3")).toBe(true));
	it("chained: (1==1) and (2==3) is false", async () =>
		expect(await evaluate("1 == 1 and 2 == 3")).toBe(false));
	it("chained: (1==2) or (3==3)", async () =>
		expect(await evaluate("1 == 2 or 3 == 3")).toBe(true));
	it("chained: arithmetic equality combined with logic", async () =>
		expect(await evaluate("(1 + 2) == 3 and (4 * 2) == 8")).toBe(true));
	it("chained: percentage equality combined with logic", async () =>
		expect(await evaluate("50% == 50% and 10% != 20%")).toBe(true));
	it("chained: mixed comparisons and equality", async () =>
		expect(await evaluate("1 < 2 and 3 == 3 and 4 > 2")).toBe(true));
});

describe("type errors", () => {
	it("throws when adding number to string", async () =>
		await expect(evaluate('1 + "hello"')).rejects.toThrow());
	it("throws when adding percentage to number", async () =>
		await expect(evaluate("50% + 5")).rejects.toThrow());
	it("throws when using 'of' with number on left", async () =>
		await expect(evaluate("10 of 50")).rejects.toThrow());
	it("throws when subtracting string from number", async () =>
		await expect(evaluate('5 - "x"')).rejects.toThrow());
});

describe("if / else if", () => {
	it("takes the if branch when its condition is true", async () =>
		expect(await evaluate('if 1 < 2:\n  "if"\nend')).toBe("if"));

	it("takes the first else if when the if is false", async () =>
		expect(
			await evaluate('if 1 > 2:\n  "if"\nelse if 1 < 2:\n  "e1"\nend'),
		).toBe("e1"));

	it("skips earlier else ifs and takes a later matching one", async () =>
		expect(
			await evaluate(
				'if 1 > 2:\n  "if"\nelse if 2 > 3:\n  "e1"\nelse if 1 < 2:\n  "e2"\nend',
			),
		).toBe("e2"));

	it("takes the first matching else if when several match", async () =>
		expect(
			await evaluate(
				'if 1 > 2:\n  "if"\nelse if 1 < 2:\n  "e1"\nelse if 1 < 3:\n  "e2"\nend',
			),
		).toBe("e1"));

	it("falls through to else when no else if matches", async () =>
		expect(
			await evaluate(
				'if 1 > 2:\n  "if"\nelse if 2 > 3:\n  "e1"\nelse:\n  "else"\nend',
			),
		).toBe("else"));

	it("returns null when nothing matches and there is no else", async () =>
		expect(
			await evaluate('if 1 > 2:\n  "if"\nelse if 2 > 3:\n  "e1"\nend'),
		).toBe(null));

	it("throws when an else if condition is not a boolean", async () =>
		await expect(
			evaluate('if 1 > 2:\n  "if"\nelse if 5:\n  "e1"\nend'),
		).rejects.toThrow("must evaluate to a boolean"));
});
