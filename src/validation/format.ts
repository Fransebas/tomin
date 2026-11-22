// Render validation Diagnostics for the terminal. The generic counterpart to
// parseErrors.ts's formatParseErrors: a count header followed by a
// blank-line-separated caret block per finding. Every rule's output flows through
// here, so a new rule needs no renderer of its own. Reuses the same caret
// primitives the syntax-error renderer draws with, so the two read identically.

import { interleaveBlank, sourceFrame } from "../parseErrors.js";
import type { Diagnostic } from "./types.js";

// One diagnostic as its multi-line block: a `file:line:col` (or bare `line:col`)
// header, the source frame with a caret under the offending token, and the
// optional note line beneath.
function formatDiagnostic(
	diagnostic: Diagnostic,
	lines: string[],
	fileName?: string,
): string {
	const where = fileName
		? `${fileName}:${diagnostic.line}:${diagnostic.column + 1}`
		: `${diagnostic.line}:${diagnostic.column + 1}`;
	const sourceLine = lines[diagnostic.line - 1] ?? "";
	const frame = sourceFrame(
		sourceLine,
		diagnostic.line,
		diagnostic.column,
		diagnostic.width,
		diagnostic.message,
	);
	const parts = [where, frame];
	if (diagnostic.note) parts.push(`  ${diagnostic.note}`);
	return parts.join("\n");
}

// Render every diagnostic for a script into one string. Returns "" when there are
// none, so a caller can treat the empty string as "nothing to report". `fileName`
// is optional and only dresses up each header.
export function formatDiagnostics(
	diagnostics: Diagnostic[],
	source: string,
	fileName?: string,
): string {
	if (diagnostics.length === 0) return "";
	const lines = source.split("\n");
	const header = `${diagnostics.length} problem${
		diagnostics.length === 1 ? "" : "s"
	}${fileName ? ` in ${fileName}` : ""}:`;
	const blocks = diagnostics.map((d) => formatDiagnostic(d, lines, fileName));
	return [header, "", ...interleaveBlank(blocks)].join("\n");
}
