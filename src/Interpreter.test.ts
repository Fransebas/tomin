import { describe, it, expect } from "vitest";
import { CharStream, CommonTokenStream } from "antlr4";
import PortfolioScriptLexer from "./generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "./generated/PortfolioScriptParser.js";
import Interpreter from "./Interpreter.js";
import { Percentage } from "./models/Percentage.js";

function evaluate(script: string) {
    const chars = new CharStream(script);
    const lexer = new PortfolioScriptLexer(chars);
    const tokens = new CommonTokenStream(lexer);
    const parser = new PortfolioScriptParser(tokens);
    parser.buildParseTrees = true;
    const tree = parser.program();
    return new Interpreter().visit(tree);
}

describe("arithmetic", () => {
    it("adds two numbers", () => expect(evaluate("1 + 2")).toBe(3));
    it("subtracts two numbers", () => expect(evaluate("10 - 3")).toBe(7));
    it("multiplies two numbers", () => expect(evaluate("3 * 4")).toBe(12));
    it("divides two numbers", () => expect(evaluate("10 / 2")).toBe(5));
    it("respects parentheses", () => expect(evaluate("(1 + 6) * 7")).toBe(49));
    it("evaluates the last statement", () => expect(evaluate("1 + 1\n3 + 3")).toBe(6));
    it("unary minus in expression", () => expect(evaluate("(-5 + 6)")).toBe(1));
    it("unary minus in expression", () => expect(evaluate("-5 + 6")).toBe(1));
});

describe("string", () => {
    it("concatenates two strings", () => expect(evaluate('"hello" + " world"')).toBe("hello world"));
});

describe("percentage", () => {
    it("adds two percentages", () => expect(evaluate("30% + 20%")).toEqual(new Percentage(50)));
    it("subtracts two percentages", () => expect(evaluate("50% - 10%")).toEqual(new Percentage(40)));
    it("multiplies two percentages", () => expect(evaluate("50% * 2%")).toEqual(new Percentage(100)));
    it("divides two percentages", () => expect(evaluate("50% / 2%")).toEqual(new Percentage(25)));
});

describe("of operator", () => {
    it("computes percentage of a number", () => expect(evaluate("50% of 200")).toBe(100));
    it("computes 10% of 50", () => expect(evaluate("10% of 50")).toBe(5));
    it("0% of anything is 0", () => expect(evaluate("0% of 999")).toBe(0));
    it("100% of a number is the number itself", () => expect(evaluate("100% of 42")).toBe(42));
    it("over 100% scales beyond the value", () => expect(evaluate("200% of 50")).toBe(100));
    it("floating point percentage", () => expect(evaluate("33.33% of 100")).toBeCloseTo(33.33));
});

describe("floating point", () => {
    it("adds decimals", () => expect(evaluate("1.5 + 2.5")).toBe(4));
    it("multiplies decimals", () => expect(evaluate("1.5 * 4")).toBe(6));
    it("divides decimals", () => expect(evaluate("7.5 / 2.5")).toBe(3));
    it("0.1 + 0.2 floating point imprecision", () => expect(evaluate("0.1 + 0.2")).toBeCloseTo(0.3));
    it("leading-dot number literal", () => expect(evaluate(".5 + .5")).toBe(1));
});

describe("scientific notation", () => {
    it("parses 1e3", () => expect(evaluate("1e3")).toBe(1000));
    it("parses 2.5e2", () => expect(evaluate("2.5e2")).toBe(250));
    it("adds scientific notation numbers", () => expect(evaluate("1e2 + 1e2")).toBe(200));
});

describe("operator precedence", () => {
    it("multiplication before addition", () => expect(evaluate("2 + 3 * 4")).toBe(14));
    it("parentheses override precedence", () => expect(evaluate("(2 + 3) * 4")).toBe(20));
    it("left-to-right subtraction", () => expect(evaluate("10 - 2 - 3")).toBe(5));
    it("mixed precedence", () => expect(evaluate("2 * 3 + 4 * 5")).toBe(26));
});

describe("boundary values", () => {
    it("zero times anything is zero", () => expect(evaluate("0 * 999")).toBe(0));
    it("adding zero is identity", () => expect(evaluate("42 + 0")).toBe(42));
    it("dividing by zero gives Infinity", () => expect(evaluate("1 / 0")).toBe(Infinity));
    it("zero divided by zero gives NaN", () => expect(evaluate("0 / 0")).toBeNaN());
    it("large number multiplication", () => expect(evaluate("1000000 * 1000000")).toBe(1e12));
    it("negative result from subtraction", () => expect(evaluate("1 - 10")).toBe(-9));
});

describe("exponentiation", () => {
    it("squares a number", () => expect(evaluate("2 ^ 2")).toBe(4));
    it("cubes a number", () => expect(evaluate("3 ^ 3")).toBe(27));
    it("power of zero is one", () => expect(evaluate("99 ^ 0")).toBe(1));
    it("power of one is itself", () => expect(evaluate("7 ^ 1")).toBe(7));
    it("zero to any positive power is zero", () => expect(evaluate("0 ^ 5")).toBe(0));
    it("fractional exponent gives square root", () => expect(evaluate("9 ^ 0.5")).toBe(3));
    it("negative exponent gives reciprocal", () => expect(evaluate("2 ^ -1")).toBeCloseTo(0.5));
    it("chains with multiplication (precedence)", () => expect(evaluate("2 * 3 ^ 2")).toBe(18));
    it("throws on non-number operands", () => expect(() => evaluate("\"a\" ^ 2")).toThrow());
});

describe("nested expressions", () => {
    it("multiplies two sums", () => expect(evaluate("(1 + 2) * (3 + 4)")).toBe(21));
    it("divides product of nested groups", () => expect(evaluate("((2 + 3) * (4 - 1)) / (1 + 2)")).toBe(5));
    it("subtracts a deeply nested product", () => expect(evaluate("10 - (2 * (3 + 1))")).toBe(2));
    it("percentage of a nested arithmetic result", () => expect(evaluate("50% of (10 * (2 + 8))")).toBe(50));
});

describe("right-associative exponentiation", () => {
    it("2^3^2 is 2^(3^2) = 512, not (2^3)^2 = 64", () => expect(evaluate("2^3^2")).toBe(512));
    it("2^2^3 is 2^(2^3) = 256, not (2^2)^3 = 64", () => expect(evaluate("2^2^3")).toBe(256));
});

describe("comparison operators", () => {
    it("1 < 2 is true",  () => expect(evaluate("1 < 2")).toBe(true));
    it("2 < 1 is false", () => expect(evaluate("2 < 1")).toBe(false));
    it("2 > 1 is true",  () => expect(evaluate("2 > 1")).toBe(true));
    it("1 > 2 is false", () => expect(evaluate("1 > 2")).toBe(false));
    it("2 >= 2 is true",  () => expect(evaluate("2 >= 2")).toBe(true));
    it("1 >= 2 is false", () => expect(evaluate("1 >= 2")).toBe(false));
    it("2 <= 2 is true",  () => expect(evaluate("2 <= 2")).toBe(true));
    it("3 <= 2 is false", () => expect(evaluate("3 <= 2")).toBe(false));
    it('"b" > "a" is true',  () => expect(evaluate('"b" > "a"')).toBe(true));
    it('"a" < "b" is true',  () => expect(evaluate('"a" < "b"')).toBe(true));
    it('"a" >= "a" is true',  () => expect(evaluate('"a" >= "a"')).toBe(true));
    it("30% > 20% is true",  () => expect(evaluate("30% > 20%")).toBe(true));
    it("10% < 50% is true",  () => expect(evaluate("10% < 50%")).toBe(true));
    it("25% >= 25% is true",  () => expect(evaluate("25% >= 25%")).toBe(true));
    it("throws on mixed-type operands", () => expect(() => evaluate('1 < "a"')).toThrow());
});

describe("logic operators", () => {
    it("true and true is true",  () => expect(evaluate("1 < 2 and 3 < 4")).toBe(true));
    it("true and false is false", () => expect(evaluate("1 < 2 and 4 < 3")).toBe(false));
    it("false and true is false", () => expect(evaluate("2 < 1 and 3 < 4")).toBe(false));
    it("false and false is false", () => expect(evaluate("2 < 1 and 4 < 3")).toBe(false));

    it("true or true is true",   () => expect(evaluate("1 < 2 or 3 < 4")).toBe(true));
    it("true or false is true",  () => expect(evaluate("1 < 2 or 4 < 3")).toBe(true));
    it("false or true is true",  () => expect(evaluate("2 < 1 or 3 < 4")).toBe(true));
    it("false or false is false", () => expect(evaluate("2 < 1 or 4 < 3")).toBe(false));

    it("true xor false is true",  () => expect(evaluate("1 < 2 xor 4 < 3")).toBe(true));
    it("false xor true is true",  () => expect(evaluate("2 < 1 xor 3 < 4")).toBe(true));
    it("true xor true is false",  () => expect(evaluate("1 < 2 xor 3 < 4")).toBe(false));
    it("false xor false is false", () => expect(evaluate("2 < 1 xor 4 < 3")).toBe(false));

    it("throws and on non-boolean", () => expect(() => evaluate("1 and 2")).toThrow());
    it("throws or on non-boolean",  () => expect(() => evaluate("1 or 2")).toThrow());
    it("throws xor on non-boolean", () => expect(() => evaluate("1 xor 2")).toThrow());
});

describe("logic operator precedence", () => {
    // Precedence: and > xor > or

    // `true or (false and false)` = true; if or>=and: `(true or false) and false` = false
    it("and binds tighter than or", () => expect(evaluate("1 < 2 or 2 < 1 and 2 < 1")).toBe(true));

    // `true xor (false and false)` = true; if xor>=and: `(true xor false) and false` = false
    it("and binds tighter than xor", () => expect(evaluate("1 < 2 xor 2 < 1 and 2 < 1")).toBe(true));

    // `(true xor true) or false` = false; if or>=xor: `true xor (true or false)` = false (same — use different case)
    // `false or (true xor true)` = false; if xor<=or: `(false or true) xor true` = false (same again)
    // Distinguishable case: `true or (false xor true)` = true; if or>=xor: `(true or false) xor true` = false
    it("xor binds tighter than or", () => expect(evaluate("1 < 2 or 2 < 1 xor 1 < 2")).toBe(true));
});

describe("equality", () => {
    it("1 == 1 is true",                 () => expect(evaluate("1 == 1")).toBe(true));
    it("1 == 2 is false",                () => expect(evaluate("1 == 2")).toBe(false));
    it("1 != 2 is true",                 () => expect(evaluate("1 != 2")).toBe(true));
    it("1 != 1 is false",                () => expect(evaluate("1 != 1")).toBe(false));
    it('"a" == "a" is true',             () => expect(evaluate('"a" == "a"')).toBe(true));
    it('"a" == "b" is false',            () => expect(evaluate('"a" == "b"')).toBe(false));
    it('"a" != "b" is true',             () => expect(evaluate('"a" != "b"')).toBe(true));
    it("50% == 50% is true",             () => expect(evaluate("50% == 50%")).toBe(true));
    it("50% == 40% is false",            () => expect(evaluate("50% == 40%")).toBe(false));
    it("50% != 40% is true",             () => expect(evaluate("50% != 40%")).toBe(true));
    it("50% != 50% is false",            () => expect(evaluate("50% != 50%")).toBe(false));
    it("mixed type: 1 == \"1\" is false",() => expect(evaluate('1 == "1"')).toBe(false));
    it("mixed type: 50% == 50 is false", () => expect(evaluate("50% == 50")).toBe(false));

    it("equality on arithmetic result: (1+2) == 3",           () => expect(evaluate("(1 + 2) == 3")).toBe(true));
    it("equality on percentage result: (10%+40%) == 50%",     () => expect(evaluate("(10% + 40%) == 50%")).toBe(true));
    it("equality on string concat: \"he\"+\"llo\" == \"hello\"", () => expect(evaluate('"he" + "llo" == "hello"')).toBe(true));

    it("chained: (1==1) and (2==2) and (3==3)",               () => expect(evaluate("1 == 1 and 2 == 2 and 3 == 3")).toBe(true));
    it("chained: (1==1) and (2==3) is false",                 () => expect(evaluate("1 == 1 and 2 == 3")).toBe(false));
    it("chained: (1==2) or (3==3)",                           () => expect(evaluate("1 == 2 or 3 == 3")).toBe(true));
    it("chained: arithmetic equality combined with logic",     () => expect(evaluate("(1 + 2) == 3 and (4 * 2) == 8")).toBe(true));
    it("chained: percentage equality combined with logic",     () => expect(evaluate("50% == 50% and 10% != 20%")).toBe(true));
    it("chained: mixed comparisons and equality",              () => expect(evaluate("1 < 2 and 3 == 3 and 4 > 2")).toBe(true));
});

describe("type errors", () => {
    it("throws when adding number to string", () => expect(() => evaluate("1 + \"hello\"")).toThrow());
    it("throws when adding percentage to number", () => expect(() => evaluate("50% + 5")).toThrow());
    it("throws when using 'of' with number on left", () => expect(() => evaluate("10 of 50")).toThrow());
    it("throws when subtracting string from number", () => expect(() => evaluate("5 - \"x\"")).toThrow());
});
