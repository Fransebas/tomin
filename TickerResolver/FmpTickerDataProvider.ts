import {
  Granularity,
  PointTickerMetricKey,
  RangedTickerMetricKey,
  fundamentalsKey,
  isRangedKey,
  parsePointKey,
  parseRangeKey,
  priceRangeKey,
} from "./TickerResolver";
import {
  PointEntry,
  RangeEntry,
  TickerDataProvider,
} from "./TickerDataProvider";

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
// and the cache never learns FMP's URL shapes. Field <-> metric translation is
// generic (FMP camelCase <-> our snake_case), so a field FMP adds later is still
// co-fetched even if it isn't in the routing index — it just can't yet be the
// entrypoint of a request.

// The three fundamentals documents FMP exposes per ticker. `historical` is the
// price series, reached only through the range path.
type StatementEndpoint =
  | "income-statement"
  | "balance-sheet-statement"
  | "cash-flow-statement";

// Which document owns each point metric. Keys are canonical snake_case metrics
// (see cache/readme.md); values pick the endpoint that carries them. Metrics
// that appear in more than one FMP document (e.g. net_income, which is echoed in
// the cash-flow statement) are routed to their primary statement here.
const METRIC_ENDPOINTS: Record<string, StatementEndpoint> = {
  // ---- income statement ----
  revenue: "income-statement",
  cost_of_revenue: "income-statement",
  gross_profit: "income-statement",
  gross_profit_ratio: "income-statement",
  research_and_development_expenses: "income-statement",
  general_and_administrative_expenses: "income-statement",
  selling_and_marketing_expenses: "income-statement",
  selling_general_and_administrative_expenses: "income-statement",
  other_expenses: "income-statement",
  operating_expenses: "income-statement",
  cost_and_expenses: "income-statement",
  interest_income: "income-statement",
  interest_expense: "income-statement",
  depreciation_and_amortization: "income-statement",
  ebitda: "income-statement",
  ebitdaratio: "income-statement",
  operating_income: "income-statement",
  operating_income_ratio: "income-statement",
  total_other_income_expenses_net: "income-statement",
  income_before_tax: "income-statement",
  income_before_tax_ratio: "income-statement",
  income_tax_expense: "income-statement",
  net_income: "income-statement",
  net_income_ratio: "income-statement",
  eps: "income-statement",
  epsdiluted: "income-statement",
  weighted_average_shs_out: "income-statement",
  weighted_average_shs_out_dil: "income-statement",

  // ---- balance sheet ----
  cash_and_cash_equivalents: "balance-sheet-statement",
  short_term_investments: "balance-sheet-statement",
  cash_and_short_term_investments: "balance-sheet-statement",
  net_receivables: "balance-sheet-statement",
  inventory: "balance-sheet-statement",
  total_current_assets: "balance-sheet-statement",
  property_plant_equipment_net: "balance-sheet-statement",
  goodwill: "balance-sheet-statement",
  intangible_assets: "balance-sheet-statement",
  goodwill_and_intangible_assets: "balance-sheet-statement",
  total_non_current_assets: "balance-sheet-statement",
  total_assets: "balance-sheet-statement",
  account_payables: "balance-sheet-statement",
  short_term_debt: "balance-sheet-statement",
  tax_payables: "balance-sheet-statement",
  deferred_revenue: "balance-sheet-statement",
  total_current_liabilities: "balance-sheet-statement",
  long_term_debt: "balance-sheet-statement",
  total_non_current_liabilities: "balance-sheet-statement",
  total_liabilities: "balance-sheet-statement",
  common_stock: "balance-sheet-statement",
  retained_earnings: "balance-sheet-statement",
  total_stockholders_equity: "balance-sheet-statement",
  total_equity: "balance-sheet-statement",
  total_liabilities_and_stockholders_equity: "balance-sheet-statement",
  total_investments: "balance-sheet-statement",
  total_debt: "balance-sheet-statement",
  net_debt: "balance-sheet-statement",

  // ---- cash flow ----
  stock_based_compensation: "cash-flow-statement",
  change_in_working_capital: "cash-flow-statement",
  accounts_receivables: "cash-flow-statement",
  accounts_payables: "cash-flow-statement",
  net_cash_provided_by_operating_activities: "cash-flow-statement",
  investments_in_property_plant_and_equipment: "cash-flow-statement",
  acquisitions_net: "cash-flow-statement",
  purchases_of_investments: "cash-flow-statement",
  sales_maturities_of_investments: "cash-flow-statement",
  // FMP's own (misspelled) field name; kept verbatim so routing matches emit.
  net_cash_used_for_investing_activites: "cash-flow-statement",
  debt_repayment: "cash-flow-statement",
  common_stock_issued: "cash-flow-statement",
  common_stock_repurchased: "cash-flow-statement",
  dividends_paid: "cash-flow-statement",
  net_cash_used_provided_by_financing_activities: "cash-flow-statement",
  net_change_in_cash: "cash-flow-statement",
  cash_at_end_of_period: "cash-flow-statement",
  cash_at_beginning_of_period: "cash-flow-statement",
  operating_cash_flow: "cash-flow-statement",
  capital_expenditure: "cash-flow-statement",
  free_cash_flow: "cash-flow-statement",
};

// The only metric served by the range path today.
const PRICE_METRIC = "price";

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

// FMP camelCase -> our canonical snake_case (netIncome -> net_income).
function camelToSnake(field: string): string {
  return field.replace(/([A-Z])/g, "_$1").toLowerCase();
}

// Fields on a statement document that are metadata, not facts. Everything else
// numeric becomes an entry.
const STATEMENT_META_FIELDS = new Set([
  "date",
  "symbol",
  "reportedCurrency",
  "cik",
  // stable renamed `fillingDate` -> `filingDate` and `calendarYear` ->
  // `fiscalYear`; keep both spellings so neither API version leaks a fact.
  "fillingDate",
  "filingDate",
  "acceptedDate",
  "calendarYear",
  "fiscalYear",
  "period",
  "link",
  "finalLink",
]);

// FMP quarterly docs carry `period: "Q3"` plus a year — `calendarYear` on the
// legacy API, `fiscalYear` on stable. The canonical period segment joins them,
// e.g. `2023Q3`.
function fmpPeriodToQuarter(row: Record<string, unknown>): string | undefined {
  const year = row.calendarYear ?? row.fiscalYear;
  const period = row.period;
  if (typeof year !== "string" && typeof year !== "number") return undefined;
  if (typeof period !== "string" || !/^Q[1-4]$/.test(period)) return undefined;
  return `${year}Q${period.slice(1)}`;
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
  async fetch(
    key: PointTickerMetricKey | RangedTickerMetricKey,
  ): Promise<PointEntry[] | RangeEntry[]> {
    if (isRangedKey(key)) {
      return this.fetchRange(key);
    }
    return this.fetchPoint(key);
  }

  // ---- point (fundamentals) path ----

  private async fetchPoint(key: PointTickerMetricKey): Promise<PointEntry[]> {
    const { ticker, metric } = parsePointKey(key);
    const endpoint = METRIC_ENDPOINTS[metric];
    if (endpoint === undefined) {
      throw new Error(
        `FMP provider has no endpoint for point metric "${metric}" (key ${key})`,
      );
    }

    const url = this.url(`/${endpoint}`, { symbol: ticker, period: "quarter" });
    const rows = await this.getJson(url);
    if (!Array.isArray(rows)) {
      throw new Error(
        `FMP ${endpoint} for ${ticker} did not return an array: ${JSON.stringify(rows)}`,
      );
    }

    // One document (all quarters) fans out into one entry per (metric, period)
    // cell — the co-fetch that makes the single call pay for itself.
    const entries: PointEntry[] = [];
    for (const row of rows as Record<string, unknown>[]) {
      const period = fmpPeriodToQuarter(row);
      if (period === undefined) continue;
      for (const [field, value] of Object.entries(row)) {
        if (STATEMENT_META_FIELDS.has(field)) continue;
        if (typeof value !== "number") continue;
        const neighbour = camelToSnake(field);
        // A field whose snake form isn't a legal metric (e.g. would carry a
        // digit) can't be keyed; skip it rather than let the constructor throw.
        if (!/^[a-z][a-z_]*$/.test(neighbour)) continue;
        entries.push({
          key: fundamentalsKey(ticker, neighbour, period),
          value,
        });
      }
    }
    return entries;
  }

  // ---- range (price) path ----

  private async fetchRange(key: RangedTickerMetricKey): Promise<RangeEntry[]> {
    const { ticker, metric, granularity, from, to } = parseRangeKey(key);
    if (metric !== PRICE_METRIC) {
      throw new Error(
        `FMP provider only serves the "${PRICE_METRIC}" range metric, got "${metric}" (key ${key})`,
      );
    }
    if (granularity !== undefined && granularity !== "daily") {
      // historical-price-full is a daily series; weekly/monthly would need a
      // separate endpoint or downsampling. Fail loudly rather than lie.
      throw new Error(
        `FMP provider only serves daily "${PRICE_METRIC}", got granularity "${granularity}"`,
      );
    }

    const query: Record<string, string> = { symbol: ticker };
    if (from !== undefined) query.from = from;
    if (to !== undefined) query.to = to;
    const url = this.url(`/historical-price-eod/full`, query);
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

    // Canonicalize the key we return so the requested (possibly abbreviated)
    // key and the stored one share an identity. The series itself is the value.
    const canonical = priceRangeKey(ticker, PRICE_METRIC, from, to, "daily");
    return [{ key: canonical, value: historical }];
  }

  // ---- http ----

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
      console.error(`[fmp] GET ${url.replace(/(apikey=)[^&]*/, "$1***")}`);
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
    const body = JSON.parse(text);
    // FMP signals some errors with a 200 and an { "Error Message": ... } body.
    if (body && typeof body === "object" && "Error Message" in body) {
      throw new Error(`FMP error: ${(body as Record<string, unknown>)["Error Message"]}`);
    }
    return body;
  }
}