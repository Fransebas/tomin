// Public surface of the PortfolioScript CodeMirror extension, published as the
// `etfMaker/codemirror` subpath. The whole feature is contained in this folder;
// deleting it affects nothing but this one export.

export {
	portfolioScript,
	portfolioScriptHighlighter,
	type PortfolioScriptOptions,
} from "./extension.js";

export {
	portfolioScriptTheme,
	portfolioScriptLightTheme,
	portfolioScriptDarkTheme,
	classFor,
} from "./theme.js";

// The lexer-backed tokenizer, exposed for hosts that want to drive their own
// editor (not CodeMirror) off the same highlight categories.
export { highlightSpans } from "./highlight.js";
export type { HighlightSpan, HighlightTokenType } from "./highlight.js";
