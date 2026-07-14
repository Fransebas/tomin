import { Enviroment } from "../Enviroment";
import { TICKERS_QUERY } from "../TickerResolver/models";
import { TickerResolver } from "../TickerResolver/TickerResolver";
import { print } from "./print";
import { StockTickerObj } from "./StockTickerObj";

export { BuiltinCallable } from "./BuiltinCallable";

export class BuiltinsRegistry {
	async loadBuiltins(environment: Enviroment, resolver : TickerResolver) {
		environment.define(print.name, print);

		let { listing } = await resolver.get(TICKERS_QUERY);
		for (let ticker of listing) {
			let tickerObj = new StockTickerObj(resolver, ticker);

			environment.define(ticker.symbol, tickerObj);
		}
	}
}
