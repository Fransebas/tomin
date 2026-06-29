import { CharStream, CommonTokenStream } from "antlr4";
import PortfolioScriptLexer from "./generated/PortfolioScriptLexer.js";
import PortfolioScriptParser from "./generated/PortfolioScriptParser.js";
import Interpreter from "./Interpreter.js";

const input = `
(1 + 6) * 7
6 - 1
`;

function parse(script: string) {
    const chars = new CharStream(script);
    const lexer = new PortfolioScriptLexer(chars);
    const tokens = new CommonTokenStream(lexer);
    const parser = new PortfolioScriptParser(tokens);
    parser.buildParseTrees = true;
    return parser.program();
}

const tree = parse(input);
const interpreter = new Interpreter();
interpreter.interpret(tree);
