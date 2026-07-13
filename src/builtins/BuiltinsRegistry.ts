import { Enviroment } from "../Enviroment";
import { TickerResolver, TICKERS_QUERY } from "../TickerResolver/models";
import { StockTickerObj } from "./StockTickerObj";

export class BuiltinsRegistry {
	async loadBuiltins(environment: Enviroment, resolver : TickerResolver) {
		let tickers = await resolver.get(TICKERS_QUERY);
		for (let ticker of tickers) {
			let tickerObj = new StockTickerObj(resolver);
			tickerObj.setProperty("symbol", ticker.symbol);
			tickerObj.setProperty("name", ticker.name);
			tickerObj.setProperty("exchange", ticker.exchange);
			tickerObj.setProperty("type", ticker.type);
			environment.define(ticker.symbol, tickerObj);
		}
	}
}
