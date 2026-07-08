import { AllTickerMetricKey, PointTickerMetricKey, RangedTickerMetricKey } from "./TickerResolver";

export enum CacheResponseStatus {
    HIT = "hit",
    MISS = "miss",
    ERROR = "error"
}

export type CacheResponse = {
    key: AllTickerMetricKey;
    status: CacheResponseStatus;
    // milliseconds since dicember 1970
    timestamp : number;
    value?: any;
    error?: string;
}

export type CacheTickerMetricEntry = {
    key: PointTickerMetricKey;
    value: any;
}

export type CacheRangedTickerMetricEntry = {
    key: RangedTickerMetricKey;
    value: any;
}

export type CachePutResponse = {
    error? : string
}

export type CacheEntry = CacheTickerMetricEntry | CacheRangedTickerMetricEntry;


// TODO: consider adding a batch get and put methods.
export interface TickerCache {
    get(key: PointTickerMetricKey): Promise<CacheResponse>;
    getRange(key: RangedTickerMetricKey): Promise<CacheResponse>;
    put(entry: CacheEntry): Promise<CachePutResponse>;
}