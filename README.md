# etfMaker

A DSL (PortfolioScript) for describing ETF/portfolio allocation strategies, with
an ANTLR4 grammar and a TypeScript interpreter. Ships two entry points:

- **`etfMaker`** — the Node build. Full data layer, including the local history
  DB provider (`node:sqlite`) and the vendor API providers.
- **`etfMaker/web`** — the browser build. The data layer is browser-safe: an
  OPFS-backed sqlite-wasm cache plus a `WebDataProvider` that proxies to your
  own backend instead of holding vendor API keys.

## Install

```sh
npm install etfMaker
```

### Browser usage requires `@sqlite.org/sqlite-wasm`

The web build (`etfMaker/web`) stores its ticker cache in the browser via
[`@sqlite.org/sqlite-wasm`](https://www.npmjs.com/package/@sqlite.org/sqlite-wasm).
It is declared as an **optional peer dependency** — Node-only consumers don't
need it, but if you import `etfMaker/web` you must install it yourself so your
app controls the version and how the WASM asset is bundled:

```sh
npm install @sqlite.org/sqlite-wasm
```

## Bundler setup for the web build

`@sqlite.org/sqlite-wasm` loads a separate `sqlite3.wasm` file **at runtime**,
resolving its URL relative to its own script. Bundlers that pre-bundle or rewrite
dependencies can break that relative path, so the WASM fails to load (commonly a
`403` in the dev server). This is standard for the package — its own demos carry
the same setup. Apply the one-time config for your bundler:

### Vite

```ts
// vite.config.ts
import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: {
    // Keep Vite's dep optimizer from rewriting the package, so its runtime
    // path to sqlite3.wasm stays correct.
    exclude: ["@sqlite.org/sqlite-wasm"],
  },
});
```

If the package is hoisted/linked outside your app root and you hit an `@fs`
"not allowed to serve files outside of the project root" error, also widen the
dev-server allowlist:

```ts
server: { fs: { allow: [".."] } },
```

### Webpack / Next.js

Ensure `.wasm` is treated as an async WebAssembly asset and served:

```js
// next.config.js
module.exports = {
  webpack: (config) => {
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    return config;
  },
};
```

> **Note:** No cross-origin isolation (COOP/COEP) headers are required. The web
> build uses sqlite-wasm's SAHPool VFS, which does not rely on `SharedArrayBuffer`.

## Usage

```ts
// Browser
import { createWebEtfMaker } from "etfMaker/web";

const etf = await createWebEtfMaker({ /* WebDataProvider options */ });
```

```ts
// Node
import { EtfMaker } from "etfMaker";

const etf = await EtfMaker.create(/* resolver options */);
```

## Development

See [CLAUDE.md](./CLAUDE.md) for the grammar workflow, the dev CLI, and the
synthetic test-ticker fixtures.
