import {
	PointTickerMetricKey,
	RangedTickerMetricKey,
	TickersQuery,
	AllTickerMetricKey,
	PointEntry,
	RangeEntry,
	TickersEntry,
	WriteEntry,
	TICKERS_QUERY,
	Granularity,
	PriceBar,
	isRangedKey,
	isTickersQuery,
	parsePointKey,
	parseRangeKey,
	priceRangeKey,
	pricePointEntries,
} from "../models";
import { isMarketMetric } from "../metrics";
import { TickerDataProvider, TickerListing } from "../TickerDataProvider";

// A TickerDataProvider that stitches two sources into one series: a `history`
// provider with deep but stale coverage (the local Stooq DB — years of bars, but
// its tail stops at the day the dump was built) and a `recent` provider with a
// short, fresh window (a network feed like Alpha Vantage / FMP — only the last
// ~100 bars on the free tier, but up to today).
//
// It is itself a plain provider: same single-in / many-out contract, same
// canonical keys, so the resolver and cache can't tell it apart from a
// single-source provider. The merge is an acquisition concern, so it lives here
// in the provider layer rather than leaking source selection into the resolver.
//
// Per key kind:
//   - range (price) — fetch both sides and stitch: keep the whole history series,
//     then append only the recent bars dated strictly AFTER history's last bar.
//     We never interleave within the overlap, so the two sources' adjustment
//     bases are never blended inside a single window — the seam is a clean cut at
//     history's last date.
//   - point (price, e.g. `AAPL.price.2026-11-25`) — price data, not a statement:
//     stitch the two price series exactly as the range path does, then fan the
//     merged series out one point fact per day. Neither side serves a price point
//     directly, so each contributes its range and the merge-to-points happens here.
//   - point (fundamentals) — the local DB has no statements, so delegate straight
//     to `recent`.
//   - tickers (universe) — union both universes by symbol, merging the `source`
//     arrays so a symbol carried by both traces to both.

export type CombinedPriceProviderOptions = {
	verbose?: boolean;
};

// The outcome of fetching one side's price series: the bars (empty if the symbol
// resolved but had no rows) or the error it threw (an unknown symbol, a point
// key, a metric it doesn't serve). A side that throws is tolerated as long as the
// other side answers — that is what lets a symbol present in only one source
// still resolve.
type SideResult = { bars: PriceBar[]; error?: Error };

export class CombinedPriceTickerDataProvider implements TickerDataProvider {
	private readonly verbose: boolean;

	constructor(
		// Deep history, stale tail (local DB).
		private readonly history: TickerDataProvider,
		// Short, fresh window (network feed).
		private readonly recent: TickerDataProvider,
		// Batch price source. The single-key feeds have no batch endpoint, and
		// fanning a batch out to per-key network fetches would burn a free-tier
		// quota — so batch reads go to a provider with a real batch endpoint
		// (Alpaca).
		private readonly batch: TickerDataProvider,
		options: CombinedPriceProviderOptions = {},
	) {
		this.verbose = options.verbose ?? false;
	}

	fetch(key: PointTickerMetricKey): Promise<PointEntry[]>;
	fetch(key: RangedTickerMetricKey): Promise<RangeEntry[]>;
	fetch(query: TickersQuery): Promise<TickersEntry[]>;
	async fetch(
		key: PointTickerMetricKey | RangedTickerMetricKey | TickersQuery,
	): Promise<PointEntry[] | RangeEntry[] | TickersEntry[]> {
		if (isTickersQuery(key)) {
			return this.fetchTickers();
		}
		if (isRangedKey(key)) {
			return this.fetchRange(key);
		}
		// A spot `price` is a point key, but it is price data, not a statement — it
		// comes from the same stitched price series as the range path, converted to
		// one point fact per day. (Neither side serves a price *point* directly: the
		// local DB has no point path, and the network feed's point path is
		// fundamentals-only — so we fetch each side's range and convert here.)
		if (isMarketMetric(parsePointKey(key).metric)) {
			return this.fetchPricePoints(key);
		}
		// Fundamentals have no local source; the network provider owns them.
		return this.recent.fetch(key);
	}

	// Batch reads go straight to the batch source (Alpaca): it owns the only real
	// batch endpoint, so there's nothing to stitch — delegate as-is.
	fetchBatch(keys: AllTickerMetricKey[]): Promise<WriteEntry[]> {
		return this.batch.fetchBatch(keys);
	}

	// ---- range (price) path ----

	private async fetchRange(key: RangedTickerMetricKey): Promise<RangeEntry[]> {
		const { ticker, metric, granularity } = parseRangeKey(key);

		// Fetch both sides concurrently, tolerating a throw on either (a symbol in
		// only one source, a side that doesn't serve this metric). We rebuild the
		// read key as the bare, windowless daily key and hand it to each side, so
		// each returns its whole series just as it would for a direct fetch.
		const bareKey = priceRangeKey(
			ticker,
			metric,
			undefined,
			undefined,
			granularity ?? Granularity.Daily,
		);
		const [history, recent] = await Promise.all([
			this.fetchSide(this.history, bareKey),
			this.fetchSide(this.recent, bareKey),
		]);

		// If neither side could answer, there is no series to return — surface both
		// reasons rather than a silent empty result.
		if (history.error && recent.error) {
			throw new Error(
				`No price source resolved ${key}:\n` +
				`  history: ${history.error.message}\n` +
				`  recent:  ${recent.error.message}`,
			);
		}

		const merged = stitchSeries(history.bars, recent.bars);
		if (this.verbose) {
			console.error(
				`[combined] ${ticker}.${metric}: ${history.bars.length} history + ` +
				`${recent.bars.length} recent -> ${merged.length} stitched bars`,
			);
		}

		// Same canonical shape every price provider returns: the whole series as one
		// entry under the bare daily key.
		return [{ key: bareKey, value: merged }];
	}

	// ---- price point path ----

	// A spot price as point facts, stitched from the same two sources as the range
	// path: fetch each side's whole daily series (as a range — the only shape a
	// price source serves), merge with the same seam, then fan the merged series
	// out one point entry per day (`TICKER.price.YYYY-MM-DD` -> that day's close).
	// A bare `AAPL.price` resolves to yesterday, which the merged series covers.
	private async fetchPricePoints(key: PointTickerMetricKey): Promise<PointEntry[]> {
		const { ticker, metric } = parsePointKey(key);
		const bareKey = priceRangeKey(
			ticker,
			metric,
			undefined,
			undefined,
			Granularity.Daily,
		);
		const [history, recent] = await Promise.all([
			this.fetchSide(this.history, bareKey),
			this.fetchSide(this.recent, bareKey),
		]);

		if (history.error && recent.error) {
			throw new Error(
				`No price source resolved ${key}:\n` +
				`  history: ${history.error.message}\n` +
				`  recent:  ${recent.error.message}`,
			);
		}

		const merged = stitchSeries(history.bars, recent.bars);
		// Forward-fill to one fact per calendar day so weekends/holidays resolve to
		// the prior close rather than a miss (see pricePointEntries).
		const entries = pricePointEntries(ticker, metric, merged);
		if (this.verbose) {
			console.error(
				`[combined] ${ticker}.${metric} points: ${history.bars.length} history + ` +
				`${recent.bars.length} recent -> ${entries.length} days`,
			);
		}
		return entries;
	}

	// Fetch one side's price series, folding a throw into a SideResult so a missing
	// symbol on one feed never sinks the whole read.
	private async fetchSide(
		provider: TickerDataProvider,
		key: RangedTickerMetricKey,
	): Promise<SideResult> {
		try {
			const entries = await provider.fetch(key);
			// A price fetch fans out to exactly one RangeEntry (the series); take it.
			const bars = (entries[0]?.value as PriceBar[] | undefined) ?? [];
			return { bars };
		} catch (err) {
			return {
				bars: [],
				error: err instanceof Error ? err : new Error(String(err)),
			};
		}
	}

	// ---- universe (symbol list) path ----

	private async fetchTickers(): Promise<TickersEntry[]> {
		const [history, recent] = await Promise.all([
			this.fetchUniverse(this.history),
			this.fetchUniverse(this.recent),
		]);

		// First-seen wins for the scalar fields (history iterated first, so the local
		// universe is the base), but `source` always unions — a symbol both feeds
		// carry must trace to both.
		const bySymbol = new Map<string, TickerListing>();
		for (const listing of [...history, ...recent]) {
			const prev = bySymbol.get(listing.symbol);
			if (prev === undefined) {
				bySymbol.set(listing.symbol, { ...listing, source: [...listing.source] });
				continue;
			}
			bySymbol.set(listing.symbol, {
				symbol: prev.symbol,
				source: Array.from(new Set([...prev.source, ...listing.source])),
				name: prev.name ?? listing.name,
				exchange: prev.exchange ?? listing.exchange,
				type: prev.type ?? listing.type,
			});
		}

		return [{ key: TICKERS_QUERY, value: Array.from(bySymbol.values()) }];
	}

	// Fetch one side's universe, tolerating a throw (a feed whose listing endpoint
	// is unavailable) by contributing nothing rather than failing the union.
	private async fetchUniverse(
		provider: TickerDataProvider,
	): Promise<TickerListing[]> {
		try {
			const entries = await provider.fetch(TICKERS_QUERY);
			return (entries[0]?.value as TickerListing[] | undefined) ?? [];
		} catch (err) {
			if (this.verbose) {
				const message = err instanceof Error ? err.message : String(err);
				console.error(`[combined] universe side failed, skipping: ${message}`);
			}
			return [];
		}
	}
}

// Stitch deep history onto a fresh tail: keep every history bar, then append only
// the recent bars dated strictly after history's last bar, and return the whole
// thing sorted ascending by date. The cut at history's last date is deliberate —
// it keeps the overlap window entirely on the history side, so two sources'
// adjustment bases are never mixed inside one window. ISO `YYYY-MM-DD` dates sort
// lexicographically, so string comparison is a valid date comparison.
export function stitchSeries(
	history: PriceBar[],
	recent: PriceBar[],
): PriceBar[] {
	if (history.length === 0) return sortByDate(recent);
	if (recent.length === 0) return sortByDate(history);

	let lastHistoryDate = history[0].date;
	for (const bar of history) {
		if (bar.date > lastHistoryDate) lastHistoryDate = bar.date;
	}
	const tail = recent.filter((bar) => bar.date > lastHistoryDate);
	return sortByDate([...history, ...tail]);
}

function sortByDate(bars: PriceBar[]): PriceBar[] {
	return [...bars].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
