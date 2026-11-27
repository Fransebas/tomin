// Canonical snake_case metric names we support, grouped by the statement that
// owns each. This is the shared vocabulary providers map their own field names
// onto (see providers/*.ts FIELD_MAPS / METRIC_ENDPOINTS) so a fact from any
// source lands on the same cache key. A metric is owned by exactly one
// statement. Key format: cache/readme.md.
//
// Each category is an object rather than an array: the value is the metric name
// itself, so `METRICS.income_statement.revenue === "revenue"`. Referencing a
// metric through this object gives a compile-time-checked name — a typo is a
// type error instead of a silently wrong string.
export const METRICS = {
	income_statement: {
		revenue: "revenue",
		cost_of_revenue: "cost_of_revenue",
		gross_profit: "gross_profit",
		gross_margin: "gross_margin",
		research_and_development_expenses: "research_and_development_expenses",
		general_and_administrative_expenses:
			"general_and_administrative_expenses",
		selling_and_marketing_expenses: "selling_and_marketing_expenses",
		selling_general_and_administrative_expenses:
			"selling_general_and_administrative_expenses",
		other_expenses: "other_expenses",
		operating_expenses: "operating_expenses",
		cost_and_expenses: "cost_and_expenses",
		interest_income: "interest_income",
		interest_expense: "interest_expense",
		depreciation_and_amortization: "depreciation_and_amortization",
		ebitda: "ebitda",
		ebitda_margin: "ebitda_margin",
		operating_income: "operating_income",
		operating_margin: "operating_margin",
		total_other_income_expenses_net: "total_other_income_expenses_net",
		income_before_tax: "income_before_tax",
		pretax_margin: "pretax_margin",
		income_tax_expense: "income_tax_expense",
		net_income: "net_income",
		net_margin: "net_margin",
		eps: "eps",
		eps_diluted: "eps_diluted",
		weighted_average_shs_out: "weighted_average_shs_out",
		weighted_average_shs_out_dil: "weighted_average_shs_out_dil",
	},
	balance_sheet: {
		cash_and_cash_equivalents: "cash_and_cash_equivalents",
		short_term_investments: "short_term_investments",
		cash_and_short_term_investments: "cash_and_short_term_investments",
		net_receivables: "net_receivables",
		inventory: "inventory",
		total_current_assets: "total_current_assets",
		property_plant_equipment_net: "property_plant_equipment_net",
		goodwill: "goodwill",
		intangible_assets: "intangible_assets",
		goodwill_and_intangible_assets: "goodwill_and_intangible_assets",
		total_non_current_assets: "total_non_current_assets",
		total_assets: "total_assets",
		account_payables: "account_payables",
		short_term_debt: "short_term_debt",
		tax_payables: "tax_payables",
		deferred_revenue: "deferred_revenue",
		total_current_liabilities: "total_current_liabilities",
		long_term_debt: "long_term_debt",
		total_non_current_liabilities: "total_non_current_liabilities",
		total_liabilities: "total_liabilities",
		common_stock: "common_stock",
		shares_outstanding: "shares_outstanding",
		retained_earnings: "retained_earnings",
		total_stockholders_equity: "total_stockholders_equity",
		total_liabilities_and_stockholders_equity:
			"total_liabilities_and_stockholders_equity",
		total_investments: "total_investments",
		total_debt: "total_debt",
		net_debt: "net_debt",
	},
	cash_flow: {
		stock_based_compensation: "stock_based_compensation",
		change_in_working_capital: "change_in_working_capital",
		change_in_receivables: "change_in_receivables",
		change_in_payables: "change_in_payables",
		acquisitions_net: "acquisitions_net",
		purchases_of_investments: "purchases_of_investments",
		sales_maturities_of_investments: "sales_maturities_of_investments",
		net_cash_from_investing: "net_cash_from_investing",
		debt_repayment: "debt_repayment",
		common_stock_issued: "common_stock_issued",
		common_stock_repurchased: "common_stock_repurchased",
		dividends_paid: "dividends_paid",
		net_cash_from_financing: "net_cash_from_financing",
		net_change_in_cash: "net_change_in_cash",
		cash_at_end_of_period: "cash_at_end_of_period",
		cash_at_beginning_of_period: "cash_at_beginning_of_period",
		operating_cash_flow: "operating_cash_flow",
		capital_expenditure: "capital_expenditure",
		free_cash_flow: "free_cash_flow",
	},
} as const;

// ---- ETF: facts about a fund itself, not about a company's filings ----
//
// A separate const rather than a fourth group inside METRICS, because these
// break both invariants a statement metric carries:
//
//   1. Not period-addressable. An issuer publishes only the CURRENT basket, so
//      there is no `VOO.holdings.2025Q1` — every ETF fact is filed under the
//      reserved LATEST period (see models.ts). A real history would mean parsing
//      SEC N-PORT filings; until then asking for one is an error, not an empty
//      result.
//   2. Not all scalar. `holdings` and `sectors` are lists (Holding[] /
//      SectorWeight[]); a statement metric is always a number.
//
// Keeping them out of METRICS means `Statement` and `Metric` keep meaning what
// they meant before — a caller holding a `Metric` can still assume "scalar, has
// a fiscal period". They still share the one metric vocabulary through GROUPS
// below, so `isMetric` and key validation don't have to know the difference.
export const ETF = {
	holdings: "holdings",
	sectors: "sectors",
	net_assets: "net_assets",
	expense_ratio: "expense_ratio",
	dividend_yield: "dividend_yield",
	portfolio_turnover: "portfolio_turnover",
	inception_date: "inception_date",
	leveraged: "leveraged",
} as const;

export type EtfMetric = keyof typeof ETF;

export function isEtfMetric(value: string): value is EtfMetric {
	return ETF.hasOwnProperty(value);
}

// ---- MARKET: point-in-time facts about a security's traded price ----
//
// A separate const for the same reason ETF is: a spot `price` breaks the
// invariant a statement metric carries — it has no fiscal quarter. A bare key
// (no period) defaults to yesterday's day (`YYYY-MM-DD`; see yesterdayIso /
// resolveKeyDefaults) rather than the settled-quarter default — yesterday, not
// today, because an in-progress day's price never settles and so never caches.
// That's just the sensible default for an omitted period, not an exclusion; an
// explicit day/period is passed through as asked. Separately, price history as
// a series is served via the `@TICKER.price` range path (priceRangeKey /
// PriceBar[]), not as point keys. So `AAPL.price` is yesterday's close;
// `@AAPL.price` is the series.
export const MARKET = {
	price: "price",
} as const;

export type MarketMetric = keyof typeof MARKET;

export function isMarketMetric(value: string): value is MarketMetric {
	return MARKET.hasOwnProperty(value);
}

// One position in a fund's basket. `weight` is a fraction of net assets (0.0771
// = 7.71%), never a percent number — in the DSL only Percentage carries "%"
// semantics. `symbol` is normalized (BRK.B -> BRK_B, see normalizeSymbol) so a
// holding's symbol can be fed straight back in as a ticker.
export type Holding = {
	symbol: string;
	name?: string;
	weight: number;
};

// A fund's exposure to one sector; same weight convention as Holding. `sector`
// is snake_cased from the provider's free-text label ("INFORMATION TECHNOLOGY"
// -> "information_technology"). Providers don't agree on a taxonomy, so treat it
// as a provider-shaped string, not an enum.
export type SectorWeight = {
	sector: string;
	weight: number;
};

// Every metric group, statement or not, under the name it answers to in the
// metric slot of a key (`AAPL.income_statement.2026`, `VOO.etf.LATEST`). This is
// the single vocabulary key validation and the group wildcard read from, so a
// new group is registered here once instead of in each caller.
export const GROUPS = {
	...METRICS,
	etf: ETF,
	market: MARKET,
} as const;

// The statement categories: "income_statement" | "balance_sheet" | "cash_flow".
export type Statement = keyof typeof METRICS;

// Every canonical metric name across all statements, as a string-literal union.
export type Metric =
	| keyof (typeof METRICS)["income_statement"]
	| keyof (typeof METRICS)["balance_sheet"]
	| keyof (typeof METRICS)["cash_flow"];

export function isMetric(value: string): value is Metric {
	return METRICS.income_statement.hasOwnProperty(value)
		|| METRICS.balance_sheet.hasOwnProperty(value)
		|| METRICS.cash_flow.hasOwnProperty(value)
		|| METRICS.hasOwnProperty(value);
}

// Income-statement metrics where a per-share value is NOT meaningful: margins
// are already ratios, eps/eps_diluted are already per-share, and the share
// counts are the denominator itself.
const PER_SHARE_EXCLUDED = new Set<string>([
	"gross_margin",
	"ebitda_margin",
	"operating_margin",
	"pretax_margin",
	"net_margin",
	"eps",
	"eps_diluted",
	"weighted_average_shs_out",
	"weighted_average_shs_out_dil",
]);

// True for an income-statement line item that has a meaningful per-share form.
// Derived from METRICS.income_statement so a newly added dollar-flow line item
// is eligible automatically; only a new ratio needs a PER_SHARE_EXCLUDED entry.
export function isPerShareMetric(value: string): boolean {
	return (
		METRICS.income_statement.hasOwnProperty(value)
		&& !PER_SHARE_EXCLUDED.has(value)
	);
}

// True for anything the metric slot of a point key accepts: a concrete metric in
// any group (statement or ETF), or a group name standing in as a wildcard
// (`income_statement`, `etf`). Deliberately not a type guard — the union it would
// narrow to spans both scalar statement facts and list-valued ETF facts, and
// callers that care about the difference should ask isMetric / isEtfMetric.
export function isKnownMetric(value: string): boolean {
	if (GROUPS.hasOwnProperty(value)) return true;
	return Object.values(GROUPS).some((group) => group.hasOwnProperty(value));
}
