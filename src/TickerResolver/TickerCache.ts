import {
	AllTickerMetricKey,
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	WriteEntry,
} from "./models";

export enum CacheResponseStatus {
	HIT = "hit",
	MISS = "miss",
	ERROR = "error",
}

// One retrieved fact inside a HIT response. It IS a provider WriteEntry — the
// exact same `key`+`value` the provider hands back and the cache stored — plus
// the read-time metadata a caller might want. Keeping it the same type as the
// write side is the point: nothing between cache and provider needs remapping.
// The hit/miss/error status lives on the CacheResponse envelope, not the entry.
//
// A plain point lookup carries a single entry; the `all` wildcard carries one per
// concrete metric (each under its own canonical key); the reserved `tickers`
// query carries a single TickersEntry whose value is the whole listing set.
export type CacheResponseEntry = WriteEntry & {
	// milliseconds since the Unix epoch
	timestamp: number;
};

// The result of a `get`. `status`/`error` describe the lookup as a whole;
// `entries` holds the facts it produced. A HIT carries one or more entries; a
// MISS or ERROR carries an empty `entries`.
export type CacheResponse = {
	status: CacheResponseStatus;
	error?: string;
	entries: CacheResponseEntry[];
};

export type CachePutResponse = {
	error?: string;
};

export type CacheDeleteResponse = {
	// How many stored facts were removed. A point key removes at most one; the
	// `all` wildcard can remove several (every metric for a ticker+period).
	deleted: number;
	error?: string;
};

// TODO: consider adding a batch get and put methods.
export interface TickerCache {
	// One overloaded `get`, mirroring the provider's `fetch`: the input key type is
	// the real interface, so the branded key can't be handed to the wrong path.
	//
	// - A point key returns its fact(s).
	// - A range key returns its cached range (range caching is still deferred).
	// - The reserved TICKERS_QUERY returns the whole investable universe as a single
	//   entry whose `value` is a TickerListing[].
	get(key: PointTickerMetricKey): Promise<CacheResponse>;
	get(key: RangedTickerMetricKey): Promise<CacheResponse>;
	get(key: TickersQuery): Promise<CacheResponse>;

	get(key: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery): Promise<CacheResponse>;

	// Stores a batch of entries — the exact shape a provider's `fetch` hands back,
	// so a resolver forwards the fetch result straight in with no mapping. Each
	// entry is dispatched by its own key (point upsert, universe fan-out, ranged
	// ignored). The response is aggregate: `error` is set if any entry failed, so
	// one bad write doesn't sink the rest of the batch.
	put(entries: WriteEntry[]): Promise<CachePutResponse>;
	delete(key: AllTickerMetricKey): Promise<CacheDeleteResponse>;
}
