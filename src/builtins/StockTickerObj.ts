import { ObjectInstance } from "../models/ObjectInstance";
import { Value } from "../models/Value";
import { fundamentalsKey, TickerResolver } from "../TickerResolver/models";

export class StockTickerObj extends ObjectInstance {

	constructor(private tickerResolver: TickerResolver) {
		super();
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
			let result = await this.tickerResolver.get(
				fundamentalsKey(symbol, metric)
			);
			// TODO: WE NEED THE PERIOD!!!!!!!
			// TODO: Remove log
			console.log(`result = ${JSON.stringify(result)}`);
			let value = result.data[symbol][metric] as Value;
			this.setProperty(metric, value);
			return value;
		}

	}
}
