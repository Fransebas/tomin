import { Enviroment } from "../Enviroment";
import { TickerResolver } from "../TickerResolver/TickerResolver";
import { BuiltinCallable } from "./BuiltinCallable";
import { addf, add_innerf, subtractf, subtract_innerf, normalizef } from "./portfolioFunctions";
import { Portfolio } from "./Portfolio";
import { print } from "./print";
import { ResolverGateway } from "./ResolverGateway";
import { ETFStockTickerObj, StockTickerObj } from "./StockTickerObj";
import { PercentageConstants } from "../models/Percentage";
import { TickerType } from "../TickerResolver/TickerDataProvider";

export { BuiltinCallable } from "./BuiltinCallable";

export enum GlobalObjects {
	PORTFOLIO = "PORTFOLIO",
}

export class BuiltinsRegistry {
	// Define a callable under its own name and every alias, so the interpreter can
	// resolve it whether called by name or by its operator (e.g. `+`, `~~`).
	private defineCallable(environment: Enviroment, callable: BuiltinCallable<any>) {
		environment.define(callable.name, callable, true);
		for (let alias of callable.aliases()) {
			environment.define(alias, callable, true);
		}
	}

	async loadBuiltins(environment: Enviroment, resolver : TickerResolver) {
		environment.define(print.name, print, true);
		environment.define(
			GlobalObjects.PORTFOLIO,
			new Portfolio(new ResolverGateway(resolver)),
			true
		);
		environment.define(
			PercentageConstants.ALL,
			PercentageConstants.ALL
		)

		this.defineCallable(environment, addf);
		this.defineCallable(environment, add_innerf);
		this.defineCallable(environment, subtractf);
		this.defineCallable(environment, subtract_innerf);
		this.defineCallable(environment, normalizef);

		// The composition root: the one place the raw resolver is wrapped in the
		// interpreter-side gateway. Every ticker object talks to the gateway, not
		// the resolver, so the layer change lives behind a single seam.
		let gateway = new ResolverGateway(resolver);

		let listing = await gateway.getUniverse();
		for (let ticker of listing) {
			let tickerObj : StockTickerObj;
			if (ticker.type == TickerType.Etf) {
				tickerObj = new ETFStockTickerObj(gateway, ticker);
			} else {
				tickerObj = new StockTickerObj(gateway, ticker);
			}
			environment.define(ticker.symbol, tickerObj);
		}
	}
}
