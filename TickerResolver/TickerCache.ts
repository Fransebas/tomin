import {
	AllTickerMetricKey,
	PointTickerMetricKey,
	RangedTickerMetricKey,
} from "./TickerResolver";

export enum CacheResponseStatus {
	HIT = "hit",
	MISS = "miss",
	ERROR = "error",
}

// One retrieved fact inside a response. A plain point lookup carries a single
// entry; the `all` wildcard carries one per concrete metric. `key` is the
// canonical key that actually resolved (for `all` that differs from the
// requested wildcard key), so each entry stands on its own.
export type CacheResponseEntry = {
	key: AllTickerMetricKey;
	// milliseconds since dicember 1970
	timestamp: number;
	value?: any;
};

// The result of a `get`. `status`/`error` describe the lookup as a whole;
// `entries` holds the facts it produced. A HIT carries one or more entries; a
// MISS or ERROR carries an empty `entries`.
export type CacheResponse = {
	status: CacheResponseStatus;
	error?: string;
	entries: CacheResponseEntry[];
};

export type CacheTickerMetricEntry = {
	key: PointTickerMetricKey;
	value: any;
};

export type CacheRangedTickerMetricEntry = {
	key: RangedTickerMetricKey;
	value: any;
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

export type WriteEntry = CacheTickerMetricEntry | CacheRangedTickerMetricEntry;

// TODO: consider adding a batch get and put methods.
export interface TickerCache {
	get(key: PointTickerMetricKey): Promise<CacheResponse>;
	getRange(key: RangedTickerMetricKey): Promise<CacheResponse>;
	put(entry: WriteEntry): Promise<CachePutResponse>;
	delete(key: AllTickerMetricKey): Promise<CacheDeleteResponse>;
}
