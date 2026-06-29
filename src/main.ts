import { CharStream, CommonTokenStream, ParserRuleContext } from "antlr4";
import PortfolioScriptLexer from "./generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "./generated/PortfolioScriptParser.js";

const input = `
add VOO , 100%
++ VOO, 100%
+TSLA, 10% \n
+RDDT, (RDDT.revenue / total_revenue) %
print
print 1 + 6

`;

function printTree(tree: ParserRuleContext, parser: PortfolioScriptParser) {
    for (let i = 0; i < tree.getChildCount(); i++) {
        const child = tree.getChild(i);
        if (child instanceof ParserRuleContext) {
            console.log(child.toStringTree(null, parser));
        }
    }
}

function parse(script: string) {
    const chars = new CharStream(script);
    const lexer = new PortfolioScriptLexer(chars);
    const tokens = new CommonTokenStream(lexer);
    tokens.fill();
    console.log(tokens.tokens.map((t: any) => `${lexer.symbolicNames[t.type] ?? t.type}: ${JSON.stringify(t.text)}`));
    const parser = new PortfolioScriptParser(tokens);

    parser.buildParseTrees = true;
    const tree = parser.program();

    printTree(tree, parser);
}

parse(input);
