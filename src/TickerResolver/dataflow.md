# get() flow — Input ⇒ Provider ⇒ Resolver

**Point key**
```
IN        "VOO.revenue"
          │ resolveKeyDefaults
          ▼
PROVIDER  fetch("VOO.revenue.2026Q3")
          [ { key: "VOO.revenue.2026Q3",    value: 1000 },
            { key: "VOO.net_income.2026Q3", value: 100  },
            { key: "VOO.eps.2026Q3",        value: 2.5  } ]
          │ toResolverResponse
          ▼
RESOLVER  { resolved: { "VOO.revenue": "VOO.revenue.2026Q3" },
            data: { VOO: { revenue:    { "2026Q3": 1000 },
                           net_income: { "2026Q3": 100  },
                           eps:        { "2026Q3": 2.5  } } } }
```

**Universe query**
```
IN        "tickers.etf"
          │ (already canonical)
          ▼
PROVIDER  fetch("tickers.etf")
          [ { key: "tickers.etf", value: [ { symbol: "VOO", source: ["fmp"], type: "etf" },
                                           { symbol: "BND", source: ["fmp"], type: "etf" } ] } ]
          │ toResolverResponse
          ▼
RESOLVER  { resolved: { "tickers.etf": "tickers.etf" },
            listing: [ { symbol: "VOO", source: ["fmp"], type: "etf" },
                       { symbol: "BND", source: ["fmp"], type: "etf" } ] }
```

**Range key**
```
IN        "@VOO.price"
          │ resolveKeyDefaults
          ▼
PROVIDER  fetch("@VOO.price.daily.2016-10-17.to.2026-10-17")
          [ { key: "@VOO.price.daily.2016-10-17.to.2026-10-17",
              value: [ { date: "2026-10-15", close: 542 },
                       { date: "2026-10-16", close: 544 } ] } ]
          │ toResolverResponse
          ▼
RESOLVER  { resolved: { "@VOO.price": "@VOO.price.daily.2016-10-17.to.2026-10-17" },
            series: [ { date: "2026-10-15", close: 542 },
                      { date: "2026-10-16", close: 544 } ] }
```
