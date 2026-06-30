import { Percentage } from "./atoms/Percentage.js";
import { Enviroment } from "./Enviroment.js";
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
	XorExprContext,
	AndExprContext,
	OrExprContext,
	PlainAtomContext,
	CallOrDotExprContext,
	PercentageExprContext,
	AtomContext,
	ArgumentsContext,
	OfExprContext,
	UnaryExprContext,
	Else_statementContext,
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

	private globalEnviroment = new Enviroment();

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
		if (ctx.statement()) return this.visit(ctx.statement());
		if (ctx.var_declaration()) return this.visit(ctx.var_declaration());
		throw new Error("Wrong declaration");
	};

	visitVar_declaration = (ctx: Var_declarationContext): Value => {
		let name = ctx.VAR_NAME.toString();
		let value = this.visit(ctx.expr());
		this.globalEnviroment.define(name, value);
		return null;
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
		const condition = this.visit(ctx.expr());
		if (typeof condition !== "boolean") {
			throw new Error("Condition in if statement must evaluate to a boolean");
		}
		if (condition){
			let last: Value = null;
			for (const stmt of ctx.statement_list()) {
				last = this.visit(stmt);
			}
			return last;
		} else if (ctx.else_statement()) {
			return this.visit(ctx.else_statement());
		}
		return null;
	};
	
	visitElse_statement = (ctx: Else_statementContext) : Value => {
		let last: Value = null;
		for (const stmt of ctx.statement_list()) {
			last = this.visit(stmt);
		}
		return last;
	}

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
		const left = this.visit(ctx.expr(0));
		const right = this.visit(ctx.expr(1));

		if (typeof left === "number" && typeof right === "number")
			return Math.pow(left, right);

		// TODO improve this error message to include types and values.
		throw new Error(`Cannot apply ^ to ${tag(left)} and ${tag(right)}`);
	};

	visitUnaryExpr = (ctx: UnaryExprContext) : Value => {
		const value = this.visit(ctx.expr());
		if (typeof value === "number") {
			return -value;
		}

		// TODO improve this error message to include types and values.
		throw new Error(`Cannot apply unary - to ${tag(value)} since it's not a number`);
	}

	visitEqualityExpr = (ctx: EqualityExprContext): Value => {
		const left = this.visit(ctx.expr(0));
		const right = this.visit(ctx.expr(1));
		const op = ctx._op.text;

		switch (op) {
			case "==":
				if (left instanceof Percentage && right instanceof Percentage)
					return left.getValue() === right.getValue();
				if (typeof left != typeof right) return false;
				return left === right;
			case "!=":
				if (left instanceof Percentage && right instanceof Percentage)
					return left.getValue() !== right.getValue();
				if (typeof left != typeof right) return true;
				return left !== right;
			default:
				throw new Error(`Unknown operator '${op}'`);
		}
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
		const left = this.visit(ctx.expr(0));
		const right = this.visit(ctx.expr(1));
		const op = ctx._op.text;
		if ( (typeof left === "number" && typeof right === "number") || typeof left === "string" && typeof right === "string" ) {
			switch (op) {
				case ">":  return left > right;
				case ">=": return left >= right;
				case "<":  return left < right;
				case "<=": return left <= right;
			}
		}
		if (left instanceof Percentage && right instanceof Percentage) {
			switch (op) {
				case ">":  return left.getValue() > right.getValue();
				case ">=": return left.getValue() >= right.getValue();
				case "<":  return left.getValue() < right.getValue();
				case "<=": return left.getValue() <= right.getValue();
			}
		}
		throw new Error(`Cannot apply '${op}' to ${tag(left)} and ${tag(right)}`);
	};

	visitXorExpr = (ctx: XorExprContext): Value => {
		const left = this.visit(ctx.expr(0));
		const right = this.visit(ctx.expr(1));
		if (typeof left === "boolean" && typeof right === "boolean")
			return left !== right;
		throw new Error(`Cannot apply 'xor' to ${tag(left)} and ${tag(right)}`);
	};

	visitAndExpr = (ctx: AndExprContext): Value => {
		const left = this.visit(ctx.expr(0));
		if (left === false) return false; // short-circuit evaluation
		
		const right = this.visit(ctx.expr(1));
		if (typeof left === "boolean" && typeof right === "boolean")
			return left && right;

		
		throw new Error(`Cannot apply 'and' to ${tag(left)} and ${tag(right)}`);
	};

	visitOrExpr = (ctx: OrExprContext): Value => {
		const left = this.visit(ctx.expr(0));
		if (left === true) return true; // short-circuit evaluation

		const right = this.visit(ctx.expr(1));
		if (typeof left === "boolean" && typeof right === "boolean")
			return left || right;
		throw new Error(`Cannot apply 'or' to ${tag(left)} and ${tag(right)}`);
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
		let variableName = ctx.IDENTIFIER.toString();
		return this.globalEnviroment.get(variableName);
	};

	private visitStringLit = (ctx: AtomContext): Value => {
		const raw = ctx.STRING_LIT()!.getText();
		return raw.slice(1, -1); // strip quotes
	};

	private visitIdentifier = (ctx: AtomContext): Value => {
		throw new Error("Not implemented");
	};
}
