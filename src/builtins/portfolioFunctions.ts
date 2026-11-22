import { Enviroment } from "../Enviroment";
import { Percentage, PercentageConstants } from "../models/Percentage";
import { BuiltinCallable } from "./BuiltinCallable";
import { GlobalObjects } from "./BuiltinsRegistry";
import { Portfolio } from "./Portfolio";
import { CompositePosition, Position } from "./Position";
import { ETFStockTickerObj, StockTickerObj } from "./StockTickerObj";

// Build the Position identity (symbol + name, at a nominal 100% base) that the
// Portfolio ops take; the actual `scale` is applied inside the Portfolio. The
// ticker itself becomes the position's `stock`, so a `for each` over the portfolio
// can still read fundamentals off what was added. A holding is added as `+ h.stock`,
// so it arrives here already as the StockTickerObj — no special case needed.
function positionFor(ticker: StockTickerObj): Position {
	const listing = ticker.getTicker();
	return new Position(listing.symbol, new Percentage(100), listing.name, ticker);
}

async function compositePositionFor(ticker: ETFStockTickerObj): Promise<CompositePosition> {
	const listing = ticker.getTicker();
	return new CompositePosition(listing.symbol, new Percentage(100), await ticker.getHoldings(), listing.name);
}

export async function add_inner(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	if (!(ticker instanceof ETFStockTickerObj))
		throw new Error(`Cannot expand holdings of '${ticker.getTicker().symbol}': it is a stock, and only ETFs and portfolios have holdings.`)

	portfolio.addCompositeHolding(await compositePositionFor(ticker), percentage);
	return portfolio;
}

export async function add(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	portfolio.addSimpleHolding(positionFor(ticker), percentage);
	return portfolio;
}

export async function subtract_inner(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	if (!(ticker instanceof ETFStockTickerObj))
		throw new Error(`Cannot expand holdings of '${ticker.getTicker().symbol}': it is a stock, and only ETFs and portfolios have holdings.`)

	portfolio.removeInnerHolding(await compositePositionFor(ticker), percentage);
	return portfolio;
}

export async function subtract(enviroment: Enviroment, ticker: StockTickerObj, percentage: Percentage | PercentageConstants) {
	let portfolio = enviroment.get(GlobalObjects.PORTFOLIO) as Portfolio;
	portfolio.removeHolding(positionFor(ticker), percentage);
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
