import { Iterable } from "../models/Iterable";
import { ObjectInstance } from "../models/ObjectInstance";
import { Value } from "../models/Value";
import { ETF } from "../TickerResolver/metrics";
import { TickerListing, TickerType } from "../TickerResolver/TickerDataProvider";
import { PerShareView } from "./PerShareView";
import { Position } from "./Position";
import { ResolverGateway } from "./ResolverGateway";


// TODO: the result form the get needs to be a new object (ObjectInstance).
// Because it could be more complex than a simple float.
// Plus we shoudln't add metrics from different periods without explicit cast, to prevent errors.
// Alos, the values could be in other currencies so we should also look out for that.
// So all these metrics should be object and we should make sure adding them and things like that make sense.
export class StockTickerObj extends ObjectInstance {

	constructor(
		protected gateway: ResolverGateway,
		private ticker: TickerListing
	) {
		super();
		this.setProperty("symbol", ticker.symbol);
		this.setProperty("name", ticker.name);
		this.setProperty("exchange", ticker.exchange);
		this.setProperty("type", ticker.type);
		// The per-share view of this stock's income statement, reached as
		// `<ticker>.per_share`. A plain property, so `get` needs no special case;
		// it derives lazily, only fetching when a metric is read off it.
		this.setProperty("per_share", new PerShareView(this));
	}

	setProperty(name: string, value: any): void {
		this.values.set(name, {
			value: value,
			isConstant: true,
		});
	}

	// A metric access on a ticker. Locally memoized; on a miss it delegates the
	// whole resolver round-trip *and* the hydration to the gateway — this object
	// no longer knows how a key is built or how a raw fact becomes an interpreter
	// value. It just fronts the ticker and caches what comes back.
	override async get(metric: string): Promise<Value> {
		if (this.values.has(metric)) {
			return this.values.get(metric)!.value;
		}
		let symbol = await this.get("symbol") as string;
		let value = await this.gateway.getFact(symbol, metric);
		this.setProperty(metric, value);
		return value;
	}

	getTicker() : TickerListing {
		return this.ticker
	}
}


// A ticker that carries a basket. Only ETFs (and Portfolio, which subclasses
// this) expose `getHoldings` — a plain StockTickerObj deliberately does not, so
// "expand the holdings of a stock" is a type error rather than a runtime one.
export class ETFStockTickerObj extends StockTickerObj implements Iterable {

	// The fund's basket, resolved on demand. `get(holdings)` returns bare Positions
	// (symbol/name/weight) and memoizes them; here we attach each one's `stock` — a
	// fresh StockTickerObj, which costs nothing to build (it only fetches lazily, if
	// the loop body reads a metric). Typed as a plain stock because a `Holding`
	// carries no `type` and metric reads key only on `symbol`, which is enough for
	// `holding.stock.net_income`.
	async getHoldings(): Promise<Position[]> {
		const bare = await this.get(ETF.holdings) as unknown as Position[];
		return bare.map((holding) =>
			new Position(
				holding.symbol,
				holding.weight,
				holding.name,
				new StockTickerObj(this.gateway, {
					symbol: holding.symbol,
					source: [],
					name: holding.name,
					type: TickerType.Stock,
				}),
			),
		);
	}

	// Walking an ETF (or Portfolio, which subclasses this) with `for each` visits
	// its holdings. `getHoldings` is overridden by Portfolio, so this single method
	// drives both. A Position is already an ObjectInstance, so the loop body can dot
	// into each one (`holding.symbol`, `holding.weight`) — no wrapping needed here.
	async toIterable(): Promise<Value[]> {
		return await this.getHoldings();
	}
}
