import { ObjectInstance } from "../models/ObjectInstance";
import { Percentage, PercentageConstants } from "../models/Percentage";
import { Value } from "../models/Value";
import { ETF } from "../TickerResolver/metrics";
import { TickerType } from "../TickerResolver/TickerDataProvider";
import { Position } from "./Position";
import { ResolverGateway } from "./ResolverGateway";
import { ETFStockTickerObj } from "./StockTickerObj";
import type { Pageable, PagedTable } from "../pager";

// TODO: implement later.
export class HoldingsProvenance extends ObjectInstance {
	private history = [];
}

function positionsToMap(positions: Position[]): Map<string, Position> {
	return positions.reduce((map, position) => {
		if (map.has(position.symbol)) {
			throw "ETF contains duplicate data!"
		}
		map.set(position.symbol, position);
		return map;
	}, new Map<string, Position>());
}

export class Portfolio extends ETFStockTickerObj implements Pageable {

	private positions: Position[] = [];

	constructor(gateway: ResolverGateway) {
		super(
			gateway,
			{
				symbol: "PORTFOLIO",
				source: [],
				name: "PORTFOLIO",
				type: TickerType.Etf
			}
		)
	}

	// A Portfolio's basket is its own `positions`, not a fact fetched upstream —
	// PORTFOLIO is a synthetic ticker with no provider behind it. Answer the
	// `holdings` metric from ourselves so `PORTFOLIO.holdings` works like any
	// other ticker's; everything else falls through to the normal fetch path.
	override async get(metric: string): Promise<Value> {
		if (metric === ETF.holdings) {
			return this.positions as unknown as Value;
		}
		return super.get(metric);
	}

	override async getHoldings(): Promise<Position[]> {
		return this.positions;
	}

	addHoldings(positions: Position[], scale: Percentage | PercentageConstants) {

		if (!(scale instanceof Percentage)) {
			if (scale == PercentageConstants.ALL) {
				throw "ALL% constant is not valid for addition.";
			}
		}

		let existing = positionsToMap(this.positions);
		let incoming = positionsToMap(positions);

		let updates = positions.filter(position => existing.has(position.symbol));
		let additions = positions.filter(position => !existing.has(position.symbol)).map(position => {
			return new Position(position.symbol, position.weight.scaleBy(scale), position.name);
		});
		let unaffected = this.positions.filter(position => !incoming.has(position.symbol));

		updates = updates.map(position => {
			let current = existing.get(position.symbol)!;
			return new Position(position.symbol, Percentage.add(current.weight, position.weight.scaleBy(scale)), position.name);
		})

		this.positions = unaffected.concat(additions).concat(updates)
	}

	// The paged-table view the REPL's interactive pager consumes (Pageable). A
	// value implementing pagePrint gets scrolled a window at a time instead of
	// dumped; the pager falls back to a plain dump when the basket already fits.
	pagePrint(): PagedTable {
		const { header, rows } = this.toTable();
		return {
			title: `PORTFOLIO (${this.positions.length} positions)`,
			header,
			rows,
		};
	}

	// The basket as a padded header line + one padded line per position, columns
	// sized across every row so a scrolling window doesn't jitter. `toString` (for
	// `print`/non-TTY dumps) and the interactive pager share this one layout.
	toTable(): { header: string; rows: string[] } {
		const rows = this.positions.map(position => ({
			symbol: position.symbol,
			name: position.name ?? "",
			weight: position.weight.toString(),
		}));

		const header = { symbol: "SYMBOL", name: "NAME", weight: "WEIGHT" };
		const width = (key: keyof typeof header) =>
			Math.max(header[key].length, ...rows.map(row => row[key].length));
		const symbolW = width("symbol");
		const nameW = width("name");
		const weightW = width("weight");

		const line = (row: typeof header) =>
			`${row.symbol.padEnd(symbolW)}  ${row.name.padEnd(nameW)}  ${row.weight.padStart(weightW)}`;

		return { header: line(header), rows: rows.map(line) };
	}

	// Render the basket as a plain-text table. `print` calls this directly (a
	// custom toString wins over inspect), so each `weight` Percentage stringifies
	// as "30%" instead of being dumped as raw fields.
	toString(): string {
		if (this.positions.length === 0) return "PORTFOLIO (empty)";
		const { header, rows } = this.toTable();
		return [header, ...rows].join("\n");
	}

	// Rescale every position so the basket's weights sum to 100%, preserving each
	// position's share of the whole. A portfolio built by adding funds at partial
	// allocations rarely sums to 100% on its own; this makes it a proper basket.
	normalize() {
		let total = this.positions.reduce(
			(sum, position) => sum + position.weight.getValue(),
			0
		);

		if (Percentage.isNegligible(total / 100.0)) {
			// Portfoli already normalized.
			return;
		}

		let factor = new Percentage(100.0 / total * 100.0);
		this.positions = this.positions.map(position =>
			new Position(position.symbol, position.weight.scaleBy(factor), position.name)
		);
	}

	removeHoldings(positions: Position[], scale: Percentage | PercentageConstants) {
		let incoming = positionsToMap(positions);
		let existing = positionsToMap(this.positions);

		let additions = positions.filter(position => !existing.has(position.symbol));
		if (additions.length > 0) {
			throw "Removing a symbol not in the portfolio"
		}

		if (!(scale instanceof Percentage)) {
			if (scale == PercentageConstants.ALL) {
				this.positions = this.positions.filter(position => !incoming.has(position.symbol));
				return;
			}
		}

		let updates = positions.filter(position => existing.has(position.symbol));
		let unaffected = this.positions.filter(position => !incoming.has(position.symbol));

		updates = updates.map(position => {
			let current = existing.get(position.symbol)!;
			let weight = Percentage.subtract(current.weight, position.weight.scaleBy(scale));

			if (weight.getValue() < 0)
				throw "Subtraction is making result percentage negative"

			return new Position(position.symbol, weight, position.name);
		})

		updates = updates.filter(position => !position.weight.isNegligible())

		this.positions = unaffected.concat(updates)
	}
}
