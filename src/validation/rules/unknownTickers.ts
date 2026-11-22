// The first validation rule, migrated out of the CLI's old cmdValidate: flag any
// ticker the script names that isn't in the investable universe. Where the old
// code scanned the token stream (collectTickers), this walks the tree — every
// TICKER is the TICKER() child of an `atom`, so overriding visitAtom catches them
// all, while descending into `( expr )` atoms keeps the walk complete.

import { AtomContext } from "../../generated/PortfolioScriptParser.js";
import { TICKERS_QUERY } from "../../TickerResolver/models.js";
import type { ValidationRuleFactory } from "../types.js";
import { ValidationVisitor } from "../ValidationVisitor.js";

class UnknownTickerVisitor extends ValidationVisitor {
	constructor(private readonly universe: Set<string>) {
		super("unknown-ticker");
	}

	visitAtom = (ctx: AtomContext): void => {
		const ticker = ctx.TICKER();
		if (ticker && !this.universe.has(ticker.getText())) {
			const symbol = ticker.getText();
			this.report(ticker, `unknown ticker '${symbol}'`, {
				note: `'${symbol}' isn't in the ticker universe — check the symbol, or fetch/seed it into the cache first.`,
			});
		}
		// An atom is also `( expr )`, so keep descending regardless of this case.
		this.visitChildren(ctx);
	};
}

// Built with the resolver; the universe lives entirely inside here. On each run it
// pulls the investable universe via TICKERS_QUERY — a cache-first read, so it's
// cheap to compute inline — then walks the tree flagging any ticker not in it.
export const makeUnknownTickerRule: ValidationRuleFactory = (resolver) => ({
	name: "unknown-ticker",
	async validate(ctx) {
		const { listing } = await resolver.get(TICKERS_QUERY);
		const universe = new Set(listing.map((l) => l.symbol));
		return new UnknownTickerVisitor(universe).run(ctx.tree);
	},
});
