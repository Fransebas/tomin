import { Percentage } from "./atoms/Percentage.js";
import {
	ProgramContext,
	DeclarationsContext,
	Var_declarationContext,
	StatementContext,
	Expr_statementContext,
	Line_function_callContext,
	If_statementContext,
	For_statementContext,
	PostfixExprContext,
	MultiplicativeExprContext,
	ExponentialExprContext,
	EqualityExprContext,
	AdditiveExprContext,
	ComparisonExprContext,
	PlainAtomContext,
	CallOrDotExprContext,
	PercentageExprContext,
	AtomContext,
	ArgumentsContext,
	OfExprContext,
} from "./generated/PortfolioScriptParser.js";
import PortfolioScriptVisitor from "./generated/PortfolioScriptVisitor.js";

export type Value = number | string | boolean | null | Percentage;

function tag(v: Value): string {
    if (v instanceof Percentage) return "percentage";
    if (typeof v === "number")   return "number";
    if (typeof v === "string")   return "string";
    if (typeof v === "boolean")  return "boolean";
    return "null";
}

export default class Interpreter extends PortfolioScriptVisitor<Value> {

	public interpret(tree: ProgramContext) {
		let value = this.visit(tree);
		console.log(value);
	}

	// TODO: temporary stubs for testing — revisit before finalising
	visitProgram = (ctx: ProgramContext): Value => {
		let last: Value = null;
		for (const stmt of ctx.statement_list()) {
			last = this.visit(stmt);
		}
		return last;
	};

	visitDeclarations = (ctx: DeclarationsContext): Value => {
		throw new Error("Not implemented");
	};

	visitVar_declaration = (ctx: Var_declarationContext): Value => {
		throw new Error("Not implemented");
	};

	// TODO: temporary stub — only handles expr_statement; other branches still throw
	visitStatement = (ctx: StatementContext): Value => {
		if (ctx.expr_statement()) return this.visit(ctx.expr_statement());
		return null;
	};

	// TODO: temporary stub — revisit before finalising
	visitExpr_statement = (ctx: Expr_statementContext): Value => {
		return this.visit(ctx.expr());
	};

	visitLine_function_call = (ctx: Line_function_callContext): Value => {
		throw new Error("Not implemented");
	};

	visitIf_statement = (ctx: If_statementContext): Value => {
		throw new Error("Not implemented");
	};

	visitFor_statement = (ctx: For_statementContext): Value => {
		throw new Error("Not implemented");
	};

	// TODO: temporary stub — revisit before finalising
	visitPostfixExpr = (ctx: PostfixExprContext): Value => {
		return this.visit(ctx.postfix_expr());
	};

	visitMultiplicativeExpr = (ctx: MultiplicativeExprContext): Value => {
		const left = this.visit(ctx.expr(0));
		const right = this.visit(ctx.expr(1));
		const op = ctx._op.text;

		switch (op) {
			case "*":
				if (typeof left === "number" && typeof right === "number")
					return left * right;
				if (left instanceof Percentage && right instanceof Percentage)
					return new Percentage(left.getValue() * right.getValue());
				break;
			case "/":
				if (typeof left === "number" && typeof right === "number")
					return left / right;
				if (left instanceof Percentage && right instanceof Percentage)
					return new Percentage(left.getValue() / right.getValue());
				break;
			default:
				throw new Error(`Unknown operator '${op}'`);
		}

		throw new Error(`Cannot apply '${op}' to ${tag(left)} and ${tag(right)}`);
	};

	visitOfExpr = (ctx: OfExprContext): Value => {
		const left = this.visit(ctx.expr(0));
		const right = this.visit(ctx.expr(1));

		if (left instanceof Percentage && typeof right === "number")
			return right * (left.getValue() / 100);

		// TODO improve this error message to include types and values.
		throw new Error(`Cannot apply 'of' to ${tag(left)} and ${tag(right)}`);
	};

	visitExponentialExpr = (ctx: ExponentialExprContext): Value => {
		throw new Error("Not implemented");
	};

	visitEqualityExpr = (ctx: EqualityExprContext): Value => {
		throw new Error("Not implemented");
	};

	visitAdditiveExpr = (ctx: AdditiveExprContext): Value => {
		const left = this.visit(ctx.expr(0));
		const right = this.visit(ctx.expr(1));
		const op = ctx._op.text;

		switch (op) {
			case "+":
				if (typeof left === "number" && typeof right === "number")
					return left + right;
				if (typeof left === "string" && typeof right === "string")
					return left + right;
				if (left instanceof Percentage && right instanceof Percentage)
					return new Percentage(left.getValue() + right.getValue());
				break;
			case "-":
				if (typeof left === "number" && typeof right === "number")
					return left - right;
				if (left instanceof Percentage && right instanceof Percentage)
					return new Percentage(left.getValue() - right.getValue());
				break;
			default:
				throw new Error(`Unknown operator '${op}'`);
		}

		throw new Error(`Cannot apply '${op}' to ${tag(left)} and ${tag(right)}`);
	};

	visitComparisonExpr = (ctx: ComparisonExprContext): Value => {
		throw new Error("Not implemented");
	};

	// TODO: temporary stub — revisit before finalising
	visitPlainAtom = (ctx: PlainAtomContext): Value => {
		return this.visit(ctx.atom());
	};

	visitCallOrDotExpr = (ctx: CallOrDotExprContext): Value => {
		throw new Error("Not implemented");
	};

	visitPercentageExpr = (ctx: PercentageExprContext): Value => {
		throw new Error("Not implemented");
	};

	visitAtom = (ctx: AtomContext): Value => {
		if (ctx.NUMBER_LIT()) return this.visitNumberLit(ctx);
		if (ctx.PERCENTAGE_LIT()) return this.visitPercentageLit(ctx);
		if (ctx.VAR_NAME()) return this.visitVarName(ctx);
		if (ctx.STRING_LIT()) return this.visitStringLit(ctx);
		if (ctx.IDENTIFIER()) return this.visitIdentifier(ctx);
		if (ctx.expr()) return this.visit(ctx.expr()); // (expr)
		throw new Error("Unknown atom " + ctx.getText());
	};

	visitArguments = (ctx: ArgumentsContext): Value => {
		throw new Error("Not implemented");
	};


	// Atom visitors.

	private visitNumberLit = (ctx: AtomContext): Value => {
		return parseFloat(ctx.NUMBER_LIT()!.getText());
	};

	private visitPercentageLit = (ctx: AtomContext): Value => {
		const raw = ctx.PERCENTAGE_LIT()!.getText();
		return new Percentage(parseFloat(raw.slice(0, -1))); // strip %
	};

	private visitVarName = (ctx: AtomContext): Value => {
		throw new Error("Not implemented");
	};

	private visitStringLit = (ctx: AtomContext): Value => {
		const raw = ctx.STRING_LIT()!.getText();
		return raw.slice(1, -1); // strip quotes
	};

	private visitIdentifier = (ctx: AtomContext): Value => {
		throw new Error("Not implemented");
	};
}
