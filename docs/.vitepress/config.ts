import { defineConfig } from "vitepress";

export default defineConfig({
	title: "Tomin",
	description: "PortfolioScript: a DSL for ETF/portfolio allocation strategies",
	base: "/tomin/",
	cleanUrls: true,
	// The product UI (../web) has no dark variant, so there's no dark palette
	// to port — keep the docs light-only to match rather than invent one.
	appearance: false,

	head: [
		["link", { rel: "preconnect", href: "https://fonts.googleapis.com" }],
		["link", { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" }],
		[
			"link",
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap",
			},
		],
	],

	themeConfig: {
		nav: [
			{ text: "Guide", link: "/guide/getting-started" },
			{ text: "Language reference", link: "/guide/language" },
			{ text: "CLI", link: "/guide/cli" },
		],

		sidebar: [
			{
				text: "Guide",
				items: [
					{ text: "Getting started", link: "/guide/getting-started" },
					{ text: "Language reference", link: "/guide/language" },
					{ text: "CLI reference", link: "/guide/cli" },
					{ text: "Embedding Tomin", link: "/guide/embedding" },
				],
			},
			// A future "Extending Tomin" group (e.g. "Writing a data provider")
			// belongs here once that guide exists.
		],

		socialLinks: [{ icon: "github", link: "https://github.com/Fransebas/tomin" }],

		search: {
			provider: "local",
		},
	},
});
