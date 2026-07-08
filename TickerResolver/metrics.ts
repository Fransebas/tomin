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
		gross_profit_ratio: "gross_profit_ratio",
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
		ebitdaratio: "ebitdaratio",
		operating_income: "operating_income",
		operating_income_ratio: "operating_income_ratio",
		total_other_income_expenses_net: "total_other_income_expenses_net",
		income_before_tax: "income_before_tax",
		income_before_tax_ratio: "income_before_tax_ratio",
		income_tax_expense: "income_tax_expense",
		net_income: "net_income",
		net_income_ratio: "net_income_ratio",
		eps: "eps",
		epsdiluted: "epsdiluted",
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
		retained_earnings: "retained_earnings",
		total_stockholders_equity: "total_stockholders_equity",
		total_equity: "total_equity",
		total_liabilities_and_stockholders_equity:
			"total_liabilities_and_stockholders_equity",
		total_investments: "total_investments",
		total_debt: "total_debt",
		net_debt: "net_debt",
	},
	cash_flow: {
		stock_based_compensation: "stock_based_compensation",
		change_in_working_capital: "change_in_working_capital",
		accounts_receivables: "accounts_receivables",
		accounts_payables: "accounts_payables",
		net_cash_provided_by_operating_activities:
			"net_cash_provided_by_operating_activities",
		investments_in_property_plant_and_equipment:
			"investments_in_property_plant_and_equipment",
		acquisitions_net: "acquisitions_net",
		purchases_of_investments: "purchases_of_investments",
		sales_maturities_of_investments: "sales_maturities_of_investments",
		net_cash_used_for_investing_activities:
			"net_cash_used_for_investing_activities",
		debt_repayment: "debt_repayment",
		common_stock_issued: "common_stock_issued",
		common_stock_repurchased: "common_stock_repurchased",
		dividends_paid: "dividends_paid",
		net_cash_used_provided_by_financing_activities:
			"net_cash_used_provided_by_financing_activities",
		net_change_in_cash: "net_change_in_cash",
		cash_at_end_of_period: "cash_at_end_of_period",
		cash_at_beginning_of_period: "cash_at_beginning_of_period",
		operating_cash_flow: "operating_cash_flow",
		capital_expenditure: "capital_expenditure",
		free_cash_flow: "free_cash_flow",
	},
} as const;

// The statement categories: "income_statement" | "balance_sheet" | "cash_flow".
export type Statement = keyof typeof METRICS;

// Every canonical metric name across all statements, as a string-literal union.
export type Metric =
	| keyof (typeof METRICS)["income_statement"]
	| keyof (typeof METRICS)["balance_sheet"]
	| keyof (typeof METRICS)["cash_flow"];
