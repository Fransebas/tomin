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
import type { Portfolio } from "./Portfolio.js";
import { Position } from "./Position.js";
import { Percentage } from "../models/Percentage.js";

// Interpret a script with a resolver backed by an in-memory cache pre-seeded with
// the synthetic test universe, so `+`/`++` on a test ETF resolve fully offline (the
// provider only exists to satisfy the universe query; every fact is a cache hit).
async function evaluatePortfolio(script: string): Promise<Portfolio> {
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
		return (await interpreter.visit(tree)) as Portfolio;
	} finally {
		interpreter.close();
	}
}

// The resolved (flattened) basket as [symbol, weight%] pairs, weights rounded to
// shrug off floating-point noise (0.3 * 100 isn't exactly 30 in a double).
async function resolved(portfolio: Portfolio): Promise<[string, number][]> {
	const positions = await portfolio.getHoldings();
	return positions.map((position) => [
		position.symbol,
		Math.round(position.weight.getValue() * 1e6) / 1e6,
	]);
}

// TEST_ETF_A holds the first five stocks at 30/25/20/15/10 (see testFixtures).
describe("Portfolio: adding an ETF with + vs ++", () => {
	it("+ keeps the ETF as a single whole position (not expanded)", async () => {
		const portfolio = await evaluatePortfolio("+ TEST_ETF_A, 100%");
		expect(await resolved(portfolio)).toEqual([["TEST_ETF_A", 100]]);
	});

	it("++ expands the ETF into its weighted constituents", async () => {
		const portfolio = await evaluatePortfolio("++ TEST_ETF_A, 100%");
		expect(await resolved(portfolio)).toEqual([
			["TEST_STOCK_A", 30],
			["TEST_STOCK_B", 25],
			["TEST_STOCK_C", 20],
			["TEST_STOCK_D", 15],
			["TEST_STOCK_E", 10],
		]);
	});

	it("++ at a partial weight scales every constituent", async () => {
		const portfolio = await evaluatePortfolio("++ TEST_ETF_A, 10%");
		expect(await resolved(portfolio)).toEqual([
			["TEST_STOCK_A", 3],
			["TEST_STOCK_B", 2.5],
			["TEST_STOCK_C", 2],
			["TEST_STOCK_D", 1.5],
			["TEST_STOCK_E", 1],
		]);
	});

	it("+ and ++ of the same ETF coexist: the whole fund plus its expanded basket", async () => {
		const portfolio = await evaluatePortfolio("+ TEST_ETF_A, 90%\n++ TEST_ETF_A, 10%");
		expect(await resolved(portfolio)).toEqual([
			["TEST_ETF_A", 90],
			["TEST_STOCK_A", 3],
			["TEST_STOCK_B", 2.5],
			["TEST_STOCK_C", 2],
			["TEST_STOCK_D", 1.5],
			["TEST_STOCK_E", 1],
		]);
	});

	it("the reduced table shows a ++ ETF as one row, while the resolved table expands it", async () => {
		const portfolio = await evaluatePortfolio("++ TEST_ETF_A, 100%");
		expect(portfolio.toReducedTable().rows).toHaveLength(1);
		expect(portfolio.toReducedTable().rows[0]).toContain("TEST_ETF_A");
		expect(portfolio.toTable().rows).toHaveLength(5);
	});
});

// The back-test consumes topLevelHoldings(): a ++ fund stays one priced symbol,
// and a ~ carve-out is a negative leg — never the flattened basket. (TEST_ETF_A
// holds TEST_STOCK_A at 30%, so carving it ALL% leaves a -30% offset.)
describe("Portfolio.topLevelHoldings", () => {
	const topLevel = (portfolio: Portfolio): [string, number][] =>
		portfolio
			.topLevelHoldings()
			.map((position) => [
				position.symbol,
				Math.round(position.weight.getValue() * 1e6) / 1e6,
			]);

	it("keeps a ++ fund whole instead of expanding it", async () => {
		const portfolio = await evaluatePortfolio("++ TEST_ETF_A, 100%");
		expect(topLevel(portfolio)).toEqual([["TEST_ETF_A", 100]]);
	});

	it("carries a ~ carve-out as a negative leg beside the whole fund", async () => {
		const portfolio = await evaluatePortfolio(
			"++ TEST_ETF_A, 100%\n~ TEST_STOCK_A, ALL%",
		);
		expect(topLevel(portfolio)).toEqual([
			["TEST_STOCK_A", -30],
			["TEST_ETF_A", 100],
		]);
	});
});

// A holding yielded by `for each` carries `.stock` — the underlying company as a
// live ticker — so the loop body can read fundamentals (`h.stock.net_income`) and
// add that stock back (`+ h.stock`). TEST_ETF_A holds TEST_STOCK_A..E with
// net_income 100/200/300/400/500 (see testFixtures).
describe("ETF holdings carry their stock", () => {
	it("filters holdings by a fundamental and adds the ones that pass", async () => {
		const portfolio = await evaluatePortfolio(
			`for each h in TEST_ETF_A:
				if h.stock.net_income >= 300:
					+ h.stock, 10%
				end
			end
			PORTFOLIO`,
		);
		// C/D/E clear the 300 bar; A (100) and B (200) are dropped.
		expect(await resolved(portfolio)).toEqual([
			["TEST_STOCK_C", 10],
			["TEST_STOCK_D", 10],
			["TEST_STOCK_E", 10],
		]);
	});

	it("a synthetic position with no stock throws when dotted into .stock", async () => {
		const bare = new Position("TEST_STOCK_A", new Percentage(10));
		await expect(bare.get("stock")).rejects.toThrow();
	});
});

// `break` and `continue` inside `for each`. TEST_ETF_A holds TEST_STOCK_A..E in
// that order (net_income 100/200/300/400/500); each `h` carries `.stock` so the
// body can filter on a fundamental and add the stock back. The portfolio is the
// only observable side effect of a loop (loops return null, and a block can't bind
// a variable), so every case asserts on which holdings survived.
describe("for each: break and continue", () => {
	it("break stops the loop after the current iteration", async () => {
		const portfolio = await evaluatePortfolio(
			`for each h in TEST_ETF_A:
				+ h.stock, 10%
				break
			end
			PORTFOLIO`,
		);
		// Only the first holding is added; break exits before B..E.
		expect(await resolved(portfolio)).toEqual([["TEST_STOCK_A", 10]]);
	});

	it("a conditional break exits the whole loop, not just the iteration", async () => {
		const portfolio = await evaluatePortfolio(
			`for each h in TEST_ETF_A:
				if h.stock.net_income >= 300:
					break
				end
				+ h.stock, 10%
			end
			PORTFOLIO`,
		);
		// A (100) and B (200) are added; at C (300) the loop breaks before the add,
		// and D/E are never visited.
		expect(await resolved(portfolio)).toEqual([
			["TEST_STOCK_A", 10],
			["TEST_STOCK_B", 10],
		]);
	});

	it("continue skips the rest of the iteration but keeps looping", async () => {
		const portfolio = await evaluatePortfolio(
			`for each h in TEST_ETF_A:
				if h.stock.net_income < 300:
					continue
				end
				+ h.stock, 10%
			end
			PORTFOLIO`,
		);
		// A/B are skipped by continue before the add; C/D/E fall through to it.
		expect(await resolved(portfolio)).toEqual([
			["TEST_STOCK_C", 10],
			["TEST_STOCK_D", 10],
			["TEST_STOCK_E", 10],
		]);
	});

	it("break only exits the innermost loop", async () => {
		const portfolio = await evaluatePortfolio(
			`for each h in TEST_ETF_A:
				for each g in TEST_ETF_A:
					break
				end
				+ h.stock, 10%
			end
			PORTFOLIO`,
		);
		// The inner break stops only the inner loop; the outer loop still visits
		// all five holdings and adds each one.
		expect(await resolved(portfolio)).toEqual([
			["TEST_STOCK_A", 10],
			["TEST_STOCK_B", 10],
			["TEST_STOCK_C", 10],
			["TEST_STOCK_D", 10],
			["TEST_STOCK_E", 10],
		]);
	});

	it("continue in an inner loop does not disturb the outer loop", async () => {
		const portfolio = await evaluatePortfolio(
			`for each h in TEST_ETF_A:
				for each g in TEST_ETF_A:
					continue
				end
				+ h.stock, 10%
			end
			PORTFOLIO`,
		);
		expect(await resolved(portfolio)).toEqual([
			["TEST_STOCK_A", 10],
			["TEST_STOCK_B", 10],
			["TEST_STOCK_C", 10],
			["TEST_STOCK_D", 10],
			["TEST_STOCK_E", 10],
		]);
	});
});
