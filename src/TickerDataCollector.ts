import {
	AtomContext,
	CallTrailerContext,
	ChainedExprContext,
	DotTrailerContext,
	PlainAtomContext,
	ProgramContext,
	TrailerExprContext,
} from "./generated/PortfolioScriptParser.js";
import PortfolioScriptVisitor from "./generated/PortfolioScriptVisitor.js";
import { ResolverHandle } from "./TickerResolver/createResolver.js";
import {
	AllTickerMetricKey,
	isValidQuery,
	TICKERS_QUERY,
} from "./TickerResolver/models.js";
import { TickerResolver } from "./TickerResolver/TickerResolver.js";
import { TickerListing } from "./TickerResolver/TickerDataProvider.js";

type DependencyCollectorOpts = {
	source: string;
	verbose: boolean;
	cache: string;
};

// TickerListing is a plain `type`, so there is no class to instanceof against;
// structurally check `symbol`, the one field every provider guarantees.
function isTickerListing(value: unknown): value is TickerListing {
	return (
		typeof value === "object" &&
		value !== null &&
		typeof (value as TickerListing).symbol === "string"
	);
}

// Static pre-pass over a parsed script that collects its data dependencies as
// resolver keys, so the driver can batch-fetch everything before the (fully
// synchronous) Interpreter runs.
//
// This pass is round 1 of a collect -> resolve -> interpret loop, not an
// oracle: it only sees literal `TICKER.metric` chains. Dependencies that flow
// through variables, loops, or ETF composition are discovered at interpret
// time and fetched in a later round.
//
// Unlike the Interpreter this visitor computes no values — it accumulates keys
// into `keys` as a side effect and relies on the default `visitChildren`
// traversal, overriding only the nodes where dependencies can appear.
export default class TickerDataCollector extends PortfolioScriptVisitor<any> {

	// Deduped as we go; keys are plain branded strings so a Set suffices.
	private keys = new Set<AllTickerMetricKey>();
	private validTickers = new Map<string, TickerListing>();
	private ready: Promise<void>;

	constructor(
		private tickerResolver : TickerResolver
	) {
		super();
		this.ready = this.initTickerResolver();
	}

	private async initTickerResolver() {
		let { listing } = await this.tickerResolver.get(TICKERS_QUERY);
		for (let ticker of listing) {
			this.validTickers.set(ticker.symbol, ticker);
		}
	}

	public async collect(tree: ProgramContext): Promise<AllTickerMetricKey[]> {
		await this.ready;
		// Every run needs the universe, to tell tickers from typos.
		this.keys.add(TICKERS_QUERY);
		this.visit(tree);
		return [...this.keys];
	}

	// These are the only two overrides the pass needs: every other node is
	// covered by the default visitChildren traversal. Each override replaces
	// that default for its subtree, so both must keep descending into child
	// expressions themselves — dependencies can hide anywhere (call arguments,
	// parenthesized subexpressions).

	// The core case: an atom with trailers, e.g. `AAPL.revenue` or
	// `AAPL.revenue(2023)`. When the root atom is a ticker, fold the dot
	// trailers into a fundamentalsKey. Call-trailer arguments still need
	// visiting — they are full expressions.
	visitTrailerExpr = (ctx: TrailerExprContext): any => {
		let atom = this.visit(ctx.atom());
		let query: string | undefined = undefined;
		if (isTickerListing(atom)) {
			query = atom.symbol;
		}
		let valid = false;
		for (const trailer of ctx.trailer_list()) {
			if (trailer instanceof DotTrailerContext) {
				let metric = trailer.IDENTIFIER().getText();
				let newQuery = query + `.${metric}`;
				if (query !== undefined && isValidQuery(newQuery)) {
					query = newQuery;
					valid = true;
				}
			} else if (trailer instanceof CallTrailerContext) {
				this.visit(trailer.arguments());
			} else {
				throw new Error(`Unexpected trailer type: ${trailer.constructor.name}`);
			}
		}
		if (query !== undefined) {
			this.keys.add(query as AllTickerMetricKey);
		}
		return query;
	};

	visitChainedExpr = (ctx: ChainedExprContext): any => this.visit(ctx.chain_expr());


	// A bare identifier anywhere, e.g. the `AAPL` in `+ AAPL, 10%`. If it is
	// ALL_CAPS, record the ticker (universe existence; possibly a price key
	// later). Atoms are also `( expr )`, so descend regardless.
	visitAtom = (ctx: AtomContext): TickerListing | undefined => {
		if (ctx.IDENTIFIER()) {
			const ticker = ctx.IDENTIFIER().getText();
			if (this.validTickers.has(ticker)) {
				return this.validTickers.get(ticker) as TickerListing;
			}
		}
		if (ctx.expr()) {
			return this.visit(ctx.expr());
		}
	};

	// A ticker standing alone, e.g. `AAPL` in `+ AAPL, 10%` — record the bare
	// symbol. Tickers with trailers are TrailerExpr, so they don't land here.
	visitPlainAtom = (ctx: PlainAtomContext): any => {
		const atom = this.visit(ctx.atom());
		if (isTickerListing(atom)) {
			this.keys.add(atom.symbol as AllTickerMetricKey);
		}
		return atom;
	};
}
