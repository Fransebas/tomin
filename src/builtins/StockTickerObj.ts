import { ObjectInstance } from "../models/ObjectInstance";
import { Percentage } from "../models/Percentage";
import { Value } from "../models/Value";
import { Holding } from "../TickerResolver/metrics";
import { fundamentalsKey, parsePointKey, PointTickerMetricKey } from "../TickerResolver/models";
import { TickerListing, TickerType } from "../TickerResolver/TickerDataProvider";
import { TickerResolver } from "../TickerResolver/TickerResolver";


// TODO: the result form the get needs to be a new object (ObjectInstance).
// Because it could be more complex than a simple float.
// Plus we shoudln't add metrics from different periods without explicit cast, to prevent errors.
// Alos, the values could be in other currencies so we should also look out for that.
// So all these metrics should be object and we should make sure adding them and things like that make sense.
export class StockTickerObj extends ObjectInstance {

	constructor(
		private tickerResolver: TickerResolver,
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

	override async get(metric: string): Promise<Value> {
		if (this.values.has(metric)) {
			return this.values.get(metric)!.value;
		} else {
			let symbol = await this.get("symbol") as string;
			let key = fundamentalsKey(symbol, metric)
			let result = await this.tickerResolver.get(
				key
			);
			const { ticker, metric: resolved_metric, period } = parsePointKey(result.resolved[key] as PointTickerMetricKey);
			let value = result.data[ticker][resolved_metric][period!] as Value;
			this.setProperty(metric, value);
			return value;
		}

	}
}
