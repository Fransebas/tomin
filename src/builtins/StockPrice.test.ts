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
// with the synthetic test universe, so a `price` read resolves fully offline
// (the provider exists only to satisfy the universe query). Mirrors
// PerShareView.test.ts's evaluate helper.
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

// Fixtures: price = (i+1)*10, filed at LATEST. So TEST_STOCK_A.price === 10,
// TEST_STOCK_C.price === 30.
describe("stock price metric", () => {
	it("reads the spot price as a plain number", async () => {
		expect(await evaluate("TEST_STOCK_A.price")).toBe(10);
		expect(await evaluate("TEST_STOCK_C.price")).toBe(30);
	});
});
