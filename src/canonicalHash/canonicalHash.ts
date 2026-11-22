// Canonical hash of a PortfolioScript: a stable content identity where the *same*
// script always hashes the same, but cosmetic edits that don't change meaning —
// comments, indentation, extra blank lines, a trailing newline — do not. Useful as
// a dedupe key, a back-test cache key, or a "has this strategy actually changed?"
// check.
//
// This is purely LEXICAL — it hashes the canonical token form, not the raw text,
// and never runs the parser. Two things make it fall out of the lexer almost for
// free (see PortfolioScript.g4):
//   - `WS -> skip`             : whitespace never enters the token stream, so
//                                indentation/intra-line spacing can't matter.
//   - `*_COMMENT -> channel(HIDDEN)` : comments land on the HIDDEN channel, so
//                                filtering to the default channel drops them.
// On top of that we collapse runs of NEWLINE into one separator (and trim the
// edges) so blank lines and a trailing newline don't change the hash either.

import { CharStream, CommonTokenStream, Token } from "antlr4";
import PortfolioScriptLexer from "../generated/PortfolioScriptLexer.js";

// The ordered, canonical token labels a script reduces to. Each meaningful token
// becomes `TYPE:text` (e.g. `TICKER:AAPL`, `NUMBER_LIT:30`) — tagging by type as
// well as text means two tokens that happen to share text but not type can never
// alias two different scripts. NEWLINE is special-cased to a bare `NEWLINE`
// marker: consecutive newlines (blank lines) collapse to one, and leading/trailing
// ones are trimmed, so reformatting can't move the hash.
export function canonicalTokens(script: string): string[] {
	const chars = new CharStream(script);
	const lexer = new PortfolioScriptLexer(chars);
	// Hashing is about content, not validity: a malformed script should still hash
	// (and silently). Drop the default error listener so a bad token doesn't print
	// to stderr.
	lexer.removeErrorListeners();

	const tokens = new CommonTokenStream(lexer);
	tokens.fill();

	const labels: string[] = [];
	for (const token of tokens.tokens) {
		// EOF carries no content; HIDDEN-channel tokens are the comments we strip.
		if (token.type === Token.EOF) continue;
		if (token.channel !== Token.DEFAULT_CHANNEL) continue;

		if (token.type === PortfolioScriptLexer.NEWLINE) {
			// Collapse a run of newlines: skip if the previous label was already a
			// NEWLINE, and skip a leading one (nothing emitted yet).
			if (labels.length > 0 && labels[labels.length - 1] !== "NEWLINE") {
				labels.push("NEWLINE");
			}
			continue;
		}
		labels.push(`${tokenTypeName(lexer, token.type)}:${token.text}`);
	}
	// Trim a trailing NEWLINE run (a script ending in blank lines / a final newline).
	while (labels.length > 0 && labels[labels.length - 1] === "NEWLINE") {
		labels.pop();
	}
	return labels;
}

// A stable name for a token type to tag a label with. Prefer the symbolic name
// (TICKER, NUMBER_LIT); for a literal-only token (`+`, `,`) fall back to its
// literal name, stripped of ANTLR's surrounding quotes (`'+'` -> `+`). Both are
// stable text — deliberately NOT the numeric type id, which can shift when the
// grammar is regenerated and would move the hash of an unchanged script.
function tokenTypeName(lexer: PortfolioScriptLexer, type: number): string {
	const symbolic = lexer.symbolicNames[type];
	if (symbolic) return symbolic;
	const literal = lexer.literalNames[type];
	if (literal) return literal.replace(/^'|'$/g, "");
	return String(type);
}

// The canonical token labels joined into one string — the serialized form the
// digest reflects. A convenience for inspecting/diffing canonical forms by hand;
// `canonicalHash` serializes the same way internally.
export function canonicalString(script: string): string {
	return canonicalTokens(script).join("\n");
}

// A script's canonical digest together with the exact token labels it was taken
// over. The two are produced in one call so a caller showing the tokens (e.g. the
// CLI's `--tokens`) is guaranteed they are the very ones that produced `hash` —
// the digest and its explanation can never drift apart.
export type CanonicalHash = {
	/** SHA-256 hex of the canonical token form. */
	hash: string;
	/** The canonical token labels the digest was taken over, in order. */
	tokens: string[];
};

// Hash a script's canonical token form (SHA-256 hex) and return it alongside those
// tokens. Tokenizing once and hashing that same array is what keeps `hash` and
// `tokens` in lockstep.
//
// Async because it hashes via Web Crypto (`crypto.subtle.digest`), the one SHA-256
// that exists in both Node and the browser — `node:crypto` would drag a Node-only
// builtin into the web bundle, where EtfMaker (which re-exports this) ships. The
// digest is byte-identical to any other SHA-256 over the same UTF-8 bytes, so hashes
// from the earlier node:crypto implementation stay stable.
export async function canonicalHash(script: string): Promise<CanonicalHash> {
	const tokens = canonicalTokens(script);
	const bytes = new TextEncoder().encode(tokens.join("\n"));
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	const hash = Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
	return { hash, tokens };
}
