import { PointTickerMetricKey, RangedTickerMetricKey } from "./TickerResolver";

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

// One canonical (key, value) pair the provider has resolved.
// `key` is always the fully filled-in canonical form, never an abbreviation.
export type RangeEntry = {
  key: RangedTickerMetricKey;
  value: any;
};

export type PointEntry = {
  key: PointTickerMetricKey;
  value: any;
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
}
