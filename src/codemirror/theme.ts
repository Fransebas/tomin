// The default colours for PortfolioScript highlighting, as a CodeMirror theme
// extension. Each highlight category (see ./highlight.ts) is applied by the
// extension as the CSS class `cm-psc-<category>`; this theme colours those
// classes. Palette is One Light / One Dark, selected by `prefers-color-scheme`
// so a single extension looks right in both — style-mod (CodeMirror's theme
// engine) passes `@media` at-rules straight through.
//
// Don't want these colours? Pass `{ theme: false }` to `portfolioScript()` and
// supply your own `EditorView.theme` keyed on the same `cm-psc-*` classes.

import { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import type { HighlightTokenType } from "./highlight.js";

// The CSS class the extension stamps on a span of the given category.
export function classFor(type: HighlightTokenType): string {
	return `cm-psc-${type}`;
}

type Palette = Record<HighlightTokenType, string>;

const LIGHT: Palette = {
	keyword: "#a626a4",
	operatorKeyword: "#a626a4",
	operator: "#4078f2",
	ticker: "#b76b01",
	variable: "#383a42",
	number: "#986801",
	string: "#50a14f",
	constant: "#986801",
	punctuation: "#a0a1a7",
	comment: "#a0a1a7",
};

const DARK: Palette = {
	keyword: "#c678dd",
	operatorKeyword: "#c678dd",
	operator: "#56b6c2",
	ticker: "#d19a66",
	variable: "#abb2bf",
	number: "#d19a66",
	string: "#98c379",
	constant: "#d19a66",
	punctuation: "#7f848e",
	comment: "#7f848e",
};

function rules(palette: Palette): Record<string, Record<string, string>> {
	const out: Record<string, Record<string, string>> = {};
	for (const [type, color] of Object.entries(palette) as [
		HighlightTokenType,
		string,
	][]) {
		const style: Record<string, string> = { color };
		if (type === "comment") style.fontStyle = "italic";
		if (type === "keyword") style.fontWeight = "600";
		out[`.${classFor(type)}`] = style;
	}
	return out;
}

// Light palette by default, dark under `prefers-color-scheme: dark`.
export const portfolioScriptTheme: Extension = EditorView.theme({
	...rules(LIGHT),
	"@media (prefers-color-scheme: dark)": rules(DARK),
});

// Fixed-palette variants, for hosts that control light/dark themselves rather
// than deferring to the OS setting.
export const portfolioScriptLightTheme: Extension = EditorView.theme(
	rules(LIGHT),
);
export const portfolioScriptDarkTheme: Extension = EditorView.theme(
	rules(DARK),
	{ dark: true },
);
