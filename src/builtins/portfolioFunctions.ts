import { Enviroment } from "../Enviroment";
import { Percentage, PercentageConstants } from "../models/Percentage";
import { TickerType } from "../TickerResolver/TickerDataProvider";
import { BuiltinCallable } from "./BuiltinCallable";
import { GlobalObjects } from "./BuiltinsRegistry";
import { Portfolio } from "./Portfolio";
import { StockTickerObj } from "./StockTickerObj";

export async function add_inner(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	let tickerListing = ticker.getTicker();
	if (tickerListing.type != TickerType.Etf)
		throw new Error(`Cannot expand holdings of '${tickerListing.symbol}': it is a stock, and only ETFs and portfolios have holdings.`)

	portfolio.addHoldings(
		await ticker.getHoldings(),
		percentage
	)
	return portfolio;
}

export async function add(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	let tickerListing = ticker.getTicker();
	portfolio.addHoldings(
		[
			{
				...tickerListing,
				weight: new Percentage(100)
			}
		],
		percentage
	);
	return portfolio;
}

export async function subtract_inner(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	let tickerListing = ticker.getTicker();
	if (tickerListing.type != TickerType.Etf)
		throw new Error(`Cannot expand holdings of '${tickerListing.symbol}': it is a stock, and only ETFs and portfolios have holdings.`)

	portfolio.removeHoldings(
		await ticker.getHoldings(),
		percentage
	)
	return portfolio;
}

export async function subtract(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	let tickerListing = ticker.getTicker();
	portfolio.removeHoldings(
		[
			{
				...tickerListing,
				weight: new Percentage(100)
			}
		],
		percentage
	);
	return portfolio;
}

export const addf = new BuiltinCallable("add", add, ["+"]);

export const add_innerf = new BuiltinCallable("add_inner", add_inner, ["++"]);

export const subtractf = new BuiltinCallable("subtract", subtract, ["~"]);

export const subtract_innerf = new BuiltinCallable("subtract_inner", subtract_inner, ["~~"]);
