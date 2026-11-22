import {
	type AllTickerMetricKey,
	isRangedKey,
	isTickersQuery,
	type PointEntry,
	type PointTickerMetricKey,
	type RangeEntry,
	type RangedTickerMetricKey,
	TICKERS_QUERY,
	type TickersEntry,
	type TickersQuery,
	type WriteEntry,
} from "../models.js";
import type { TickerListing } from "../TickerDataProvider.js";
import type { TickerDataProvider } from "../TickerDataProvider.js";

// The browser's data provider. It holds NO API keys and talks to NO vendor
// directly — it proxies to the gateway's `/resolve` endpoint, which is itself a
// full TickerResolver (CLI-backed, with its own server-side cache). This is the
// tiered model the resolver is built around: the client resolver (with the OPFS
// SQLite cache) sits on top of this provider, and on a cache miss this provider
// recurses to the gateway tier. The gateway holds the vendor keys; the browser
// only ever sees your origin.
//
// `/resolve` returns the resolver ENVELOPE ({ resolved, data|series|listing }),
// not provider entries — so this provider inverts the envelope back into the
// Entry[] the client cache stores. That inversion mirrors toResolverResponse in
// TickerResolver.ts (entries -> envelope); here we go envelope -> entries.
//
// Wire contract (matches gateway/.../ResolveRoutes.kt):
//   GET {baseUrl}/resolve?q=<key>            -> one envelope as JSON
//   (repeat `q` to batch; we issue one request per key so each parses cleanly)

export type WebDataProviderOptions = {
	// The gateway's base URL (or a same-origin proxy to it), e.g.
	// "http://localhost:8081" or "/api/gateway". Trailing slashes are trimmed.
	baseUrl: string;
	// Optional headers sent with every request — for authenticating the browser to
	// YOUR origin (a session token/cookie), never a vendor API key.
	headers?: Record<string, string>;
	// Injectable fetch, for tests or a non-global implementation. Defaults to the
	// ambient `fetch`.
	fetchImpl?: typeof fetch;
	verbose?: boolean;
};

// The envelope shapes /resolve returns, one per key kind (see the response types
// in TickerResolver.ts). Only the field matching the key's kind is populated.
type ResolveEnvelope = {
	resolved?: Record<string, string>;
	data?: Record<string, Record<string, Record<string, unknown>>>;
	series?: unknown[];
	listing?: TickerListing[];
};

export class WebDataProvider implements TickerDataProvider {
	private readonly baseUrl: string;
	private readonly headers: Record<string, string>;
	private readonly fetchImpl: typeof fetch;
	private readonly verbose: boolean;

	constructor(options: WebDataProviderOptions) {
		if (!options.baseUrl) {
			throw new Error("WebDataProvider requires a baseUrl");
		}
		this.baseUrl = options.baseUrl.replace(/\/$/, "");
		this.headers = options.headers ?? {};
		this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
		this.verbose = options.verbose ?? false;
		if (typeof this.fetchImpl !== "function") {
			throw new Error(
				"WebDataProvider: no fetch available (pass options.fetchImpl)",
			);
		}
	}

	fetch(key: PointTickerMetricKey): Promise<PointEntry[]>;
	fetch(key: RangedTickerMetricKey): Promise<RangeEntry[]>;
	fetch(query: TickersQuery): Promise<TickersEntry[]>;
	fetch(
		query: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery,
	): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]>;
	async fetch(
		query: AllTickerMetricKey,
	): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]> {
		const envelope = await this.resolve(query);

		// Universe query: the listing rides back under `listing`. File it under the
		// bare TICKERS_QUERY, the only key the cache accepts on the write side.
		if (isTickersQuery(query)) {
			return [{ key: TICKERS_QUERY, value: envelope.listing ?? [] }];
		}
		// Range (price) query: the whole series under `series`, one entry keyed by
		// the requested canonical key.
		if (isRangedKey(query)) {
			return [{ key: query as RangedTickerMetricKey, value: envelope.series ?? [] }];
		}
		// Point query: fold `data[ticker][metric][period]` back into one PointEntry
		// per fact, so every co-fetched neighbour the gateway returned is cached too.
		return pointEntriesFromData(envelope.data ?? {});
	}

	// RANGE batch: /resolve takes repeated `q`, but concatenated JSON objects don't
	// parse as one document, so we issue one request per key in parallel and gather
	// the range entries. Point/universe batching isn't supported upstream.
	async fetchBatch(keys: AllTickerMetricKey[]): Promise<WriteEntry[]> {
		const perKey = await Promise.all(
			keys.map((key) => {
				if (!isRangedKey(key)) {
					throw new Error(
						`WebDataProvider.fetchBatch only supports range keys, got ${key}`,
					);
				}
				return this.fetch(key as RangedTickerMetricKey);
			}),
		);
		return perKey.flat();
	}

	// One GET /resolve?q=<key>, returning the parsed envelope. A non-2xx is an
	// error naming the key (the gateway never leaks provider/key detail in the
	// body, so there's nothing sensitive to surface).
	private async resolve(key: AllTickerMetricKey): Promise<ResolveEnvelope> {
		const url = `${this.baseUrl}/resolve?q=${encodeURIComponent(key)}`;
		if (this.verbose) console.log(`[WebDataProvider] GET ${url}`);
		const res = await this.fetchImpl(url, { headers: this.headers });
		if (!res.ok) {
			throw new Error(
				`WebDataProvider: resolve ${key} failed (${res.status} ${res.statusText})`,
			);
		}
		return (await res.json()) as ResolveEnvelope;
	}
}

// Invert a point envelope's nested ticker -> metric -> period map into flat
// PointEntry rows (`TICKER.metric.period` -> value) — the shape the cache stores.
function pointEntriesFromData(
	data: Record<string, Record<string, Record<string, unknown>>>,
): PointEntry[] {
	const entries: PointEntry[] = [];
	for (const [ticker, metrics] of Object.entries(data)) {
		for (const [metric, periods] of Object.entries(metrics)) {
			for (const [period, value] of Object.entries(periods)) {
				entries.push({
					key: `${ticker}.${metric}.${period}` as PointTickerMetricKey,
					value,
				});
			}
		}
	}
	return entries;
}
