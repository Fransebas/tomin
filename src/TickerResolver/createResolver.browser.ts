// Build-time replacement for createResolver.ts in the WEB bundle (see the alias
// plugin in tsup.config.ts). The Node resolver assembles the local-DB/combined
// providers (node:sqlite) and reads process.env — none of which exist in a
// browser. EtfMaker.create / Interpreter.create dynamic-import createResolver, and
// esbuild follows dynamic imports, so without this swap that Node code (and
// node:sqlite) would land in the web graph. Swapping it here keeps the web bundle
// browser-only; the web path never calls these (it uses createWebTickerResolver),
// so throwing is the correct behavior if a Node convenience is invoked by mistake.

export async function createTickerResolver(): Promise<never> {
	throw new Error(
		"createTickerResolver is Node-only and unavailable in the browser build. " +
			"Use createWebTickerResolver() or createWebEtfMaker() instead.",
	);
}

export async function createOfflineTickerResolver(): Promise<never> {
	throw new Error(
		"createOfflineTickerResolver is Node-only and unavailable in the browser build.",
	);
}
