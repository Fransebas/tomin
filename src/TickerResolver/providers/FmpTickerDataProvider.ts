import {
	TickerDataProvider,
	TickerListing,
	TickerType,
	ProviderSource,
	normalizeSymbol,
} from "../TickerDataProvider";
import {
	TICKERS_QUERY,
	TickersQuery,
	AllTickerMetricKey,
	PointEntry,
	RangeEntry,
	TickersEntry,
	WriteEntry,
	Period,
	PointTickerMetricKey,
	RangedTickerMetricKey,
	fundamentalsKey,
	isRangedKey,
	isTickersQuery,
	parsePointKey,
	parseRangeKey,
	priceRangeKey,
	PriceBar,
	Granularity,
	isoDateFromMillis,
	pricePointEntries,
} from "../models";
import { METRICS, Metric, isMarketMetric } from "../metrics";

// A TickerDataProvider backed by Financial Modeling Prep (financialmodelingprep.com).
//
// It honours the single-in / many-out contract in TickerDataProvider.ts: the
// caller names one fact, we fetch the whole FMP document that contains it, and
// hand back every neighbour in the same document as a canonical entry so the
// cache can store the whole "cache line" at once.
//
//   VOO.net_income.2023Q3   -> GET /income-statement/VOO?period=quarter
//                              -> revenue, gross_profit, eps, ... for every
//                                 quarter FMP returned, each as its own entry.
//
// Routing is by `metric`: METRIC_ENDPOINTS says which statement owns a metric,
// and the cache never learns FMP's URL shapes. Field -> metric translation goes
// through explicit per-statement tables (FIELD_MAPS) mapping FMP's field names
// to our canonical metrics (from metrics.ts), so both providers write the same
// cache keys. A field with no mapping is simply not emitted — statement metadata
// (date, symbol, reportedCurrency, ...) is kept out of the fact stream without a
// deny-list, and a typo in a canonical name is a compile error.

// The three fundamentals documents FMP exposes per ticker. `historical` is the
// price series, reached only through the range path.
type StatementEndpoint =
	"income-statement" | "balance-sheet-statement" | "cash-flow-statement";

// FMP field name (camelCase, exactly as it appears in the statement JSON) ->
// canonical snake_case metric (see cache/readme.md), one map per statement.
// Canonical names come from METRICS so both providers write the same cache keys.
// A field absent from its statement's map is skipped — that's how statement
// metadata (date, symbol, reportedCurrency, ...) stays out of the fact stream.
const FIELD_MAPS: Record<StatementEndpoint, Record<string, Metric>> = {
	"income-statement": {
		revenue: METRICS.income_statement.revenue,
		costOfRevenue: METRICS.income_statement.cost_of_revenue,
		grossProfit: METRICS.income_statement.gross_profit,
		grossProfitRatio: METRICS.income_statement.gross_margin,
		researchAndDevelopmentExpenses:
			METRICS.income_statement.research_and_development_expenses,
		generalAndAdministrativeExpenses:
			METRICS.income_statement.general_and_administrative_expenses,
		sellingAndMarketingExpenses:
			METRICS.income_statement.selling_and_marketing_expenses,
		sellingGeneralAndAdministrativeExpenses:
			METRICS.income_statement.selling_general_and_administrative_expenses,
		otherExpenses: METRICS.income_statement.other_expenses,
		operatingExpenses: METRICS.income_statement.operating_expenses,
		costAndExpenses: METRICS.income_statement.cost_and_expenses,
		interestIncome: METRICS.income_statement.interest_income,
		interestExpense: METRICS.income_statement.interest_expense,
		depreciationAndAmortization:
			METRICS.income_statement.depreciation_and_amortization,
		ebitda: METRICS.income_statement.ebitda,
		ebitdaratio: METRICS.income_statement.ebitda_margin,
		operatingIncome: METRICS.income_statement.operating_income,
		operatingIncomeRatio: METRICS.income_statement.operating_margin,
		totalOtherIncomeExpensesNet:
			METRICS.income_statement.total_other_income_expenses_net,
		incomeBeforeTax: METRICS.income_statement.income_before_tax,
		incomeBeforeTaxRatio: METRICS.income_statement.pretax_margin,
		incomeTaxExpense: METRICS.income_statement.income_tax_expense,
		netIncome: METRICS.income_statement.net_income,
		netIncomeRatio: METRICS.income_statement.net_margin,
		eps: METRICS.income_statement.eps,
		epsdiluted: METRICS.income_statement.eps_diluted,
		weightedAverageShsOut:
			METRICS.income_statement.weighted_average_shs_out,
		weightedAverageShsOutDil:
			METRICS.income_statement.weighted_average_shs_out_dil,
	},
	"balance-sheet-statement": {
		cashAndCashEquivalents:
			METRICS.balance_sheet.cash_and_cash_equivalents,
		shortTermInvestments: METRICS.balance_sheet.short_term_investments,
		cashAndShortTermInvestments:
			METRICS.balance_sheet.cash_and_short_term_investments,
		netReceivables: METRICS.balance_sheet.net_receivables,
		inventory: METRICS.balance_sheet.inventory,
		totalCurrentAssets: METRICS.balance_sheet.total_current_assets,
		propertyPlantEquipmentNet:
			METRICS.balance_sheet.property_plant_equipment_net,
		goodwill: METRICS.balance_sheet.goodwill,
		intangibleAssets: METRICS.balance_sheet.intangible_assets,
		goodwillAndIntangibleAssets:
			METRICS.balance_sheet.goodwill_and_intangible_assets,
		totalNonCurrentAssets: METRICS.balance_sheet.total_non_current_assets,
		totalAssets: METRICS.balance_sheet.total_assets,
		accountPayables: METRICS.balance_sheet.account_payables,
		shortTermDebt: METRICS.balance_sheet.short_term_debt,
		taxPayables: METRICS.balance_sheet.tax_payables,
		deferredRevenue: METRICS.balance_sheet.deferred_revenue,
		totalCurrentLiabilities:
			METRICS.balance_sheet.total_current_liabilities,
		longTermDebt: METRICS.balance_sheet.long_term_debt,
		totalNonCurrentLiabilities:
			METRICS.balance_sheet.total_non_current_liabilities,
		totalLiabilities: METRICS.balance_sheet.total_liabilities,
		commonStock: METRICS.balance_sheet.common_stock,
		retainedEarnings: METRICS.balance_sheet.retained_earnings,
		totalStockholdersEquity:
			METRICS.balance_sheet.total_stockholders_equity,
		totalLiabilitiesAndStockholdersEquity:
			METRICS.balance_sheet.total_liabilities_and_stockholders_equity,
		totalInvestments: METRICS.balance_sheet.total_investments,
		totalDebt: METRICS.balance_sheet.total_debt,
		netDebt: METRICS.balance_sheet.net_debt,
	},
	"cash-flow-statement": {
		stockBasedCompensation: METRICS.cash_flow.stock_based_compensation,
		changeInWorkingCapital: METRICS.cash_flow.change_in_working_capital,
		accountsReceivables: METRICS.cash_flow.change_in_receivables,
		accountsPayables: METRICS.cash_flow.change_in_payables,
		acquisitionsNet: METRICS.cash_flow.acquisitions_net,
		purchasesOfInvestments: METRICS.cash_flow.purchases_of_investments,
		salesMaturitiesOfInvestments:
			METRICS.cash_flow.sales_maturities_of_investments,
		// FMP misspells this field ("Activites"); the key matches FMP's JSON
		// verbatim while the value carries our corrected canonical name.
		netCashUsedForInvestingActivites:
			METRICS.cash_flow.net_cash_from_investing,
		debtRepayment: METRICS.cash_flow.debt_repayment,
		commonStockIssued: METRICS.cash_flow.common_stock_issued,
		commonStockRepurchased: METRICS.cash_flow.common_stock_repurchased,
		dividendsPaid: METRICS.cash_flow.dividends_paid,
		netCashUsedProvidedByFinancingActivities:
			METRICS.cash_flow.net_cash_from_financing,
		netChangeInCash: METRICS.cash_flow.net_change_in_cash,
		cashAtEndOfPeriod: METRICS.cash_flow.cash_at_end_of_period,
		cashAtBeginningOfPeriod:
			METRICS.cash_flow.cash_at_beginning_of_period,
		operatingCashFlow: METRICS.cash_flow.operating_cash_flow,
		capitalExpenditure: METRICS.cash_flow.capital_expenditure,
		freeCashFlow: METRICS.cash_flow.free_cash_flow,
	},
};

// Which document owns each canonical metric, inverted from FIELD_MAPS so a point
// key routes to exactly one endpoint. Built once at module load; a metric mapped
// in two statements would collide here, which is why FIELD_MAPS keeps each
// canonical metric to a single statement (net_income, echoed in the cash-flow
// document, is deliberately mapped only under income-statement).
const METRIC_ENDPOINTS: Record<string, StatementEndpoint> = (() => {
	const index: Record<string, StatementEndpoint> = {};
	for (const endpoint of Object.keys(FIELD_MAPS) as StatementEndpoint[]) {
		for (const metric of Object.values(FIELD_MAPS[endpoint])) {
			if (index[metric] !== undefined) {
				throw new Error(
					`FMP metric "${metric}" is mapped by both ${index[metric]} and ${endpoint}`,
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

const MS_PER_DAY = 86_400_000;

// This provider's source tag, stamped onto every listing it returns (see
// TickerListing.source). Matches the "fmp" key in providers/index.ts.
const SOURCE = ProviderSource.Fmp;

// FMP's `/stock-list` `type` field -> our normalized TickerType. FMP lowercases
// its type already ("stock", "etf", "trust", "fund"); anything unrecognized (or
// missing) becomes "other" so a new class is never silently dropped.
function normalizeFmpType(raw: unknown): TickerType {
	switch (typeof raw === "string" ? raw.toLowerCase() : "") {
		case "stock":
			return TickerType.Stock;
		case "etf":
			return TickerType.Etf;
		case "trust":
			return TickerType.Trust;
		case "fund":
			return TickerType.Fund;
		default:
			return TickerType.Other;
	}
}

export type FmpProviderOptions = {
	apiKey: string;
	// Defaults to the documented v3 API host. Overridable for a proxy or a
	// different API version; the marketing site (site.financialmodelingprep.com)
	// is not the API host.
	baseUrl?: string;
	// How many quarters / how large a price window to pull per document. FMP caps
	// this per plan; the default keeps a few years of history warm in one call.
	limit?: number;
	// Injectable for tests; defaults to the global fetch (Node 18+ / browser).
	fetchImpl?: typeof fetch;
	// When true, log each request URL (apikey redacted) and its raw response body
	// to stderr before parsing. Handy for inspecting FMP's shape by hand.
	verbose?: boolean;
};

// FMP retired the legacy /api/v3 endpoints (403 "Legacy Endpoint") on
// 2025-08-31. The current API lives under /stable and passes the ticker as a
// `symbol` query param rather than a path segment.
const DEFAULT_BASE_URL = "https://financialmodelingprep.com/stable";
// FMP's free / entry tiers cap `limit` (currently at 5); higher plans allow
// more. Kept low so the provider works out of the box, and overridable via
// FmpProviderOptions.limit for plans that permit deeper history.
const DEFAULT_LIMIT = 1;

// FMP fundamentals docs carry `period` plus a year — `calendarYear` on the
// legacy API, `fiscalYear` on stable. Quarterly docs use `period: "Q3"`, annual
// docs use `period: "FY"`. The canonical segment joins year and quarter for a
// quarter (`2023Q3`) and is the bare year for a full fiscal year (`2023`); both
// forms are the ones documented in the readme's period table.
function fmpRowToPeriod(row: Record<string, unknown>): Period | undefined {
	const year = row.calendarYear ?? row.fiscalYear;
	const period = row.period;
	if (typeof year !== "string" && typeof year !== "number") return undefined;
	if (typeof period !== "string") return undefined;
	if (period === "FY") return `${year}` as Period;
	if (/^Q[1-4]$/.test(period)) return `${year}Q${period.slice(1)}` as Period;
	return undefined;
}

// FMP mostly returns price fields as numbers, but be tolerant of numeric strings
// too; anything that isn't a finite number becomes undefined so the caller skips it.
function toNumber(value: unknown): number | undefined {
	if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
	if (typeof value === "string" && value !== "") {
		const n = Number(value);
		return Number.isFinite(n) ? n : undefined;
	}
	return undefined;
}

// One FMP historical bar -> the canonical PriceBar shape both providers write.
// A bar without a date or a usable close is unusable and dropped. `adjClose` is
// only set when FMP carries an adjusted close (`full` series); it's read from the
// two field names FMP has used across API versions.
function fmpBarToPriceBar(row: Record<string, unknown>): PriceBar | undefined {
	const date = typeof row.date === "string" ? row.date.slice(0, 10) : undefined;
	const close = toNumber(row.close) ?? toNumber(row.price);
	if (date === undefined || close === undefined) return undefined;
	return {
		date,
		open: toNumber(row.open),
		high: toNumber(row.high),
		low: toNumber(row.low),
		close,
		adjClose: toNumber(row.adjClose) ?? toNumber(row.adjustedClose),
		volume: toNumber(row.volume),
	};
}

export class FmpTickerDataProvider implements TickerDataProvider {
	private readonly apiKey: string;
	private readonly baseUrl: string;
	private readonly limit: number;
	private readonly fetchImpl: typeof fetch;
	private readonly verbose: boolean;

	constructor(options: FmpProviderOptions) {
		if (!options.apiKey) {
			throw new Error("FmpTickerDataProvider requires an apiKey");
		}
		this.apiKey = options.apiKey;
		this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
		this.limit = options.limit ?? DEFAULT_LIMIT;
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

	// Not yet implemented: no multi-symbol batch path for FMP today. Throws until
	// there's a reason to add it.
	fetchBatch(_keys: AllTickerMetricKey[]): Promise<WriteEntry[]> {
		throw new Error("FmpTickerDataProvider does not implement fetchBatch yet");
	}

	// ---- point (fundamentals) path ----

	private async fetchPoint(key: PointTickerMetricKey): Promise<PointEntry[]> {
		const { ticker, metric } = parsePointKey(key);
		// `price` is a point-in-time market metric, not a statement line: it comes
		// from the daily price series, one point entry per trading day.
		if (isMarketMetric(metric)) {
			return this.fetchPricePoints(ticker);
		}
		const endpoint = METRIC_ENDPOINTS[metric];
		if (endpoint === undefined) {
			throw new Error(
				`FMP provider has no endpoint for point metric "${metric}" (key ${key})`,
			);
		}

		const url = this.url(`/${endpoint}`, {
			symbol: ticker,
			period: "quarter",
		});
		const rows = await this.getJson(url);
		if (!Array.isArray(rows)) {
			throw new Error(
				`FMP ${endpoint} for ${ticker} did not return an array: ${JSON.stringify(rows)}`,
			);
		}

		// One document (all quarters) fans out into one entry per (metric, period)
		// cell — the co-fetch that makes the single call pay for itself. Only the
		// fields mapped for this statement become entries.
		const fieldMap = FIELD_MAPS[endpoint];
		const entries: PointEntry[] = [];
		for (const row of rows as Record<string, unknown>[]) {
			const period = fmpRowToPeriod(row);
			if (period === undefined) continue;
			for (const [field, canonical] of Object.entries(fieldMap)) {
				entries.push({
					key: fundamentalsKey(ticker, canonical, period),
					value : row[field],
				});
			}
		}
		return entries;
	}

	// A spot price as point facts: pull roughly the last year of daily bars and
	// fan them out one point fact per CALENDAR day (`TICKER.price.YYYY-MM-DD` ->
	// that day's close, forward-filled over weekends/holidays; see
	// pricePointEntries). Unlike the range path (which hoards the whole history
	// under one key), the point path files each day under its own key, so a read
	// for any cached day is a plain point hit. A bare `AAPL.price` resolves to
	// yesterday, which this window covers. We ignore the requested key's day and
	// always fetch the window, for the same reason the range path ignores from/to:
	// one call warms the neighbourhood, so a later nearby day is already cached.
	private async fetchPricePoints(ticker: string): Promise<PointEntry[]> {
		const now = Date.now();
		const to = isoDateFromMillis(now);
		const from = isoDateFromMillis(now - 366 * MS_PER_DAY);
		const url = this.unlimitedUrl(`/historical-price-eod/full`, {
			symbol: ticker,
			from,
			to,
		});
		const doc = await this.getJson(url);
		const historical = Array.isArray(doc)
			? doc
			: (doc as { historical?: unknown[] })?.historical;
		if (!Array.isArray(historical)) {
			throw new Error(
				`FMP historical-price-eod for ${ticker} had no price array`,
			);
		}

		const bars: PriceBar[] = [];
		for (const row of historical as Record<string, unknown>[]) {
			const bar = fmpBarToPriceBar(row);
			if (bar !== undefined) bars.push(bar);
		}
		// Forward-fill to one fact per calendar day so weekends/holidays resolve to
		// the prior close rather than a miss (see pricePointEntries).
		return pricePointEntries(ticker, PRICE_METRIC, bars);
	}

	// ---- range (price) path ----

	private async fetchRange(
		key: RangedTickerMetricKey,
	): Promise<RangeEntry[]> {
		const { ticker, metric, granularity } = parseRangeKey(key);
		if (metric !== PRICE_METRIC) {
			throw new Error(
				`FMP provider only serves the "${PRICE_METRIC}" range metric, got "${metric}" (key ${key})`,
			);
		}
		if (granularity !== undefined && granularity !== Granularity.Daily) {
			// historical-price-full is a daily series; weekly/monthly would need a
			// separate endpoint or downsampling. Fail loudly rather than lie.
			throw new Error(
				`FMP provider only serves daily "${PRICE_METRIC}", got granularity "${granularity}"`,
			);
		}

		// Like a fundamentals fetch, we pull as much history as FMP will give and
		// let the cache serve any sub-window from it — so the read key's from/to are
		// deliberately ignored, and the URL carries NO `limit` (the `limit` param
		// truncates the series to a handful of bars rather than paging it).
		const url = this.unlimitedUrl(`/historical-price-eod/full`, {
			symbol: ticker,
		});
		const doc = await this.getJson(url);
		// stable returns a flat array of daily bars; the legacy API wrapped them in
		// `{ symbol, historical: [...] }`. Accept either.
		const historical = Array.isArray(doc)
			? doc
			: (doc as { historical?: unknown[] })?.historical;
		if (!Array.isArray(historical)) {
			throw new Error(
				`FMP historical-price-eod for ${ticker} had no price array`,
			);
		}

		// Normalize to the canonical PriceBar shape so an FMP-warmed series is
		// byte-identical to an Alpha-Vantage-warmed one; bars without a date/close
		// are dropped. The whole series is one entry under the bare (windowless)
		// daily key — the cache fans it out per day.
		const bars: PriceBar[] = [];
		for (const row of historical as Record<string, unknown>[]) {
			const bar = fmpBarToPriceBar(row);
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

	private async fetchTickers(): Promise<TickerListing[]> {
		// `/stock-list` is FMP's full tradable universe. It is deliberately NOT
		// routed through `url()`: that helper appends `limit`, which would truncate
		// the list to a handful of symbols. The universe call takes no limit.
		const url = this.listUrl("/stock-list");
		const rows = await this.getJson(url);
		if (!Array.isArray(rows)) {
			throw new Error(
				`FMP /stock-list did not return an array: ${JSON.stringify(rows)}`,
			);
		}

		const listings: TickerListing[] = [];
		for (const row of rows as Record<string, unknown>[]) {
			const symbol = row.symbol;
			// A row without a symbol is unusable; skip rather than emit a blank.
			if (typeof symbol !== "string" || symbol === "") continue;
			// FMP's field names vary by API shape: stable uses `companyName`, the
			// legacy list used `name`; likewise `exchange` vs `exchangeShortName`.
			// Accept either so the provider survives both.
			const name = row.companyName ?? row.name;
			const exchange = row.exchange ?? row.exchangeShortName;
			listings.push({
				symbol: normalizeSymbol(symbol),
				source: [SOURCE],
				name: typeof name === "string" ? name : undefined,
				exchange: typeof exchange === "string" ? exchange : undefined,
				type: normalizeFmpType(row.type),
			});
		}
		return listings;
	}

	// ---- http ----

	// Like `url()` but WITHOUT the `limit` param — for endpoints (the symbol list,
	// the full price series) where a limit would truncate the result rather than
	// page it.
	private unlimitedUrl(path: string, query: Record<string, string> = {}): string {
		const params = new URLSearchParams({ ...query, apikey: this.apiKey });
		return `${this.baseUrl}${path}?${params.toString()}`;
	}

	private listUrl(path: string): string {
		return this.unlimitedUrl(path);
	}

	private url(path: string, query: Record<string, string>): string {
		const params = new URLSearchParams({
			...query,
			limit: String(this.limit),
			apikey: this.apiKey,
		});
		return `${this.baseUrl}${path}?${params.toString()}`;
	}

	private async getJson(url: string): Promise<unknown> {
		if (this.verbose) {
			// Redact the apikey so logs are safe to paste.
			console.error(
				`[fmp] GET ${url.replace(/(apikey=)[^&]*/, "$1***")}`,
			);
		}
		const res = await this.fetchImpl(url);
		// Read the body once as text so we can log it verbatim (including error
		// bodies) before attempting to parse.
		const text = await res.text();
		if (this.verbose) {
			console.error(`[fmp] ${res.status} response:\n${text}`);
		}
		if (!res.ok) {
			throw new Error(`FMP request failed ${res.status}: ${text}`);
		}
		// FMP answers some conditions with a 200 and a plain-text (non-JSON) body —
		// notably "Restricted Endpoint: ..." when the endpoint is above the current
		// plan. Surface that verbatim instead of a cryptic JSON.parse SyntaxError.
		let body: unknown;
		try {
			body = JSON.parse(text);
		} catch {
			throw new Error(`FMP returned a non-JSON body: ${text}`);
		}
		// FMP signals some errors with a 200 and an { "Error Message": ... } body.
		if (body && typeof body === "object" && "Error Message" in body) {
			throw new Error(
				`FMP error: ${(body as Record<string, unknown>)["Error Message"]}`,
			);
		}
		return body;
	}
}
