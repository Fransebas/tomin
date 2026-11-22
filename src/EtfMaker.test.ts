import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EtfMaker } from "./EtfMaker.js";
import type { ResolverHandle } from "./TickerResolver/createResolver.js";
import { createSqlCache } from "./TickerResolver/sqlite/engines/sqlCacheFactory.js";
import { TickerResolverImp } from "./TickerResolver/TickerResolver.js";
import type { TickerDataProvider } from "./TickerResolver/TickerDataProvider.js";
import type { AllTickerMetricKey } from "./TickerResolver/models.js";
import { seedTestTickers } from "./TickerResolver/testFixtures.js";

// A handle over an in-memory cache seeded with the synthetic TEST_* universe, so
// `validate` has a real universe to check against with no provider/network. The
// provider throws on any miss — these tests only read what's been seeded.
async function seededHandle(): Promise<ResolverHandle> {
	const provider = {
		fetch: async (key: AllTickerMetricKey) => {
			throw new Error(`offline: no provider (asked for ${key})`);
		},
	} as unknown as TickerDataProvider;
	const { cache, flush, close } = await createSqlCache();
	await seedTestTickers(cache);
	return { resolver: new TickerResolverImp(provider, cache), flush, close };
}

describe("EtfMaker.validate", () => {
	let etf: EtfMaker;
	beforeAll(async () => {
		etf = await EtfMaker.fromHandle(await seededHandle());
	});
	afterAll(() => etf.close());

	it("passes a script whose tickers are all in the universe", async () => {
		const result = await etf.validate("+ TEST_STOCK_A, 50%\n+ TEST_STOCK_B, 50%\n");
		expect(result).toEqual({ ok: true, errors: [], diagnostics: [] });
	});

	it("flags a ticker that isn't in the universe, leaving syntax errors empty", async () => {
		const result = await etf.validate("+ TEST_STOCK_A, 50%\n+ NOPE, 50%\n");
		expect(result.ok).toBe(false);
		expect(result.errors).toEqual([]);
		expect(result.diagnostics.map((d) => d.message)).toEqual([
			"unknown ticker 'NOPE'",
		]);
	});

	it("reports syntax errors through the gate without running the rules", async () => {
		// `TEST_STOCK_A 30` is a syntax error (a bare ticker can't head a line). The
		// pass stops at the gate: errors are populated, diagnostics stay empty — even
		// though a bogus ticker also appears, the rules never run.
		const result = await etf.validate("TEST_STOCK_A 30\n+ NOPE, 50%\n");
		expect(result.ok).toBe(false);
		expect(result.errors.length).toBeGreaterThan(0);
		expect(result.diagnostics).toEqual([]);
	});
});

describe("EtfMaker.canonicalHash", () => {
	let etf: EtfMaker;
	beforeAll(async () => {
		etf = await EtfMaker.fromHandle(await seededHandle());
	});
	afterAll(() => etf.close());

	const base = "+ TEST_STOCK_A, 50%\n+ TEST_STOCK_B, 50%\n";

	it("ignores comments and formatting but reflects a real edit", async () => {
		const reformatted =
			"// two stocks\n+ TEST_STOCK_A,  50%\n\n+ TEST_STOCK_B, 50%";
		const edited = "+ TEST_STOCK_A, 60%\n+ TEST_STOCK_B, 40%\n";
		const baseHash = (await etf.canonicalHash(base)).hash;
		expect((await etf.canonicalHash(reformatted)).hash).toBe(baseHash);
		expect((await etf.canonicalHash(edited)).hash).not.toBe(baseHash);
	});
});
