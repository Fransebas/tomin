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

	override get(metric: string): Value {
		if (this.values.has(metric)) {
			return this.values.get(metric)!.value;
		} else {
			let value = this.tickerResolver.get(
				fundamentalsKey(this.get("name") as string, metric)
			);
			this.setProperty(metric, value);
			return value;
		}

	}
}
