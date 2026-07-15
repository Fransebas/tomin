import { ObjectInstance } from "../models/ObjectInstance";
import { Value } from "../models/Value";
import { ETF } from "../TickerResolver/metrics";
import { TickerListing, TickerType } from "../TickerResolver/TickerDataProvider";
import { Position } from "./Position";
import { ResolverGateway } from "./ResolverGateway";


// TODO: the result form the get needs to be a new object (ObjectInstance).
// Because it could be more complex than a simple float.
// Plus we shoudln't add metrics from different periods without explicit cast, to prevent errors.
// Alos, the values could be in other currencies so we should also look out for that.
// So all these metrics should be object and we should make sure adding them and things like that make sense.
export class StockTickerObj extends ObjectInstance {

	constructor(
		private gateway: ResolverGateway,
		private ticker: TickerListing
	) {
		super();
		this.setProperty("symbol", ticker.symbol);
		this.setProperty("name", ticker.name);
		this.setProperty("exchange", ticker.exchange);
		this.setProperty("type", ticker.type);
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

	// Typed accessor for the fund's basket. The gateway has already hydrated each
	// holding into a Position (weight as a Percentage); this only narrows the type
	// of an already-hydrated fact — it does no translation itself.
	async getHoldings(): Promise<Position[]> {
		return await this.get(ETF.holdings) as unknown as Position[];
	}

	getTicker() : TickerListing {
		return this.ticker
	}
}
