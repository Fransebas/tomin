---
layout: home

hero:
  name: Tomin
  text: PortfolioScript
  tagline: A small DSL for describing ETF/portfolio allocation strategies — plus a TypeScript interpreter you can embed in Node or the browser.
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Language reference
      link: /guide/language
    - theme: alt
      text: View on GitHub
      link: https://github.com/Fransebas/tomin

features:
  - title: A portfolio in a few lines
    details: "\"++ VOO, 100% / ~ TSLA, ALL%\" takes the S&P 500 and carves out one name. Weights, metrics, and basket math read like the English you'd use to describe the trade."
  - title: Real fundamentals, not just weights
    details: Every ticker is an object — dot into .revenue, .net_income, .total_debt, .per_share.revenue, .price, or an ETF's .holdings and .sectors, and filter or loop over them.
  - title: Embed it anywhere
    details: One facade (Tomin) runs, compiles, validates, and back-tests a script from Node or the browser, backed by a swappable data provider.
---
