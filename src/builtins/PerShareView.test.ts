import { describe, it, expect } from "vitest";
import { CharStream, CommonTokenStream } from "antlr4";
import PortfolioScriptLexer from "../generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "../generated/PortfolioScriptParser.js";
import Interpreter from "../Interpreter.js";
import { openNodePointCache } from "../TickerResolver/sqlite/engines/nodeSqliteCache.js";
import { TickerResolverImp } from "../TickerResolver/TickerResolver.js";
import { seedTestTickers } from "../TickerResolver/testFixtures.js";
import { isTickersQuery, type AllTickerMetricKey } from "../TickerResolver/models.js";
import type { TickerDataProvider } from "../TickerResolver/TickerDataProvider.js";
import type { Value } from "../models/Value.js";

// Interpret a script against a resolver backed by an in-memory cache pre-seeded
// with the synthetic test universe, so fundamentals reads resolve fully offline
// (the provider exists only to satisfy the universe query). Mirrors
// Portfolio.test.ts's evaluatePortfolio helper.
async function evaluate(script: string): Promise<Value> {
	const provider = {
		fetch: async (key: AllTickerMetricKey) => {
			if (isTickersQuery(key)) return [{ key, value: [] }];
			throw new Error(`test resolver: unexpected provider fetch for ${key}`);
		},
	} as unknown as TickerDataProvider;
	const { cache, flush, close } = await openNodePointCache();
	await seedTestTickers(cache);
	const handle = { resolver: new TickerResolverImp(provider, cache), flush, close };

	const chars = new CharStream(script.endsWith("\n") ? script : script + "\n");
	const lexer = new PortfolioScriptLexer(chars);
	const tokens = new CommonTokenStream(lexer);
	const parser = new PortfolioScriptParser(tokens);
	parser.buildParseTrees = true;
	const tree = parser.program();
	const interpreter = await Interpreter.createWithHandle(handle);
	try {
		return await interpreter.visit(tree);
	} finally {
		interpreter.close();
	}
}

// Fixtures: revenue = (i+1)*1000, net_income = (i+1)*100, eps = i+1,
// weighted_average_shs_out = 100. So per share: revenue = (i+1)*10,
// net_income = i+1 (== eps).
describe("per_share view", () => {
	it("divides a line item by the weighted average share count", async () =>
		expect(await evaluate("TEST_STOCK_C.per_share.revenue")).toBe(30));

	it("net_income per share equals the reported eps", async () => {
		expect(await evaluate("TEST_STOCK_A.per_share.net_income")).toBe(1);
		expect(await evaluate("TEST_STOCK_D.per_share.net_income")).toBe(4);
		expect(await evaluate("TEST_STOCK_D.eps")).toBe(4);
	});

	it("throws for a metric with no meaningful per-share form", async () => {
		await expect(evaluate("TEST_STOCK_A.per_share.eps")).rejects.toThrow(
			/no meaningful per-share form/,
		);
		await expect(
			evaluate("TEST_STOCK_A.per_share.gross_margin"),
		).rejects.toThrow(/no meaningful per-share form/);
	});
});
