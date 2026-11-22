import { ObjectInstance } from "../models/ObjectInstance";
import { Percentage, PercentageConstants } from "../models/Percentage";
import { Value } from "../models/Value";
import { ETF } from "../TickerResolver/metrics";
import { TickerType } from "../TickerResolver/TickerDataProvider";
import { CompositePosition, Position } from "./Position";
import { ResolverGateway } from "./ResolverGateway";
import { ETFStockTickerObj } from "./StockTickerObj";
import type { Pageable, PagedTable } from "../pager";

// TODO: implement later.
export class HoldingsProvenance extends ObjectInstance {
	private history = [];
}

export class Portfolio extends ETFStockTickerObj implements Pageable {

	// The portfolio's top-level holdings, keyed by symbol. Simple holdings (`+`) and
	// composite funds (`++`) live in separate maps so `+ VOO` and `++ VOO` can coexist
	// without clobbering each other. A fund stays one entry here instead of exploding
	// into its hundreds of constituents.
	private simpleHoldings: Map<string, Position> = new Map();
	private compositeHoldings: Map<string, CompositePosition> = new Map();

	// Every top-level holding together, for the readers that treat them uniformly
	// (flattening, the reduced table, totals).
	private allHoldings(): Position[] {
		return [...this.simpleHoldings.values(), ...this.compositeHoldings.values()];
	}

	// Expand a holding into plain leaf positions. A simple holding is already a leaf;
	// a fund expands into its basket, each constituent scaled by the fund's weight.
	private flatten(holding: Position): Position[] {
		if (holding instanceof CompositePosition) {
			return holding.inner.map(
				position => new Position(position.symbol, position.weight.scaleBy(holding.weight), position.name, position.stock),
			);
		}
		return [holding];
	}

	// A copy of a holding at a different weight. Positions are immutable values (the
	// back-test and `for each` loops hold on to them), so we rebuild rather than
	// mutate, preserving the fund's basket when it's a composite.
	private withWeight(holding: Position, weight: Percentage): Position {
		if (holding instanceof CompositePosition) {
			return new CompositePosition(holding.symbol, weight, holding.inner, holding.name, holding.stock);
		}
		return new Position(holding.symbol, weight, holding.name, holding.stock);
	}

	// The portfolio's display name, shown as the title of the rendered table. The
	// symbol stays "PORTFOLIO" (its ticker identity); this is just the label.
	// TODO: no way for a script to set this yet — it's always the default. Need a
	// DSL hook (a setter method like `PORTFOLIO.setName("...")` or property
	// assignment `PORTFOLIO.name = "..."`, which needs a grammar change) to wire it.
	readonly portfolioName: string;

	constructor(gateway: ResolverGateway, name: string = "My portfolio") {
		super(
			gateway,
			{
				symbol: "PORTFOLIO",
				source: [],
				name: "PORTFOLIO",
				type: TickerType.Etf
			}
		)
		this.portfolioName = name;
	}

	// A Portfolio's basket is its own `positions`, not a fact fetched upstream —
	// PORTFOLIO is a synthetic ticker with no provider behind it. Answer the
	// `holdings` metric from ourselves so `PORTFOLIO.holdings` works like any
	// other ticker's; everything else falls through to the normal fetch path.
	override async get(metric: string): Promise<Value> {
		if (metric === ETF.holdings) {
			return await this.getHoldings() as unknown as Value;
		}
		return super.get(metric);
	}

	// Flatten the holdings into a plain position list for consumers that still want
	// one (iteration, `for each`). A fund's inner basket is scaled by the fund's
	// weight; a symbol that shows up more than once is merged by summing its weight.
	override async getHoldings(): Promise<Position[]> {
		return this.resolvedHoldings();
	}

	// The portfolio's TOP-LEVEL holdings: each `+` simple holding (and each `~`
	// carve-out, as a negative offset) plus each `++` fund kept whole as a single
	// entry — a fund is NOT exploded into its basket here. This is the view a
	// back-test wants: pricing `symbol` is already right for every entry — a fund
	// prices as its own one series, a carve-out as a negative short leg — so the
	// back-test never has to tell them apart. The concrete types survive anyway (a
	// fund stays a `CompositePosition`), they're just not needed. See
	// src/backtest/backtest.md.
	topLevelHoldings(): Position[] {
		return this.allHoldings();
	}

	// The flattened basket: every fund expanded into its scaled constituents, same
	// symbol merged into one position. Negligible net-zero symbols (a fund slice fully
	// carved out by a `~`) drop out.
	private resolvedHoldings(): Position[] {
		const merged = new Map<string, Position>();
		for (const holding of this.allHoldings()) {
			for (const position of this.flatten(holding)) {
				const current = merged.get(position.symbol);
				const weight = current
					? Percentage.add(current.weight, position.weight)
					: position.weight;
				merged.set(position.symbol, new Position(position.symbol, weight, position.name, position.stock ?? current?.stock));
			}
		}
		return [...merged.values()].filter(position => !position.weight.isNegligible());
	}

	// `+ TICKER, scale` — add a single ticker, priced on its own. Adding the same
	// ticker again just accumulates its weight.
	addSimpleHolding(holding: Position, scale: Percentage | PercentageConstants) {
		const weight = holding.weight.scaleBy(this.resolveAdditionWeight(scale));
		const existing = this.simpleHoldings.get(holding.symbol);
		this.simpleHoldings.set(
			holding.symbol,
			existing
				? this.withWeight(existing, Percentage.add(existing.weight, weight))
				: new Position(holding.symbol, weight, holding.name, holding.stock),
		);
	}

	// `++ FUND, scale` — add a fund and keep its basket intact. The fund stays one
	// entry; its inner holdings are stored as-is and only scaled by `weight` when
	// flattened. Adding the same fund again accumulates its weight.
	addCompositeHolding(holding: CompositePosition, scale: Percentage | PercentageConstants) {
		const weight = holding.weight.scaleBy(this.resolveAdditionWeight(scale));
		const existing = this.compositeHoldings.get(holding.symbol);
		this.compositeHoldings.set(
			holding.symbol,
			existing
				? new CompositePosition(existing.symbol, Percentage.add(existing.weight, weight), existing.inner, existing.name, existing.stock)
				: new CompositePosition(holding.symbol, weight, holding.inner, holding.name, holding.stock),
		);
	}

	// Resolve the scale on an addition into a concrete weight. Only a plain Percentage
	// is valid today; the ALL% constant is subtraction-only. Kept as its own step so
	// future percentage forms can resolve to a weight here.
	private resolveAdditionWeight(scale: Percentage | PercentageConstants): Percentage {
		if (!(scale instanceof Percentage)) {
			throw "ALL% constant is not valid for addition.";
		}
		return scale;
	}

	// The paged-table view the REPL's interactive pager consumes (Pageable). A
	// value implementing pagePrint gets scrolled a window at a time instead of
	// dumped; the pager falls back to a plain dump when the basket already fits.
	pagePrint(): PagedTable {
		const { header, rows } = this.toTable();
		return {
			title: `${this.portfolioName} (${this.allHoldings().length} holdings)`,
			header,
			rows,
		};
	}

	// The resolved basket: one line per flattened position (every fund expanded into
	// its scaled constituents). This is the full, final allocation. `toString` (for
	// `print`/non-TTY dumps) and the interactive pager share this layout.
	toTable(): { header: string; rows: string[] } {
		return this.renderTable(this.resolvedHoldings());
	}

	// The reduced basket: one line per top-level holding, so a fund added with `++`
	// shows as a single row instead of its hundreds of constituents.
	toReducedTable(): { header: string; rows: string[] } {
		return this.renderTable(this.allHoldings());
	}

	// Pad a set of holdings/positions into aligned columns: a header line plus one
	// line per entry, every column sized across all rows so a scrolling window
	// doesn't jitter. Both tables above share this layout.
	private renderTable(entries: { symbol: string; name?: string; weight: Percentage }[]): { header: string; rows: string[] } {
		const rows = entries.map(entry => ({
			symbol: entry.symbol,
			name: entry.name ?? "",
			weight: entry.weight.toString(),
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
		if (this.allHoldings().length === 0) return `${this.portfolioName} (empty)`;
		const { header, rows } = this.toTable();
		return [header, ...rows].join("\n");
	}

	// Rescale the top-level holdings so their weights sum to 100%, preserving each
	// holding's share of the whole. A portfolio built by adding funds at partial
	// allocations rarely sums to 100% on its own; this makes it a proper basket.
	normalize() {
		let total = 0;
		for (const holding of this.allHoldings()) {
			total += holding.weight.getValue();
		}

		if (Percentage.isNegligible(total / 100.0)) {
			// Portfolio already normalized (or empty).
			return;
		}

		const factor = new Percentage(100.0 / total * 100.0);
		for (const [symbol, holding] of this.simpleHoldings) {
			this.simpleHoldings.set(symbol, this.withWeight(holding, holding.weight.scaleBy(factor)));
		}
		for (const [symbol, holding] of this.compositeHoldings) {
			this.compositeHoldings.set(symbol, new CompositePosition(symbol, holding.weight.scaleBy(factor), holding.inner, holding.name, holding.stock));
		}
	}

	// `~ TICKER, amount` — carve a ticker out of the portfolio: off a plain `+` holding
	// and/or out of the fund baskets that contain it. Funds keep their parts; the
	// carve-out is recorded as a negative simple-holding offset that cancels the ticker
	// when the portfolio is flattened. Subtracting a ticker the portfolio has no
	// exposure to is an error, and a carve can never drive the net below zero.
	removeHolding(position: Position, scale: Percentage | PercentageConstants) {
		const net = this.exposure(position.symbol);
		if (net <= 0) {
			throw `No '${position.symbol}' holding in the portfolio to subtract.`;
		}

		let amount: number;
		if (scale instanceof Percentage) {
			amount = position.weight.scaleBy(scale).getValue();
			const remaining = net - amount;
			if (remaining < 0 && !Percentage.isNegligible(remaining / 100)) {
				throw "Subtraction is making result percentage negative";
			}
		} else if (scale == PercentageConstants.ALL) {
			amount = net; // ALL% carves out the whole exposure
		} else {
			throw "Unsupported percentage constant for subtraction.";
		}

		this.offset(position.symbol, amount, position.name);
	}

	// `~~ FUND, scale` — the mirror of `++`: take weight back off a top-level fund,
	// with ALL% removing it outright. Only an entry added as a composite can be
	// subtracted this way; a plain holding or an absent symbol is an error.
	removeInnerHolding(holding: CompositePosition, scale: Percentage | PercentageConstants) {
		const existing = this.compositeHoldings.get(holding.symbol);
		if (!existing) {
			throw `No fund '${holding.symbol}' in the portfolio to subtract.`;
		}

		if (!(scale instanceof Percentage)) {
			if (scale == PercentageConstants.ALL) {
				this.compositeHoldings.delete(holding.symbol);
				return;
			}
			throw "Unsupported percentage constant for subtraction.";
		}

		const remaining = existing.weight.getValue() - holding.weight.scaleBy(scale).getValue();
		if (remaining < 0 && !Percentage.isNegligible(remaining / 100)) {
			throw "Subtraction is making result percentage negative";
		}
		if (Percentage.isNegligible(remaining / 100)) {
			this.compositeHoldings.delete(holding.symbol);
		} else {
			this.compositeHoldings.set(
				holding.symbol,
				new CompositePosition(existing.symbol, new Percentage(remaining), existing.inner, existing.name, existing.stock),
			);
		}
	}

	// A ticker's total exposure in percentage points: a plain `+` holding of it plus
	// every fund's contribution to it through its basket. A fund's own symbol is not
	// exposure to that fund as a ticker, so `~ FUND` after `++ FUND` finds nothing.
	private exposure(symbol: string): number {
		let total = this.simpleHoldings.get(symbol)?.weight.getValue() ?? 0;
		for (const fund of this.compositeHoldings.values()) {
			for (const position of this.flatten(fund)) {
				if (position.symbol === symbol) {
					total += position.weight.getValue();
				}
			}
		}
		return total;
	}

	// Record a carve-out: shave `amount` points off the ticker's simple holding,
	// minting a negative one if it has none, so the flattened basket nets that much of
	// the fund's slice away. A simple holding reduced to nothing drops out.
	private offset(symbol: string, amount: number, name?: string) {
		const existing = this.simpleHoldings.get(symbol);
		const value = new Percentage((existing ? existing.weight.getValue() : 0) - amount);
		if (existing && value.isNegligible()) {
			this.simpleHoldings.delete(symbol);
			return;
		}
		this.simpleHoldings.set(
			symbol,
			existing ? this.withWeight(existing, value) : new Position(symbol, value, name),
		);
	}
}
