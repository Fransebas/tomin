// The first validation rule, migrated out of the CLI's old cmdValidate: flag any
// ticker the script names that isn't in the investable universe. Where the old
// code scanned the token stream (collectTickers), this walks the tree — every
// TICKER is the TICKER() child of an `atom`, so overriding visitAtom catches them
// all, while descending into `( expr )` atoms keeps the walk complete.

import { AtomContext } from "../../generated/PortfolioScriptParser.js";
import type { Diagnostic, ValidationContext, ValidationRule } from "../types.js";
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

export const unknownTickerRule: ValidationRule = {
	name: "unknown-ticker",
	validate(ctx: ValidationContext): Diagnostic[] {
		// This rule needs the universe to tell a real ticker from a typo; without it
		// there's nothing to check against, so report nothing rather than guess.
		if (!ctx.universe) return [];
		return new UnknownTickerVisitor(ctx.universe).run(ctx.parsed.tree);
	},
};
