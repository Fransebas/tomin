// The CodeMirror 6 extension. A ViewPlugin re-lexes the document (via the shared
// highlightSpans, backed by the real ANTLR lexer) and turns each token span into
// a mark decoration carrying a `cm-psc-<category>` class, which the theme
// colours. Scripts are short (a portfolio definition, not a source tree), so
// re-lexing the whole document on every edit is cheap and keeps the plugin
// simple — no incremental state to get wrong.

import { RangeSetBuilder, type Extension } from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";
import { highlightSpans } from "./highlight.js";
import { classFor, portfolioScriptTheme } from "./theme.js";

function buildDecorations(view: EditorView): DecorationSet {
	const builder = new RangeSetBuilder<Decoration>();
	const source = view.state.doc.toString();
	// Spans come back in document order and never overlap, which is exactly the
	// order RangeSetBuilder requires.
	for (const span of highlightSpans(source)) {
		builder.add(
			span.from,
			span.to,
			Decoration.mark({ class: classFor(span.type) }),
		);
	}
	return builder.finish();
}

const highlighter = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;

		constructor(view: EditorView) {
			this.decorations = buildDecorations(view);
		}

		update(update: ViewUpdate) {
			if (update.docChanged) {
				this.decorations = buildDecorations(update.view);
			}
		}
	},
	{ decorations: (plugin) => plugin.decorations },
);

export type PortfolioScriptOptions = {
	// Include the bundled light/dark theme (default). Pass `false` to style the
	// `cm-psc-*` classes yourself.
	theme?: boolean;
};

// The one call a host needs: drop the result into an EditorView's `extensions`
// and PortfolioScript lights up.
//
//   new EditorView({ extensions: [portfolioScript()] });
//
export function portfolioScript(options: PortfolioScriptOptions = {}): Extension {
	const { theme = true } = options;
	return theme ? [highlighter, portfolioScriptTheme] : [highlighter];
}

// The bare highlighter (decorations only, no colours), for hosts assembling
// their own extension list.
export { highlighter as portfolioScriptHighlighter };
