import { CharStream, CommonTokenStream, ParserRuleContext } from "antlr4";
import PortfolioScriptLexer from "./generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "./generated/PortfolioScriptParser.js";
import Interpreter from "./Interpreter.js";

const input = `
abc = "hello"
xyz = "world"
abc + " " + xyz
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
    const parser = new PortfolioScriptParser(tokens);
    parser.buildParseTrees = true;
    const tree = parser.program();
    tokens.fill();
    console.log(tokens.tokens.map((t: any) => `${lexer.symbolicNames[t.type] ?? t.type}: ${JSON.stringify(t.text)}`));
    printTree(tree, parser);
    return tree;
}

const tree = parse(input);
const interpreter = new Interpreter();
interpreter.interpret(tree);
