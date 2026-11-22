import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { defineConfig } from "tsup";

// esbuild knows the `node:sqlite` builtin and canonicalizes it to a bare
// `sqlite` specifier on output — but there is no bare `sqlite` builtin, so Node
// can't resolve it (and the external/plugin hooks run before this rename, so they
// can't fix it). Rewrite the emitted specifier back to `node:sqlite` after the
// Node build. Only scans the top level, where the Node entry + chunks land.
async function restoreNodeSqlite(dir: string): Promise<void> {
	for (const name of await readdir(dir)) {
		if (!name.endsWith(".js")) continue;
		const path = join(dir, name);
		const src = await readFile(path, "utf8");
		const fixed = src.replace(/(["'])sqlite\1/g, "$1node:sqlite$1");
		if (fixed !== src) await writeFile(path, fixed);
	}
}

// WEB-only: redirect the Node resolver module to its throwing browser stub, so
// the dynamic import in EtfMaker.create / Interpreter.create doesn't pull the
// Node provider factory (local DB, node:sqlite, process.env) into the web graph.
// Matches `.../createResolver.js` but not `.../createWebResolver.js`.
const stubNodeResolver = {
	name: "stub-node-resolver",
	setup(build: { onResolve: Function }) {
		build.onResolve({ filter: /(^|\/)createResolver(\.js)?$/ }, () => ({
			path: resolve("src/TickerResolver/createResolver.browser.ts"),
		}));
	},
};

export default defineConfig([
	// Node build: the library (index) + the CLI. Keeps the full provider factory.
	{
		entry: ["src/index.ts", "src/cli.ts"],
		format: ["esm"],
		platform: "node",
		target: "node20",
		dts: true,
		sourcemap: true,
		// `dist/` is cleaned once by the build script before tsup runs. Per-config
		// `clean` races the other configs here (they run concurrently and share
		// one output root), which would intermittently wipe their emitted .d.ts.
		// Bun-only builtin, reached via dynamic import only when running under Bun.
		external: ["bun:sqlite"],
		// The source CLI shebang points at tsx; the compiled CLI runs under node.
		banner: { js: "#!/usr/bin/env node" },
		async onSuccess() {
			await restoreNodeSqlite("dist");
		},
	},
	// Web build: browser-safe entry only. The WebDataProvider proxies to the host
	// backend; @sqlite.org/sqlite-wasm stays external (the host app resolves it).
	{
		entry: ["src/web.ts"],
		format: ["esm"],
		platform: "browser",
		target: "es2020",
		dts: true,
		sourcemap: true,
		outDir: "dist/web",
		external: ["@sqlite.org/sqlite-wasm"],
		esbuildPlugins: [stubNodeResolver],
	},
	// CodeMirror extension: self-contained in src/codemirror/, published as the
	// `./codemirror` subpath. Browser-targeted; the host app provides CodeMirror,
	// so @codemirror/* stay external. Bundles antlr4 (the lexer it reuses).
	{
		entry: ["src/codemirror/index.ts"],
		format: ["esm"],
		platform: "browser",
		target: "es2020",
		dts: true,
		sourcemap: true,
		outDir: "dist/codemirror",
		external: ["@codemirror/state", "@codemirror/view"],
	},
]);
