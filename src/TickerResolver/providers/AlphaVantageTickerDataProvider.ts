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
	LATEST_PERIOD,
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
	Holding,
	SectorWeight,
} from "../metrics";

// A TickerDataProvider backed by Alpha Vantage (alphavantage.co).
//
// Like the FMP provider it honours the single-in / many-out contract in
// TickerDataProvider.ts: the caller names one fact, we fetch the whole Alpha
// Vantage statement that contains it, and hand back every neighbour in the same
// document as a canonical entry so the cache can store the whole "cache line" at
// once.
//
//   VOO.net_income.2023Q3   -> GET /query?function=INCOME_STATEMENT&symbol=VOO
//                              -> revenue, gross_profit, ... for every annual
//                                 (period `2023`) and quarterly (period
//                                 `2023Q3`) report returned, each an entry.
//
// This provider only serves the point (fundamentals) path today; range keys
// (price series) throw. Add TIME_SERIES_* later if needed.
//
// Two things differ from the FMP provider and drive this file's shape:
//
//   1. Field names. Alpha Vantage names the same concepts differently from FMP
//      (`totalRevenue`, `totalShareholderEquity`, `operatingCashflow`). To keep
//      the cache provider-agnostic — a fact from Alpha Vantage must land on the
//      SAME canonical key as the same fact from FMP — we map field -> metric
//      through explicit tables (FIELD_MAPS) rather than a generic camelToSnake.
//      A field with no mapping is simply not emitted, so metadata never leaks.
//
//   2. Value & period shape. Alpha Vantage returns every number as a STRING
//      (with the literal "None" for missing), and dates each report by its
//      `fiscalDateEnding` (an ISO date) rather than a `period: "Q3"` label. We
//      parse the strings and derive the canonical quarter from the date.

// The three fundamentals statements Alpha Vantage exposes per ticker, as the
// `function` query param that selects each.
type AvFunction = "INCOME_STATEMENT" | "BALANCE_SHEET" | "CASH_FLOW";

// Alpha Vantage field name -> canonical snake_case metric (see readme.md), one
// map per statement. Canonical names are chosen to match the FMP provider so
// both providers write the same cache keys. A field absent from its statement's
// map is skipped — that's how statement metadata (fiscalDateEnding,
// reportedCurrency, ...) is kept out of the fact stream without a deny-list.
const FIELD_MAPS: Record<AvFunction, Record<string, Metric>> = {
	INCOME_STATEMENT: {
		totalRevenue: METRICS.income_statement.revenue,
		costOfRevenue: METRICS.income_statement.cost_of_revenue,
		grossProfit: METRICS.income_statement.gross_profit,
		researchAndDevelopment:
			METRICS.income_statement.research_and_development_expenses,
		sellingGeneralAndAdministrative:
			METRICS.income_statement.selling_general_and_administrative_expenses,
		operatingExpenses: METRICS.income_statement.operating_expenses,
		operatingIncome: METRICS.income_statement.operating_income,
		interestIncome: METRICS.income_statement.interest_income,
		interestExpense: METRICS.income_statement.interest_expense,
		depreciationAndAmortization:
			METRICS.income_statement.depreciation_and_amortization,
		ebitda: METRICS.income_statement.ebitda,
		incomeBeforeTax: METRICS.income_statement.income_before_tax,
		incomeTaxExpense: METRICS.income_statement.income_tax_expense,
		netIncome: METRICS.income_statement.net_income,
	},
	BALANCE_SHEET: {
		cashAndCashEquivalentsAtCarryingValue:
			METRICS.balance_sheet.cash_and_cash_equivalents,
		shortTermInvestments: METRICS.balance_sheet.short_term_investments,
		cashAndShortTermInvestments:
			METRICS.balance_sheet.cash_and_short_term_investments,
		currentNetReceivables: METRICS.balance_sheet.net_receivables,
		inventory: METRICS.balance_sheet.inventory,
		totalCurrentAssets: METRICS.balance_sheet.total_current_assets,
		propertyPlantEquipment:
			METRICS.balance_sheet.property_plant_equipment_net,
		goodwill: METRICS.balance_sheet.goodwill,
		intangibleAssets: METRICS.balance_sheet.intangible_assets,
		totalNonCurrentAssets: METRICS.balance_sheet.total_non_current_assets,
		totalAssets: METRICS.balance_sheet.total_assets,
		currentAccountsPayable: METRICS.balance_sheet.account_payables,
		shortTermDebt: METRICS.balance_sheet.short_term_debt,
		deferredRevenue: METRICS.balance_sheet.deferred_revenue,
		totalCurrentLiabilities:
			METRICS.balance_sheet.total_current_liabilities,
		longTermDebt: METRICS.balance_sheet.long_term_debt,
		totalNonCurrentLiabilities:
			METRICS.balance_sheet.total_non_current_liabilities,
		totalLiabilities: METRICS.balance_sheet.total_liabilities,
		commonStock: METRICS.balance_sheet.common_stock,
		commonStockSharesOutstanding: METRICS.balance_sheet.shares_outstanding,
		retainedEarnings: METRICS.balance_sheet.retained_earnings,
		totalShareholderEquity:
			METRICS.balance_sheet.total_stockholders_equity,
	},
	CASH_FLOW: {
		operatingCashflow: METRICS.cash_flow.operating_cash_flow,
		capitalExpenditures: METRICS.cash_flow.capital_expenditure,
		dividendPayout: METRICS.cash_flow.dividends_paid,
		paymentsForRepurchaseOfCommonStock:
			METRICS.cash_flow.common_stock_repurchased,
		proceedsFromIssuanceOfCommonStock:
			METRICS.cash_flow.common_stock_issued,
		changeInCashAndCashEquivalents: METRICS.cash_flow.net_change_in_cash,
		// netIncome is echoed here too, but it's owned by INCOME_STATEMENT so it's
		// deliberately omitted — each canonical metric is served by one statement.
	},
};

// Which statement owns each canonical metric, inverted from FIELD_MAPS so a
// point key routes to exactly one function. Built once at module load; a metric
// mapped in two statements would collide here, which is why FIELD_MAPS keeps
// each canonical metric to a single statement.
const METRIC_ENDPOINTS: Record<string, AvFunction> = (() => {
	const index: Record<string, AvFunction> = {};
	for (const fn of Object.keys(FIELD_MAPS) as AvFunction[]) {
		for (const metric of Object.values(FIELD_MAPS[fn])) {
			if (index[metric] !== undefined) {
				throw new Error(
					`Alpha Vantage metric "${metric}" is mapped by both ${index[metric]} and ${fn}`,
				);
			}
			index[metric] = fn;
		}
	}
	return index;
})();

export type AlphaVantageProviderOptions = {
	apiKey: string;
	// Defaults to the documented query host. Overridable for a proxy.
	baseUrl?: string;
	// How much daily price history to request: "compact" (latest 100 bars, free)
	// or "full" (~20 years). `outputsize=full` is a PREMIUM feature on
	// TIME_SERIES_DAILY, so the default is "compact" — the price path works on a
	// free key out of the box, and a premium key opts into full history here.
	outputSize?: "compact" | "full";
	// Injectable for tests; defaults to the global fetch (Node 18+ / browser).
	fetchImpl?: typeof fetch;
	// When true, log each request URL (apikey redacted) and its raw response body
	// to stderr before parsing. Handy for inspecting the API shape by hand.
	verbose?: boolean;
};

const DEFAULT_BASE_URL = "https://www.alphavantage.co/query";

// The only metric served by the range (price) path today.
const PRICE_METRIC = "price";

// One row of Alpha Vantage's `Time Series (Daily)` map -> the canonical PriceBar
// both providers write. Alpha Vantage numbers its fields ("1. open", "4. close",
// ...) and returns them as strings; volume is field 5 on the free TIME_SERIES_DAILY
// and field 6 on the premium adjusted variant, so read either. `adjusted close`
// exists only on the adjusted function, so `adjClose` stays undefined on the free
// tier. A row without a usable close is dropped.
function avBarToPriceBar(
	date: string,
	row: Record<string, unknown>,
): PriceBar | undefined {
	const close = parseAvNumber(row["4. close"]);
	if (close === undefined) return undefined;
	return {
		date,
		open: parseAvNumber(row["1. open"]),
		high: parseAvNumber(row["2. high"]),
		low: parseAvNumber(row["3. low"]),
		close,
		adjClose: parseAvNumber(row["5. adjusted close"]),
		volume: parseAvNumber(row["5. volume"]) ?? parseAvNumber(row["6. volume"]),
	};
}

// Alpha Vantage dates each report by the last day of its fiscal quarter
// (`fiscalDateEnding: "2023-09-30"`). Derive the canonical `YYYYQ[1-4]` from the
// month: Jan–Mar -> Q1, Apr–Jun -> Q2, Jul–Sep -> Q3, Oct–Dec -> Q4.
function fiscalDateToQuarter(date: unknown): string | undefined {
	if (typeof date !== "string") return undefined;
	const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
	if (!m) return undefined;
	const year = m[1];
	const month = Number(m[2]);
	if (month < 1 || month > 12) return undefined;
	const quarter = Math.ceil(month / 3);
	return `${year}Q${quarter}`;
}

// The annual counterpart to `fiscalDateToQuarter`: an `annualReports` entry is
// filed under the bare fiscal year (`2023-12-31` -> `2023`), the canonical
// annual period spelling (see assertPeriod in TickerResolver).
function fiscalDateToYear(date: unknown): string | undefined {
	if (typeof date !== "string") return undefined;
	const m = /^(\d{4})-\d{2}-\d{2}$/.exec(date);
	return m ? m[1] : undefined;
}

// Alpha Vantage returns every numeric field as a string, using the literal
// "None" (and occasionally "") for a missing value. Returns undefined for
// anything that isn't a finite number so the caller can skip it.
function parseAvNumber(value: unknown): number | undefined {
	if (typeof value !== "string") return undefined;
	if (value === "" || value === "None") return undefined;
	const n = Number(value);
	return Number.isFinite(n) ? n : undefined;
}

// Alpha Vantage spells a boolean as "YES"/"NO" (ETF_PROFILE's `leveraged`).
// Anything else is treated as unreported.
function parseAvBoolean(value: unknown): boolean | undefined {
	if (value === "YES") return true;
	if (value === "NO") return false;
	return undefined;
}

// An ISO date passed through as a string (ETF_PROFILE's `inception_date`), or
// undefined if the field is missing or isn't one.
function parseAvDate(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

// ETF_PROFILE's `holdings`: [{ symbol, description, weight }], everything a
// string. Symbols are normalized (BRK.B -> BRK_B) so a holding can be fed back in
// as a ticker, and a row without a usable symbol or weight is dropped — a cash
// line comes through as symbol "n/a", which is not a ticker we could ever
// resolve. Returns undefined (not []) when the field is missing entirely, so the
// caller can tell "not an ETF" from "an ETF holding nothing".
function parseHoldings(value: unknown): Holding[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const holdings: Holding[] = [];
	for (const raw of value as Record<string, unknown>[]) {
		const symbol = typeof raw.symbol === "string" ? raw.symbol : "";
		const weight = parseAvNumber(raw.weight);
		if (!symbol || symbol === "n/a" || weight === undefined) continue;
		const name =
			typeof raw.description === "string" && raw.description !== ""
				? raw.description
				: undefined;
		holdings.push({ symbol: normalizeSymbol(symbol), name, weight });
	}
	return holdings;
}

// ETF_PROFILE's `sectors`: [{ sector, weight }]. The label is free text in caps
// ("INFORMATION TECHNOLOGY"); snake_case it here so the DSL never sees a string
// with a space in it, and so the same sector from another provider can be made
// to land on the same name later.
function parseSectors(value: unknown): SectorWeight[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const sectors: SectorWeight[] = [];
	for (const raw of value as Record<string, unknown>[]) {
		const label = typeof raw.sector === "string" ? raw.sector : "";
		const weight = parseAvNumber(raw.weight);
		if (!label || weight === undefined) continue;
		sectors.push({ sector: snakeCase(label), weight });
	}
	return sectors;
}

function snakeCase(label: string): string {
	return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

// This provider's source tag, stamped onto every listing it returns (see
// TickerListing.source). Matches the "alphavantage" key in providers/index.ts.
const SOURCE = ProviderSource.AlphaVantage;

// Alpha Vantage's LISTING_STATUS `assetType` -> our normalized TickerType. Its
// universe is only "Stock" and "ETF"; anything else (or missing) becomes
// "other" so an unexpected class is never silently dropped.
function normalizeAvType(raw: string): TickerType {
	switch (raw.toLowerCase()) {
		case "stock":
			return TickerType.Stock;
		case "etf":
			return TickerType.Etf;
		default:
			return TickerType.Other;
	}
}

// Minimal parser for LISTING_STATUS's CSV body. Alpha Vantage emits a plain,
// header-first CSV with no quoting/escaping in these columns
// (symbol,name,exchange,assetType,ipoDate,delistingDate,status), so a
// split-on-comma parse is sufficient and avoids a CSV dependency. Returns one
// record per data row, keyed by the header names; blank/short lines are skipped.
function parseListingCsv(text: string): Record<string, string>[] {
	const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
	if (lines.length === 0) return [];
	const header = lines[0].split(",");
	const rows: Record<string, string>[] = [];
	for (let i = 1; i < lines.length; i++) {
		const cells = lines[i].split(",");
		const row: Record<string, string> = {};
		for (let c = 0; c < header.length; c++) {
			row[header[c]] = (cells[c] ?? "").trim();
		}
		rows.push(row);
	}
	return rows;
}

export class AlphaVantageTickerDataProvider implements TickerDataProvider {
	private readonly apiKey: string;
	private readonly baseUrl: string;
	private readonly outputSize: "compact" | "full";
	private readonly fetchImpl: typeof fetch;
	private readonly verbose: boolean;

	constructor(options: AlphaVantageProviderOptions) {
		if (!options.apiKey) {
			throw new Error("AlphaVantageTickerDataProvider requires an apiKey");
		}
		this.apiKey = options.apiKey;
		this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
		this.outputSize = options.outputSize ?? "compact";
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

	// Not yet implemented: Alpha Vantage has no multi-symbol bars endpoint, so a
	// batch would just be N single fetches with no win. Throws until there's a
	// reason to add it.
	fetchBatch(_keys: AllTickerMetricKey[]): Promise<WriteEntry[]> {
		throw new Error("AlphaVantageTickerDataProvider does not implement fetchBatch yet");
	}

	// ---- point (fundamentals) path ----

	private async fetchPoint(key: PointTickerMetricKey): Promise<PointEntry[]> {
		const { ticker, metric } = parsePointKey(key);
		// ETF facts come from their own endpoint, and unlike a statement they are
		// period-less — a separate path rather than a fourth FIELD_MAPS entry.
		if (isEtfMetric(metric)) return this.fetchEtfProfile(ticker);
		const fn = METRIC_ENDPOINTS[metric];
		if (fn === undefined) {
			throw new Error(
				`Alpha Vantage provider has no statement for point metric "${metric}" (key ${key})`,
			);
		}

		const url = this.url({ function: fn, symbol: ticker });
		const doc = await this.getJson(url);

		// Each statement carries two parallel report arrays: `annualReports`
		// (period = fiscal year, e.g. `2023`) and `quarterlyReports` (period =
		// `2023Q3`). A caller naming either period spelling reaches the same
		// statement, so we fan both out in one call rather than re-fetching.
		const annual = (doc as { annualReports?: unknown })?.annualReports;
		const quarterly = (doc as { quarterlyReports?: unknown })
			?.quarterlyReports;
		if (!Array.isArray(annual) && !Array.isArray(quarterly)) {
			throw new Error(
				`Alpha Vantage ${fn} for ${ticker} had neither annualReports nor quarterlyReports array`,
			);
		}

		const fieldMap = FIELD_MAPS[fn];
		const entries: PointEntry[] = [];
		// One statement fans out into one entry per (metric, period) cell — the
		// co-fetch that makes the single call pay for itself. Only the fields
		// mapped for this statement become entries.
		const collect = (
			reports: unknown,
			toPeriod: (date: unknown) => string | undefined,
		): void => {
			if (!Array.isArray(reports)) return;
			for (const report of reports as Record<string, unknown>[]) {
				const period = toPeriod(report.fiscalDateEnding);
				if (period === undefined) continue;
				for (const [field, canonical] of Object.entries(fieldMap)) {
					const value = parseAvNumber(report[field]);
					if (value === undefined) continue;
					entries.push({
						key: fundamentalsKey(ticker, canonical, period),
						value,
					});
				}
			}
		};
		collect(annual, fiscalDateToYear);
		collect(quarterly, fiscalDateToQuarter);
		return entries;
	}

	// ---- range (price) path ----

	// Like a fundamentals fetch, we ask for as much history as the key allows and
	// let the cache serve any sub-window from it — so the read key's from/to are
	// ignored. How much that is depends on the plan: "full" (~20 years) needs a
	// premium key, so the default is "compact" (latest 100 bars) and a premium
	// caller opts into full via `outputSize`. The series comes back as one entry
	// under the bare (windowless) daily key.
	private async fetchRange(
		key: RangedTickerMetricKey,
	): Promise<RangeEntry[]> {
		const { ticker, metric, granularity } = parseRangeKey(key);
		if (metric !== PRICE_METRIC) {
			throw new Error(
				`Alpha Vantage provider only serves the "${PRICE_METRIC}" range metric, got "${metric}" (key ${key})`,
			);
		}
		if (granularity !== undefined && granularity !== Granularity.Daily) {
			// TIME_SERIES_DAILY is a daily series; weekly/monthly would need the
			// TIME_SERIES_WEEKLY/MONTHLY functions. Fail loudly rather than lie.
			throw new Error(
				`Alpha Vantage provider only serves daily "${PRICE_METRIC}", got granularity "${granularity}"`,
			);
		}

		const url = this.url({
			function: "TIME_SERIES_DAILY",
			symbol: ticker,
			outputsize: this.outputSize,
		});
		const doc = (await this.getJson(url)) as Record<string, unknown>;
		const series = doc["Time Series (Daily)"];
		if (series === undefined || typeof series !== "object") {
			throw new Error(
				`Alpha Vantage TIME_SERIES_DAILY for ${ticker} had no "Time Series (Daily)" map`,
			);
		}

		// Normalize to the canonical PriceBar shape so an AV-warmed series is
		// byte-identical to an FMP-warmed one; bars without a usable close are
		// dropped.
		const bars: PriceBar[] = [];
		for (const [date, row] of Object.entries(
			series as Record<string, Record<string, unknown>>,
		)) {
			const bar = avBarToPriceBar(date, row);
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

	// ---- ETF profile (composition) path ----

	// One ETF_PROFILE call carries the fund's whole profile — basket, sector
	// breakdown, and the headline scalars — so every ETF metric fans out from it
	// as its own entry, and naming any one of them warms the rest. That co-fetch
	// is worth more here than anywhere else in this provider: the free tier allows
	// 25 requests a day, and this is one of them.
	//
	// Every fact lands under the LATEST period: Alpha Vantage publishes only the
	// current basket (see ETF in metrics.ts).
	private async fetchEtfProfile(ticker: string): Promise<PointEntry[]> {
		const url = this.url({ function: "ETF_PROFILE", symbol: ticker });
		const doc = (await this.getJson(url)) as Record<string, unknown>;

		const entries: PointEntry[] = [];
		const emit = (metric: EtfMetric, value: unknown): void => {
			// A field the fund doesn't report (AV writes "n/a", "None" or "") parses
			// to undefined; skip it rather than store a null the DSL would trip on.
			if (value === undefined) return;
			entries.push({
				key: fundamentalsKey(ticker, metric, LATEST_PERIOD),
				value,
			});
		};

		emit(ETF.holdings, parseHoldings(doc.holdings));
		emit(ETF.sectors, parseSectors(doc.sectors));
		emit(ETF.net_assets, parseAvNumber(doc.net_assets));
		emit(ETF.expense_ratio, parseAvNumber(doc.net_expense_ratio));
		emit(ETF.dividend_yield, parseAvNumber(doc.dividend_yield));
		emit(ETF.portfolio_turnover, parseAvNumber(doc.portfolio_turnover));
		emit(ETF.inception_date, parseAvDate(doc.inception_date));
		emit(ETF.leveraged, parseAvBoolean(doc.leveraged));

		// Asked for the profile of something that isn't an ETF (a plain stock, a bad
		// symbol), Alpha Vantage answers 200 with an empty object rather than an
		// error — so an empty fan-out is the only signal we get. Say so, instead of
		// caching nothing and reporting a miss forever.
		if (entries.length === 0) {
			throw new Error(
				`Alpha Vantage ETF_PROFILE returned no data for "${ticker}" — not an ETF, or an unknown symbol`,
			);
		}
		return entries;
	}

	// ---- universe (symbol list) path ----

	private async fetchTickers(): Promise<TickerListing[]> {
		// LISTING_STATUS returns a CSV (not JSON) of every active US-listed stock
		// and ETF. `state` defaults to "active"; we omit it to take that default.
		const url = this.url({ function: "LISTING_STATUS" });
		const csv = await this.getText(url);
		const rows = parseListingCsv(csv);

		const listings: TickerListing[] = [];
		for (const row of rows) {
			const symbol = row.symbol;
			// A row without a symbol is unusable; skip rather than emit a blank.
			if (!symbol) continue;
			listings.push({
				symbol: normalizeSymbol(symbol),
				source: [SOURCE],
				name: row.name || undefined,
				exchange: row.exchange || undefined,
				type: normalizeAvType(row.assetType ?? ""),
			});
		}
		return listings;
	}

	// ---- http ----

	private url(query: Record<string, string>): string {
		const params = new URLSearchParams({
			...query,
			apikey: this.apiKey,
		});
		return `${this.baseUrl}?${params.toString()}`;
	}

	// Fetch a raw text body (for CSV endpoints like LISTING_STATUS). Shares the
	// request + verbose-logging + HTTP-error handling with getJson, and still
	// surfaces Alpha Vantage's JSON error envelope: on rate-limit / bad request AV
	// answers 200 with a small JSON object ({"Information": ...}) instead of a CSV,
	// so a body that parses as an object carrying a known flag is thrown, not
	// mistaken for data.
	private async getText(url: string): Promise<string> {
		if (this.verbose) {
			console.error(
				`[alphavantage] GET ${url.replace(/(apikey=)[^&]*/, "$1***")}`,
			);
		}
		const res = await this.fetchImpl(url);
		const text = await res.text();
		if (this.verbose) {
			console.error(`[alphavantage] ${res.status} response:\n${text}`);
		}
		if (!res.ok) {
			throw new Error(`Alpha Vantage request failed ${res.status}: ${text}`);
		}
		if (text.trimStart().startsWith("{")) {
			let body: unknown;
			try {
				body = JSON.parse(text);
			} catch {
				body = undefined;
			}
			if (body && typeof body === "object") {
				const obj = body as Record<string, unknown>;
				for (const flag of ["Error Message", "Note", "Information"]) {
					if (flag in obj) {
						throw new Error(`Alpha Vantage ${flag}: ${obj[flag]}`);
					}
				}
			}
		}
		return text;
	}

	private async getJson(url: string): Promise<unknown> {
		if (this.verbose) {
			// Redact the apikey so logs are safe to paste.
			console.error(
				`[alphavantage] GET ${url.replace(/(apikey=)[^&]*/, "$1***")}`,
			);
		}
		const res = await this.fetchImpl(url);
		// Read the body once as text so we can log it verbatim (including error
		// bodies) before attempting to parse.
		const text = await res.text();
		if (this.verbose) {
			console.error(`[alphavantage] ${res.status} response:\n${text}`);
		}
		if (!res.ok) {
			throw new Error(`Alpha Vantage request failed ${res.status}: ${text}`);
		}
		const body = JSON.parse(text);
		if (body && typeof body === "object") {
			const obj = body as Record<string, unknown>;
			// Alpha Vantage signals problems with a 200 and one of these keys:
			//   "Error Message" — bad symbol / malformed request
			//   "Note"          — throttled (5 req/min, 25 req/day on the free tier)
			//   "Information"    — rate limit reached or a premium-only endpoint
			for (const flag of ["Error Message", "Note", "Information"]) {
				if (flag in obj) {
					throw new Error(`Alpha Vantage ${flag}: ${obj[flag]}`);
				}
			}
		}
		return body;
	}
}
