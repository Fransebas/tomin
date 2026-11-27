import {
	PointTickerMetricKey,
	RangedTickerMetricKey,
	fundamentalsKey,
	isRangedKey,
	isTickersQuery,
	parsePointKey,
	parseRangeKey,
	priceRangeKey,
	PriceBar,
	pricePointEntries,
	LATEST_PERIOD,
	Period,
	TICKERS_QUERY,
	TickersQuery,
	AllTickerMetricKey,
	PointEntry,
	RangeEntry,
	TickersEntry,
	WriteEntry,
	Granularity,
} from "../models";
import {
	TickerDataProvider,
	TickerListing,
	TickerType,
	ProviderSource,
	normalizeSymbol,
} from "../TickerDataProvider";
import {
	METRICS,
	Metric,
	ETF,
	EtfMetric,
	isEtfMetric,
	isMarketMetric,
	Holding,
	SectorWeight,
} from "../metrics";

// A TickerDataProvider backed by Twelve Data (twelvedata.com).
//
// Like the FMP and Alpha Vantage providers it honours the single-in / many-out
// contract in TickerDataProvider.ts: the caller names one fact, we fetch the
// whole Twelve Data document that contains it, and hand back every neighbour in
// the same document as a canonical entry so the cache can store the whole "cache
// line" at once.
//
//   VOO.net_income.2023Q3   -> GET /income_statement?symbol=VOO&period=quarterly
//                              -> revenue, gross_profit, ... for every quarter
//                                 Twelve Data returned, each an entry.
//
// Two things differ from the other providers and drive this file's shape:
//
//   1. Nested statements. Where FMP/Alpha Vantage return a flat record per
//      report, Twelve Data nests fields into sub-objects (an income statement's
//      R&D lives at `operating_expense.research_and_development`). FIELD_MAPS
//      therefore maps a canonical metric to a DOTTED PATH into the record, and
//      `getNested` walks it. A path that doesn't resolve to a number is simply
//      skipped, so statement metadata never leaks and a mis-typed path degrades
//      to "unreported" rather than crashing.
//
//   2. Explicit period parameter. Twelve Data serves annual and quarterly reports
//      under separate `period=` requests (not one document with both arrays like
//      Alpha Vantage). We fetch both so a caller naming either period spelling
//      (`2023` or `2023Q3`) is served from the same fan-out, mirroring the other
//      providers' "name any period, reach the same statement" behaviour.

// The three fundamentals statements Twelve Data exposes per ticker, as the
// endpoint path that serves each.
type StatementEndpoint = "income_statement" | "balance_sheet" | "cash_flow";

// Canonical snake_case metric (see metrics.ts) -> DOTTED PATH into one of Twelve
// Data's nested statement records, one map per statement. Canonical names are
// chosen to match the FMP / Alpha Vantage providers so every source writes the
// same cache keys. A path absent from the map is skipped — that's how statement
// metadata (fiscal_date, quarter, year, ...) is kept out of the fact stream
// without a deny-list, and a typo in a canonical name is a compile error.
const FIELD_MAPS: Record<StatementEndpoint, Record<string, Metric>> = {
	income_statement: {
		sales: METRICS.income_statement.revenue,
		cost_of_goods: METRICS.income_statement.cost_of_revenue,
		gross_profit: METRICS.income_statement.gross_profit,
		"operating_expense.research_and_development":
			METRICS.income_statement.research_and_development_expenses,
		"operating_expense.selling_general_and_administrative":
			METRICS.income_statement.selling_general_and_administrative_expenses,
		"operating_expense.other_operating_expenses":
			METRICS.income_statement.other_expenses,
		operating_income: METRICS.income_statement.operating_income,
		"non_operating_interest.income": METRICS.income_statement.interest_income,
		"non_operating_interest.expense":
			METRICS.income_statement.interest_expense,
		other_income_expense:
			METRICS.income_statement.total_other_income_expenses_net,
		pretax_income: METRICS.income_statement.income_before_tax,
		income_tax: METRICS.income_statement.income_tax_expense,
		net_income: METRICS.income_statement.net_income,
		ebitda: METRICS.income_statement.ebitda,
		eps_basic: METRICS.income_statement.eps,
		eps_diluted: METRICS.income_statement.eps_diluted,
		basic_shares_outstanding:
			METRICS.income_statement.weighted_average_shs_out,
		diluted_shares_outstanding:
			METRICS.income_statement.weighted_average_shs_out_dil,
	},
	balance_sheet: {
		"assets.current_assets.cash_and_cash_equivalents":
			METRICS.balance_sheet.cash_and_cash_equivalents,
		"assets.current_assets.other_short_term_investments":
			METRICS.balance_sheet.short_term_investments,
		"assets.current_assets.accounts_receivable":
			METRICS.balance_sheet.net_receivables,
		"assets.current_assets.inventory": METRICS.balance_sheet.inventory,
		"assets.current_assets.total_current_assets":
			METRICS.balance_sheet.total_current_assets,
		"assets.non_current_assets.properties":
			METRICS.balance_sheet.property_plant_equipment_net,
		"assets.non_current_assets.goodwill": METRICS.balance_sheet.goodwill,
		"assets.non_current_assets.intangible_assets":
			METRICS.balance_sheet.intangible_assets,
		"assets.non_current_assets.total_non_current_assets":
			METRICS.balance_sheet.total_non_current_assets,
		"assets.total_assets": METRICS.balance_sheet.total_assets,
		"liabilities.current_liabilities.accounts_payable":
			METRICS.balance_sheet.account_payables,
		"liabilities.current_liabilities.short_term_debt":
			METRICS.balance_sheet.short_term_debt,
		"liabilities.current_liabilities.tax_payable":
			METRICS.balance_sheet.tax_payables,
		"liabilities.current_liabilities.deferred_revenue":
			METRICS.balance_sheet.deferred_revenue,
		"liabilities.current_liabilities.total_current_liabilities":
			METRICS.balance_sheet.total_current_liabilities,
		"liabilities.non_current_liabilities.long_term_debt":
			METRICS.balance_sheet.long_term_debt,
		"liabilities.non_current_liabilities.total_non_current_liabilities":
			METRICS.balance_sheet.total_non_current_liabilities,
		"liabilities.total_liabilities": METRICS.balance_sheet.total_liabilities,
		"shareholders_equity.common_stock": METRICS.balance_sheet.common_stock,
		"shareholders_equity.retained_earnings":
			METRICS.balance_sheet.retained_earnings,
		"shareholders_equity.total_shareholders_equity":
			METRICS.balance_sheet.total_stockholders_equity,
	},
	cash_flow: {
		"operating_activities.stock_based_compensation":
			METRICS.cash_flow.stock_based_compensation,
		"operating_activities.accounts_receivable":
			METRICS.cash_flow.change_in_receivables,
		"operating_activities.accounts_payable":
			METRICS.cash_flow.change_in_payables,
		"operating_activities.operating_cash_flow":
			METRICS.cash_flow.operating_cash_flow,
		"investing_activities.capital_expenditures":
			METRICS.cash_flow.capital_expenditure,
		"investing_activities.net_acquisitions":
			METRICS.cash_flow.acquisitions_net,
		"investing_activities.purchase_of_investments":
			METRICS.cash_flow.purchases_of_investments,
		"investing_activities.sale_of_investments":
			METRICS.cash_flow.sales_maturities_of_investments,
		"investing_activities.investing_cash_flow":
			METRICS.cash_flow.net_cash_from_investing,
		"financing_activities.long_term_debt_payments":
			METRICS.cash_flow.debt_repayment,
		"financing_activities.common_stock_issuance":
			METRICS.cash_flow.common_stock_issued,
		"financing_activities.common_stock_repurchase":
			METRICS.cash_flow.common_stock_repurchased,
		"financing_activities.common_dividends": METRICS.cash_flow.dividends_paid,
		"financing_activities.financing_cash_flow":
			METRICS.cash_flow.net_cash_from_financing,
		end_cash_position: METRICS.cash_flow.cash_at_end_of_period,
		free_cash_flow: METRICS.cash_flow.free_cash_flow,
	},
};

// Which statement owns each canonical metric, inverted from FIELD_MAPS so a
// point key routes to exactly one endpoint. Built once at module load; a metric
// mapped in two statements would collide here, which is why FIELD_MAPS keeps
// each canonical metric to a single statement (net_income, echoed under the cash
// flow's operating_activities, is deliberately mapped only under income).
const METRIC_ENDPOINTS: Record<string, StatementEndpoint> = (() => {
	const index: Record<string, StatementEndpoint> = {};
	for (const endpoint of Object.keys(FIELD_MAPS) as StatementEndpoint[]) {
		for (const metric of Object.values(FIELD_MAPS[endpoint])) {
			if (index[metric] !== undefined) {
				throw new Error(
					`Twelve Data metric "${metric}" is mapped by both ${index[metric]} and ${endpoint}`,
				);
			}
			index[metric] = endpoint;
		}
	}
	return index;
})();

// The `price` metric, served on both the range path (a series) and the point
// path (one fact per day, the spot close).
const PRICE_METRIC = "price";

// How many daily bars to pull for the price point path. ~400 trading days is a
// little over a year, enough to cover yesterday (and recent days) across any run
// of weekends/holidays, without hoarding the whole 5000-bar history as point
// rows — the range path is where deep history lives.
const PRICE_POINT_OUTPUT = 400;

// This provider's source tag, stamped onto every listing it returns (see
// TickerListing.source). Matches the "twelvedata" key in providers/index.ts.
const SOURCE = ProviderSource.TwelveData;

const DEFAULT_BASE_URL = "https://api.twelvedata.com";

// `/time_series` caps `outputsize` at 5000 bars; pull the maximum so one call
// warms as much daily history as the plan allows and the cache serves every
// sub-window from it (the read key's from/to are deliberately ignored).
const MAX_TIME_SERIES_OUTPUT = 5000;

// Default number of fundamentals reports to request per `period`. Twelve Data's
// default is 6; a few more keeps a couple extra years of statements warm in the
// one call. Overridable via options.
const DEFAULT_FUNDAMENTALS_OUTPUT = 20;

// How many listings to request per universe page, and the hard cap on pages so a
// paginated catalog (Twelve Data lists tens of thousands of symbols) can never
// loop unbounded. Both overridable; the page loop also stops as soon as the
// accumulated count reaches the total the endpoint reports.
const DEFAULT_LIST_PAGE_SIZE = 5000;
const DEFAULT_LIST_MAX_PAGES = 50;

export type TwelveDataProviderOptions = {
	apiKey: string;
	// Defaults to the documented API host. Overridable for a proxy.
	baseUrl?: string;
	// How many fundamentals reports to pull per `period` (annual / quarterly).
	// Defaults to DEFAULT_FUNDAMENTALS_OUTPUT.
	fundamentalsOutputSize?: number;
	// Universe pagination controls (see the DEFAULT_LIST_* constants).
	listPageSize?: number;
	listMaxPages?: number;
	// Injectable for tests; defaults to the global fetch (Node 18+ / browser).
	fetchImpl?: typeof fetch;
	// When true, log each request URL (apikey redacted) and its raw response body
	// to stderr before parsing. Handy for inspecting the API shape by hand.
	verbose?: boolean;
};

// Twelve Data returns time-series numbers as strings and fundamentals numbers as
// JSON numbers; accept either and reject anything non-finite so the caller skips
// it rather than storing a NaN.
function toNumber(value: unknown): number | undefined {
	if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
	if (typeof value === "string" && value.trim() !== "") {
		const n = Number(value);
		return Number.isFinite(n) ? n : undefined;
	}
	return undefined;
}

// Walk a dotted FIELD_MAPS path (`operating_expense.research_and_development`)
// into a nested statement record and return the leaf as a number, or undefined
// if any segment is missing or the leaf isn't a finite number.
function getNested(obj: unknown, path: string): number | undefined {
	let cur: unknown = obj;
	for (const segment of path.split(".")) {
		if (cur === null || typeof cur !== "object") return undefined;
		cur = (cur as Record<string, unknown>)[segment];
	}
	return toNumber(cur);
}

// A fundamentals record carries `year` plus (for quarterly reports) `quarter`.
// The canonical period is `YYYYQ[1-4]` for a quarter and the bare year `YYYY`
// for an annual report (both the forms assertPeriod accepts). Returns undefined
// when the year is unusable so the caller skips the record.
function recordToPeriod(row: Record<string, unknown>): Period | undefined {
	const year = toNumber(row.year);
	if (year === undefined) return undefined;
	const quarter = toNumber(row.quarter);
	if (quarter !== undefined && quarter >= 1 && quarter <= 4) {
		return `${year}Q${quarter}` as Period;
	}
	return `${year}` as Period;
}

// One `/time_series` value -> the canonical PriceBar both providers write. Twelve
// Data returns every field as a string and dates a daily bar as `YYYY-MM-DD`
// (intraday bars carry a time too, so slice to the date). A bar without a date or
// a usable close is dropped. Twelve Data's base series is unadjusted, so
// `adjClose` stays undefined.
function valueToPriceBar(row: Record<string, unknown>): PriceBar | undefined {
	const date =
		typeof row.datetime === "string" ? row.datetime.slice(0, 10) : undefined;
	const close = toNumber(row.close);
	if (date === undefined || close === undefined) return undefined;
	return {
		date,
		open: toNumber(row.open),
		high: toNumber(row.high),
		low: toNumber(row.low),
		close,
		volume: toNumber(row.volume),
	};
}

// Twelve Data's composition `top_holdings`: [{ symbol, name, weight }], weight a
// fraction of net assets (0.0592 = 5.92%). Symbols are normalized (BRK.B ->
// BRK_B) so a holding can be fed straight back in as a ticker; a row without a
// usable symbol or weight is dropped. Returns undefined (not []) when the field
// is missing entirely so the caller can tell "not an ETF" from "holds nothing".
function parseHoldings(value: unknown): Holding[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const holdings: Holding[] = [];
	for (const raw of value as Record<string, unknown>[]) {
		const symbol = typeof raw.symbol === "string" ? raw.symbol : "";
		const weight = toNumber(raw.weight);
		if (!symbol || weight === undefined) continue;
		const name =
			typeof raw.name === "string" && raw.name !== "" ? raw.name : undefined;
		holdings.push({ symbol: normalizeSymbol(symbol), name, weight });
	}
	return holdings;
}

// Twelve Data's composition `major_market_sectors`: [{ sector, weight }]. The
// label is free-text ("Technology"); snake_case it so the DSL never sees a
// string with a space and the same sector from another provider can be made to
// land on the same name later.
function parseSectors(value: unknown): SectorWeight[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const sectors: SectorWeight[] = [];
	for (const raw of value as Record<string, unknown>[]) {
		const label = typeof raw.sector === "string" ? raw.sector : "";
		const weight = toNumber(raw.weight);
		if (!label || weight === undefined) continue;
		sectors.push({ sector: snakeCase(label), weight });
	}
	return sectors;
}

function snakeCase(label: string): string {
	return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

// Twelve Data's reference catalogs carry a free-text `type` ("Common Stock",
// "ETF", "Preferred Stock", ...) -> our normalized TickerType. Anything
// unrecognized (or missing) becomes "other" so a new class is never silently
// dropped.
function normalizeType(raw: unknown): TickerType {
	const t = typeof raw === "string" ? raw.toLowerCase() : "";
	if (t.includes("etf")) return TickerType.Etf;
	if (t.includes("fund")) return TickerType.Fund;
	if (t.includes("trust")) return TickerType.Trust;
	if (t.includes("stock") || t.includes("share") || t === "common stock") {
		return TickerType.Stock;
	}
	return TickerType.Other;
}

export class TwelveDataTickerDataProvider implements TickerDataProvider {
	private readonly apiKey: string;
	private readonly baseUrl: string;
	private readonly fundamentalsOutputSize: number;
	private readonly listPageSize: number;
	private readonly listMaxPages: number;
	private readonly fetchImpl: typeof fetch;
	private readonly verbose: boolean;

	constructor(options: TwelveDataProviderOptions) {
		if (!options.apiKey) {
			throw new Error("TwelveDataTickerDataProvider requires an apiKey");
		}
		this.apiKey = options.apiKey;
		this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
		this.fundamentalsOutputSize =
			options.fundamentalsOutputSize ?? DEFAULT_FUNDAMENTALS_OUTPUT;
		this.listPageSize = options.listPageSize ?? DEFAULT_LIST_PAGE_SIZE;
		this.listMaxPages = options.listMaxPages ?? DEFAULT_LIST_MAX_PAGES;
		this.fetchImpl = options.fetchImpl ?? fetch;
		this.verbose = options.verbose ?? false;
	}

	fetch(key: PointTickerMetricKey): Promise<PointEntry[]>;
	fetch(key: RangedTickerMetricKey): Promise<RangeEntry[]>;
	fetch(query: TickersQuery): Promise<TickersEntry[]>;
	async fetch(
		key: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery,
	): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]> {
		if (isTickersQuery(key)) {
			// Providers only ever source the whole universe; a `tickers.etf` class
			// filter is a cache-side read concern, so any tickers query fetches the
			// full listing and stores it under the bare key.
			return [{ key: TICKERS_QUERY, value: await this.fetchTickers() }];
		}
		if (isRangedKey(key)) {
			return this.fetchRange(key);
		}
		return this.fetchPoint(key);
	}

	// Not yet implemented: Twelve Data's time_series is single-symbol on the plans
	// this provider targets, so a batch would just be N single fetches with no
	// win. Throws until there's a reason to add it.
	fetchBatch(_keys: AllTickerMetricKey[]): Promise<WriteEntry[]> {
		throw new Error("TwelveDataTickerDataProvider does not implement fetchBatch yet");
	}

	// ---- point (fundamentals / ETF) path ----

	private async fetchPoint(key: PointTickerMetricKey): Promise<PointEntry[]> {
		const { ticker, metric } = parsePointKey(key);
		// ETF facts come from their own endpoint and, unlike a statement, are
		// period-less — a separate path rather than a fourth FIELD_MAPS entry.
		if (isEtfMetric(metric)) return this.fetchEtfComposition(ticker);
		// `price` is a point-in-time market metric, not a statement line: it comes
		// from the daily series, one point entry per trading day.
		if (isMarketMetric(metric)) return this.fetchPricePoints(ticker);
		const endpoint = METRIC_ENDPOINTS[metric];
		if (endpoint === undefined) {
			throw new Error(
				`Twelve Data provider has no statement for point metric "${metric}" (key ${key})`,
			);
		}

		// Annual and quarterly reports come from separate `period=` requests, so
		// fetch both and fan them out together — a caller naming either period
		// spelling (`2023` or `2023Q3`) is then served from the one cache line.
		const [annual, quarterly] = await Promise.all([
			this.fetchStatement(endpoint, ticker, "annual"),
			this.fetchStatement(endpoint, ticker, "quarterly"),
		]);
		return [...annual, ...quarterly];
	}

	// One statement document (every report for the given period) fans out into one
	// entry per (metric, period) cell — the co-fetch that makes the call pay for
	// itself. Only the paths mapped for this statement become entries.
	private async fetchStatement(
		endpoint: StatementEndpoint,
		ticker: string,
		period: "annual" | "quarterly",
	): Promise<PointEntry[]> {
		const url = this.url(`/${endpoint}`, {
			symbol: ticker,
			period,
			outputsize: String(this.fundamentalsOutputSize),
		});
		const doc = (await this.getJson(url)) as Record<string, unknown>;
		const rows = doc[endpoint];
		if (!Array.isArray(rows)) {
			throw new Error(
				`Twelve Data ${endpoint} for ${ticker} had no "${endpoint}" array`,
			);
		}

		const fieldMap = FIELD_MAPS[endpoint];
		const entries: PointEntry[] = [];
		for (const row of rows as Record<string, unknown>[]) {
			const reportPeriod = recordToPeriod(row);
			if (reportPeriod === undefined) continue;
			for (const [path, canonical] of Object.entries(fieldMap)) {
				const value = getNested(row, path);
				if (value === undefined) continue;
				entries.push({
					key: fundamentalsKey(ticker, canonical, reportPeriod),
					value,
				});
			}
		}
		return entries;
	}

	// ---- ETF composition path ----

	// One `/etfs/world/composition` call carries the fund's basket and sector
	// breakdown, so both ETF list metrics fan out from it and naming either one
	// warms the other. Every fact lands under the LATEST period: an issuer
	// publishes only the current basket (see ETF in metrics.ts).
	//
	// Twelve Data's composition endpoint does not carry the scalar profile facts
	// (net_assets, expense_ratio, ...) — those live on the heavier `/etfs/world`
	// endpoint — so this provider serves holdings and sectors only; a caller
	// asking for a scalar ETF metric gets a miss rather than a wrong number.
	private async fetchEtfComposition(ticker: string): Promise<PointEntry[]> {
		const url = this.url("/etfs/world/composition", { symbol: ticker });
		const doc = (await this.getJson(url)) as Record<string, unknown>;
		const composition = (doc.etf as Record<string, unknown> | undefined)
			?.composition as Record<string, unknown> | undefined;

		const entries: PointEntry[] = [];
		const emit = (metric: EtfMetric, value: unknown): void => {
			// A field the fund doesn't report parses to undefined; skip it rather
			// than store a null the DSL would trip on.
			if (value === undefined) return;
			entries.push({
				key: fundamentalsKey(ticker, metric, LATEST_PERIOD),
				value,
			});
		};

		emit(ETF.holdings, parseHoldings(composition?.top_holdings));
		emit(ETF.sectors, parseSectors(composition?.major_market_sectors));

		// Asked for the composition of something that isn't an ETF (a plain stock,
		// a bad symbol), Twelve Data answers with an empty / error-shaped body, so
		// an empty fan-out is the only signal we get. Say so, instead of caching
		// nothing and reporting a miss forever.
		if (entries.length === 0) {
			throw new Error(
				`Twelve Data /etfs/world/composition returned no basket for "${ticker}" — not an ETF, or an unknown symbol`,
			);
		}
		return entries;
	}

	// ---- price point path ----

	// A spot price as point facts: pull roughly the last year of daily bars and
	// fan them out one point fact per CALENDAR day (`TICKER.price.YYYY-MM-DD` ->
	// that day's close, forward-filled over weekends/holidays; see
	// pricePointEntries). Unlike the range path (which hoards the whole history
	// under one key), the point path files each day under its own key, so a read
	// for any cached day is a plain point hit. A bare `AAPL.price` resolves to
	// yesterday, which this window covers. The requested key's day is ignored and
	// the window always fetched, for the same reason the range path ignores
	// from/to: one call warms the neighbourhood, so a later nearby day is cached.
	private async fetchPricePoints(ticker: string): Promise<PointEntry[]> {
		const url = this.url("/time_series", {
			symbol: ticker,
			interval: "1day",
			outputsize: String(PRICE_POINT_OUTPUT),
		});
		const doc = (await this.getJson(url)) as Record<string, unknown>;
		const values = doc.values;
		if (!Array.isArray(values)) {
			throw new Error(
				`Twelve Data /time_series for ${ticker} had no "values" array`,
			);
		}

		const bars: PriceBar[] = [];
		for (const row of values as Record<string, unknown>[]) {
			const bar = valueToPriceBar(row);
			if (bar !== undefined) bars.push(bar);
		}
		// Forward-fill to one fact per calendar day so weekends/holidays resolve to
		// the prior close rather than a miss (see pricePointEntries).
		return pricePointEntries(ticker, PRICE_METRIC, bars);
	}

	// ---- range (price) path ----

	// Like a fundamentals fetch, we pull as much daily history as `/time_series`
	// allows (outputsize caps at 5000) and let the cache serve any sub-window from
	// it — so the read key's from/to are deliberately ignored. The whole series is
	// one entry under the bare (windowless) daily key.
	private async fetchRange(key: RangedTickerMetricKey): Promise<RangeEntry[]> {
		const { ticker, metric, granularity } = parseRangeKey(key);
		if (metric !== PRICE_METRIC) {
			throw new Error(
				`Twelve Data provider only serves the "${PRICE_METRIC}" range metric, got "${metric}" (key ${key})`,
			);
		}
		if (granularity !== undefined && granularity !== Granularity.Daily) {
			// We only request the 1day interval; weekly/monthly would need a
			// different `interval`. Fail loudly rather than lie.
			throw new Error(
				`Twelve Data provider only serves daily "${PRICE_METRIC}", got granularity "${granularity}"`,
			);
		}

		const url = this.url("/time_series", {
			symbol: ticker,
			interval: "1day",
			outputsize: String(MAX_TIME_SERIES_OUTPUT),
		});
		const doc = (await this.getJson(url)) as Record<string, unknown>;
		const values = doc.values;
		if (!Array.isArray(values)) {
			throw new Error(
				`Twelve Data /time_series for ${ticker} had no "values" array`,
			);
		}

		// Normalize to the canonical PriceBar shape so a Twelve-Data-warmed series
		// is byte-identical to an FMP-warmed one; bars without a date/close are
		// dropped.
		const bars: PriceBar[] = [];
		for (const row of values as Record<string, unknown>[]) {
			const bar = valueToPriceBar(row);
			if (bar !== undefined) bars.push(bar);
		}
		const canonical = priceRangeKey(
			ticker,
			PRICE_METRIC,
			undefined,
			undefined,
			Granularity.Daily,
		);
		return [{ key: canonical, value: bars }];
	}

	// ---- universe (symbol list) path ----

	// The investable universe is the union of Twelve Data's stock catalog
	// (`/stocks`, flat `{ data }`) and its ETF catalog (`/etfs/list`, nested
	// `{ result: { list } }`). Both are paginated; each is pulled page by page up
	// to listMaxPages, stopping early once the accumulated count reaches the total
	// the endpoint reports. A symbol carried by both lands once (ETF type wins,
	// since the ETF catalog is authoritative about fund-ness).
	private async fetchTickers(): Promise<TickerListing[]> {
		const bySymbol = new Map<string, TickerListing>();

		const stocks = await this.fetchList(
			"/stocks",
			(doc) => ({
				rows: Array.isArray(doc.data) ? (doc.data as Record<string, unknown>[]) : [],
				total: toNumber(doc.count),
			}),
		);
		for (const row of stocks) {
			const listing = this.rowToListing(row, (r) => normalizeType(r.type));
			if (listing) bySymbol.set(listing.symbol, listing);
		}

		const etfs = await this.fetchList("/etfs/list", (doc) => {
			const result = doc.result as Record<string, unknown> | undefined;
			return {
				rows: Array.isArray(result?.list)
					? (result!.list as Record<string, unknown>[])
					: [],
				total: toNumber(result?.count),
			};
		});
		for (const row of etfs) {
			// Everything in the ETF catalog is an ETF regardless of a `type` field.
			const listing = this.rowToListing(row, () => TickerType.Etf);
			if (listing) bySymbol.set(listing.symbol, listing);
		}

		return [...bySymbol.values()];
	}

	// Page through a list endpoint until the endpoint's reported total is reached
	// or listMaxPages pages have been pulled, whichever comes first. `extract`
	// adapts the endpoint's wrapper shape to a flat { rows, total }.
	private async fetchList(
		path: string,
		extract: (doc: Record<string, unknown>) => {
			rows: Record<string, unknown>[];
			total: number | undefined;
		},
	): Promise<Record<string, unknown>[]> {
		const all: Record<string, unknown>[] = [];
		for (let page = 1; page <= this.listMaxPages; page++) {
			const url = this.url(path, {
				outputsize: String(this.listPageSize),
				page: String(page),
			});
			const doc = (await this.getJson(url)) as Record<string, unknown>;
			const { rows, total } = extract(doc);
			all.push(...rows);
			// Stop when a page comes back short (last page) or we've reached the
			// reported total — either way there is nothing more to page.
			if (rows.length === 0 || rows.length < this.listPageSize) break;
			if (total !== undefined && all.length >= total) break;
		}
		return all;
	}

	private rowToListing(
		row: Record<string, unknown>,
		typeOf: (row: Record<string, unknown>) => TickerType,
	): TickerListing | undefined {
		const symbol = row.symbol;
		if (typeof symbol !== "string" || symbol === "") return undefined;
		const name = row.name;
		const exchange = row.exchange;
		return {
			symbol: normalizeSymbol(symbol),
			source: [SOURCE],
			name: typeof name === "string" ? name : undefined,
			exchange: typeof exchange === "string" ? exchange : undefined,
			type: typeOf(row),
		};
	}

	// ---- http ----

	private url(path: string, query: Record<string, string> = {}): string {
		const params = new URLSearchParams({ ...query, apikey: this.apiKey });
		return `${this.baseUrl}${path}?${params.toString()}`;
	}

	private async getJson(url: string): Promise<unknown> {
		if (this.verbose) {
			// Redact the apikey so logs are safe to paste.
			console.error(
				`[twelvedata] GET ${url.replace(/(apikey=)[^&]*/, "$1***")}`,
			);
		}
		const res = await this.fetchImpl(url);
		// Read the body once as text so we can log it verbatim (including error
		// bodies) before attempting to parse.
		const text = await res.text();
		if (this.verbose) {
			console.error(`[twelvedata] ${res.status} response:\n${text}`);
		}
		if (!res.ok) {
			throw new Error(`Twelve Data request failed ${res.status}: ${text}`);
		}
		let body: unknown;
		try {
			body = JSON.parse(text);
		} catch {
			throw new Error(`Twelve Data returned a non-JSON body: ${text}`);
		}
		// Twelve Data signals problems (bad symbol, throttling, plan limits) with an
		// error envelope — sometimes on a 200 — carrying `status: "error"` and a
		// `code` / `message`. Surface the message instead of mistaking it for data.
		if (body && typeof body === "object" && !Array.isArray(body)) {
			const obj = body as Record<string, unknown>;
			if (obj.status === "error") {
				throw new Error(
					`Twelve Data error ${obj.code ?? ""}: ${obj.message ?? text}`.trim(),
				);
			}
		}
		return body;
	}
}
