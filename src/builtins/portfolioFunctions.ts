import { Enviroment } from "../Enviroment";
import { Percentage, PercentageConstants } from "../models/Percentage";
import { BuiltinCallable } from "./BuiltinCallable";
import { GlobalObjects } from "./BuiltinsRegistry";
import { Portfolio } from "./Portfolio";
import { Position } from "./Position";
import { ETFStockTickerObj, StockTickerObj } from "./StockTickerObj";

export async function add_inner(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	if (!(ticker instanceof ETFStockTickerObj))
		throw new Error(`Cannot expand holdings of '${ticker.getTicker().symbol}': it is a stock, and only ETFs and portfolios have holdings.`)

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
		[new Position(tickerListing.symbol, new Percentage(100), tickerListing.name)],
		percentage
	);
	return portfolio;
}

export async function subtract_inner(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	if (!(ticker instanceof ETFStockTickerObj))
		throw new Error(`Cannot expand holdings of '${ticker.getTicker().symbol}': it is a stock, and only ETFs and portfolios have holdings.`)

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
		[new Position(tickerListing.symbol, new Percentage(100), tickerListing.name)],
		percentage
	);
	return portfolio;
}

export async function normalize(enviroment: Enviroment) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	portfolio.normalize();
	return portfolio;
}

export const addf = new BuiltinCallable("add", add, ["+"]);

export const add_innerf = new BuiltinCallable("add_inner", add_inner, ["++"]);

export const subtractf = new BuiltinCallable("subtract", subtract, ["~"]);

export const subtract_innerf = new BuiltinCallable("subtract_inner", subtract_inner, ["~~"]);

export const normalizef = new BuiltinCallable("normalize", normalize);
