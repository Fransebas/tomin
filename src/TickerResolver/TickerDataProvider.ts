import {
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	AllTickerMetricKey,
	PointEntry,
	RangeEntry,
	TickersEntry,
	WriteEntry,
} from "./models";

// ---- Provider layer ----
//
// A TickerDataProvider *acquires* facts from a remote source (FMP, EODHD, ...).
// It is deliberately NOT shaped like TickerResolver:
//
//   - Cache asks "do you already know fact X?"      -> single fact in, single value out.
//   - Provider is told "go learn fact X"            -> single fact in, MANY facts out.
//
// That asymmetry is the point. Remote endpoints are document-addressed: one
// call for `RDDT.net_income` returns the whole income statement. The provider
// hands all of it back so the cache can store the neighbours too (the "cache
// line" for that fact). The single-in / many-out shape is what makes co-fetch
// a feature instead of wasted bandwidth.
//
// The provider speaks the same key format on the way in — no new mental model.
// It parses `metric` to decide which endpoint covers the key; the cache never
// learns any provider's URL shapes. `Entry[]` is the only thing crossing the
// boundary.

// A provider resolves facts into the shared entry types (PointEntry / RangeEntry
// / TickersEntry, defined in models.ts) — the very shapes the cache stores, so
// nothing between the two tiers needs remapping. `key` is always the fully
// filled-in canonical form, never an abbreviation.

// The instrument classes a listing can fall into, normalized across providers
// (FMP says "etf", Alpha Vantage says "ETF"). "other" is the catch-all so a new
// or unrecognized class never gets silently dropped from the universe. There is
// no "bond": neither provider's listing endpoint emits individual bonds — bond
// exposure arrives as bond ETFs (BND, AGG, TLT), which come back as "etf".
export enum TickerType {
	Stock = "stock",
	Etf = "etf",
	Trust = "trust",
	Fund = "fund",
	Other = "other",
}

// A provider we can source a listing from, matching the source keys in
// providers/index.ts.
export enum ProviderSource {
	Fmp = "fmp",
	AlphaVantage = "alphavantage",
	// The local prices.sqlite DB (Stooq daily dump): no network, no API key.
	Local = "local",
	// Alpaca's Market Data API (data.alpaca.markets): daily price bars only.
	Alpaca = "alpaca",
	// Twelve Data (twelvedata.com): prices, fundamentals, and ETF composition.
	TwelveData = "twelvedata",
}

// Share-class tickers are spelled differently per feed (BRK.B on some, BRK-B on
// others), but neither spelling is a valid PortfolioScript identifier: "." is
// member access and "-" is subtraction in the DSL. Every listing symbol goes
// through here on its way out of a provider, so both feeds file the same share
// class under the same DSL-safe identifier (BRK.B and BRK-B both -> BRK_B).
export function normalizeSymbol(raw: string): string {
	return raw.replace(/[.-]/g, "_");
}

// One entry in the investable universe — the set of symbols we support for an
// MVP is exactly what the "tickers" query returns. `symbol` and `source` are the
// only fields every provider guarantees; the rest are best-effort and
// provider-dependent. `symbol` is always in normalized form (see
// normalizeSymbol), never the provider's raw spelling.
export type TickerListing = {
	symbol: string;
	// Which providers can serve this symbol. A single provider's universe query
	// returns a one-element array (itself); merging universes across providers
	// unions these so a symbol carried by several is traceable to all of them.
	source: ProviderSource[];
	name?: string;
	// The trading venue the symbol lists on (NASDAQ, NYSE, AMEX, ...), NOT the
	// data provider. Best-effort: a provider that omits it leaves this undefined.
	exchange?: string;
	type: TickerType;
};

export interface TickerDataProvider {
	// Fetch the requested fact and everything co-fetched with it (its group /
	// cache line). Returns canonical entries for the caller to persist.
	//
	// - Input reuses the branded key types, so a range key can't be handed to a
	//   point endpoint by mistake.
	// - Output includes the requested key AND its neighbours from the same
	//   document (same ticker, same period).
	// - Network-backed, hence async.
	fetch(key: PointTickerMetricKey): Promise<PointEntry[]>;
	fetch(key: RangedTickerMetricKey): Promise<RangeEntry[]>;

	// The investable universe this provider supports, reached through the reserved
	// TICKERS_QUERY: every symbol it can serve, as best-effort listings
	// (symbol + source always present, the rest when the endpoint supplies them).
	// This is a single bulk call, not per-ticker; it comes back as one bulk
	// TickersEntry (an array of exactly one) so it is the same storable shape as
	// every other fetch result. Network-backed, hence async.
	fetch(query: TickersQuery): Promise<TickersEntry[]>;

	fetch(query: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]>;

	// Batch counterpart to fetch() for RANGE (price) keys: resolve many tickers'
	// series in as few upstream calls as the source allows — one multi-symbol
	// request instead of one per ticker. Returns one RangeEntry per requested key,
	// each under its canonical bare daily key, with an empty value for a ticker the
	// source had no bars for.
	//
	// Takes any key kind so the signature doesn't bake in today's limitation: the
	// RUNTIME only handles range (price) keys for now and throws on others, but the
	// type stays general (AllTickerMetricKey in, WriteEntry out) so callers and a
	// future point/universe batch aren't boxed in.
	//
	// Every provider declares it, but only sources with a real multi-symbol
	// endpoint implement it today (Alpaca); the rest throw until they're needed.
	fetchBatch(keys: AllTickerMetricKey[]): Promise<WriteEntry[]>;
}
