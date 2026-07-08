import { CharStream, CommonTokenStream, ParserRuleContext } from "antlr4";
import PortfolioScriptLexer from "./generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "./generated/PortfolioScriptParser.js";
import { ProgramContext } from "./generated/PortfolioScriptParser.js";

export type Parsed = {
    tree: ProgramContext;
    lexer: PortfolioScriptLexer;
    parser: PortfolioScriptParser;
    tokens: CommonTokenStream;
};

// Lex + parse a PortfolioScript source string into a program parse tree.
// Shared by the CLI, the playground and any test harness so they all agree on
// how a script becomes a tree.
export function parse(script: string): Parsed {
    const chars = new CharStream(script);
    const lexer = new PortfolioScriptLexer(chars);
    const tokens = new CommonTokenStream(lexer);
    const parser = new PortfolioScriptParser(tokens);
    parser.buildParseTrees = true;
    const tree = parser.program();
    return { tree, lexer, parser, tokens };
}

// A flat, human-readable dump of the token stream (name: "text").
export function describeTokens(parsed: Parsed): string[] {
    parsed.tokens.fill();
    return parsed.tokens.tokens.map(
        (t: any) => `${parsed.lexer.symbolicNames[t.type] ?? t.type}: ${JSON.stringify(t.text)}`,
    );
}

// The parse tree rendered as an s-expression, one top-level statement per line.
export function describeTree(parsed: Parsed): string[] {
    const lines: string[] = [];
    const tree = parsed.tree;
    for (let i = 0; i < tree.getChildCount(); i++) {
        const child = tree.getChild(i);
        if (child instanceof ParserRuleContext) {
            lines.push(child.toStringTree(null, parsed.parser));
        }
    }
    return lines;
}
