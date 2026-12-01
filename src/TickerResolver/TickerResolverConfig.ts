// The three query families a resolver serves, named from the caller's point of
// view rather than the key's wire shape (the internal `KeyKind`):
//   - fundamentals  <- point keys   (VOO.revenue.2026Q3)
//   - prices        <- range keys   (@VOO.price.daily.<from>.to.<to>)
//   - universe      <- the reserved tickers query
// A config picks which data source answers each family, so a run can read, say,
// fundamentals from FMP but prices from Alpaca.
export type QueryType = "fundamentals" | "prices" | "universe";

// A provider source name understood by `createProvider` in providers/index.ts —
// a bare source ("fmp", "alphavantage", "local", "alpaca") or a composite
// ("routed:market=alpaca,fundamentals=fmp,default=alphavantage" — `default` is
// required, no implicit fallback). Kept as a string, not the ProviderSource
// enum, because the enum has no member for the `routed:` forms.
export type ProviderSourceName = string;

// One source per query family.
export type ProviderSelection = Record<QueryType, ProviderSourceName>;

// A plain data class holding everything needed to assemble a TickerResolver:
// which source answers each query family, where the cache lives, and whether to
// log verbosely. It carries no behaviour — wiring these choices into an actual
// resolver is the factory's job (see createResolver.ts), not this class's.
//
// `cachePath` undefined means an in-memory cache (what openNodePointCache does
// with no path) — handy for tests and throwaway runs that never touch disk.
export class TickerResolverConfig {
	constructor(
		public readonly providers: ProviderSelection,
		public readonly cachePath: string | undefined,
		public readonly verbose: boolean,
	) {}
}

// Build a config by hand. The one creation path for now; an env-driven one can
// sit alongside it later. A single `source` fills all three families (the
// current single-provider behaviour); override any of them individually.
export function createTickerResolverConfig(opts: {
	source: ProviderSourceName;
	fundamentals?: ProviderSourceName;
	prices?: ProviderSourceName;
	universe?: ProviderSourceName;
	cachePath?: string;
	verbose?: boolean;
}): TickerResolverConfig {
	return new TickerResolverConfig(
		{
			fundamentals: opts.fundamentals ?? opts.source,
			prices: opts.prices ?? opts.source,
			universe: opts.universe ?? opts.source,
		},
		opts.cachePath,
		opts.verbose ?? false,
	);
}
