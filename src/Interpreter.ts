import { BuiltinsRegistry } from "./builtins/BuiltinsRegistry.js";
import { Enviroment } from "./Enviroment.js";
import { BreakStatement, ContinueStatement } from "./FlowExceptions/FlowExceptions.js";
import {
	AdditiveExprContext,
	AndExprContext,
	ArgumentsContext,
	AtomContext,
	BlockContext,
	CallTrailerContext,
	ChainedExprContext,
	ComparisonExprContext,
	DeclarationsContext,
	DotTrailerContext,
	EqualityExprContext,
	ExponentialExprContext,
	Expr_statementContext,
	For_statementContext,
	If_statementContext,
	Line_function_callContext,
	MultiplicativeExprContext,
	OfExprContext,
	OrExprContext,
	PercentageExprContext,
	PlainAtomContext,
	ProgramContext,
	StatementContext,
	TrailerExprContext,
	UnaryExprContext,
	Var_declarationContext,
	XorExprContext
} from "./generated/PortfolioScriptParser.js";
import PortfolioScriptVisitor from "./generated/PortfolioScriptVisitor.js";
import { Callable, describeArity } from "./models/Callable.js";
import { isIterable } from "./models/Iterable.js";
import { ObjectInstance } from "./models/ObjectInstance.js";
import { Percentage } from "./models/Percentage.js";
import { Arguments, Value } from "./models/Value.js";
import type { ResolverHandle } from "./TickerResolver/createResolver.js";

function tag(v: Value): string {
	return typeof v;
}

export default class Interpreter extends PortfolioScriptVisitor<Promise<Value>> {
	// For now we would only have a global enviroment to keep the scripts simple.
	private globalEnviroment = new Enviroment();

	private constructor(
		private resolverHandle: ResolverHandle
	) {
		super();
	}

	static async create(
		cachePath: string,
		provider: string,
		verbose = false,
	): Promise<Interpreter> {
		// Dynamic import so the Node-only provider factory (local/combined,
		// node:sqlite, process.env) stays out of a web bundle's static graph. Only
		// a caller that actually reaches this Node convenience pulls it in; the
		// browser builds its own handle and goes through createWithHandle instead.
		const { createTickerResolver } = await import(
			"./TickerResolver/createResolver.js"
		);
		return Interpreter.createWithHandle(
			await createTickerResolver(cachePath, provider, verbose),
		);
	}

	// Build an interpreter around an already-assembled resolver. This is how
	// tests get an interpreter without an API key or a cache file on disk.
	static async createWithHandle(
		resolverHandle: ResolverHandle,
	): Promise<Interpreter> {
		const interpreter = new Interpreter(resolverHandle);
		await new BuiltinsRegistry().loadBuiltins(
			interpreter.globalEnviroment,
			resolverHandle.resolver,
		);
		return interpreter;
	}

	public async interpret(tree: ProgramContext): Promise<Value> {
		try {
			let value = await this.visit(tree);
			this.resolverHandle.flush();
			return value;
		} catch (e) {
			if (e instanceof ContinueStatement) {
				throw new Error("Continue statement outside of loop");
			}
			if (e instanceof BreakStatement) {
				throw new Error("Break statement outside of loop");
			}
			throw e;
		}
	}

	// Release the resolver's cache. The sqlite image lives in WASM memory, so
	// whoever created the interpreter must call this when done with it.
	public close(): void {
		this.resolverHandle.flush();
		this.resolverHandle.close();
	}

	visitProgram = async (ctx: ProgramContext): Promise<Value> => {
		let last: Value = null;
		for (const declarations of ctx.declarations_list()) {
			last = await this.visit(declarations);
		}
		return last;
	};

	visitDeclarations = async (ctx: DeclarationsContext): Promise<Value> => {
		if (ctx.statement()) return await this.visit(ctx.statement());
		if (ctx.var_declaration()) return await this.visit(ctx.var_declaration());
		throw new Error("Wrong declaration");
	};

	visitVar_declaration = async (ctx: Var_declarationContext): Promise<Value> => {
		let name = ctx.IDENTIFIER().getText();
		let value = await this.visit(ctx.expr());
		this.globalEnviroment.define(name, value);
		return null;
	};

	visitBreak_statement = async (ctx: any): Promise<Value> => {
		throw new BreakStatement();
	}

	visitContinue_statement = async (ctx: any): Promise<Value> => {
		throw new ContinueStatement();
	}

	visitStatement = async (ctx: StatementContext): Promise<Value> => {
		if (ctx.expr_statement()) return await this.visit(ctx.expr_statement());
		if (ctx.line_function_call())
			return await this.visit(ctx.line_function_call());
		if (ctx.if_statement()) return await this.visit(ctx.if_statement());
		if (ctx.for_statement()) return await this.visit(ctx.for_statement());
		if (ctx.break_statement()) return await this.visit(ctx.break_statement());
		if (ctx.continue_statement()) return await this.visit(ctx.continue_statement());
		return null;
	};

	visitExpr_statement = async (ctx: Expr_statementContext): Promise<Value> => {
		let value = await this.visit(ctx.expr());
		// A bare zero-arity callable as a whole statement (e.g. `normalize`) is a
		// call: there's nothing else you could mean by naming it here, and the
		// line-function/paren forms can't express a no-argument call.
		if (value instanceof Callable) {
			if (value.minArity() === 0) {
				return await value.call(this.globalEnviroment, []);
			}
			// A callable that requires arguments named bare as a statement is almost
			// certainly a mistake (a forgotten call): it can't be auto-invoked and
			// its value is discarded, so flag it rather than silently no-op.
			throw new Error(
				`'${value}' expects ${value.minArity()} arguments but was used as a bare statement; call it with arguments`,
			);
		}
		return value;
	};

	visitLine_function_call = async (ctx: Line_function_callContext): Promise<Value> => {
		let functionName = ctx._op.text;
		let callee = this.globalEnviroment.get(functionName);

		if (!(callee instanceof Callable))
			throw new Error(
				`Trying to call on ${callee} which is not callable`,
			);

		let args: Arguments = await this.visit(ctx.arguments()) as Arguments;

		if (args.length < callee.minArity() || args.length > callee.arity())
			throw new Error(
				`'${functionName}' expects ${describeArity(callee.minArity(), callee.arity())} arguments but got ${args.length}`,
			);

		return callee.call(this.globalEnviroment, args);
	};

	visitIf_statement = async (ctx: If_statementContext): Promise<Value> => {
		const condition = await this.visit(ctx.expr());
		if (typeof condition !== "boolean") {
			throw new Error(
				"Condition in if statement must evaluate to a boolean",
			);
		}
		if (condition) {
			return await this.visit(ctx.block());
		} else {
			for (const elseif of ctx.elseif_clause_list()) {
				const condition = await this.visit(elseif.expr());
				if (typeof condition !== "boolean") {
					throw new Error(
						"Condition in if statement must evaluate to a boolean",
					);
				}
				if (condition) {
					return await this.visit(elseif.block());
				}
			}
			if (ctx.else_statement()) {
				return await this.visit(ctx.else_statement()!.block());
			}
		}
		return null;
	};

	visitFor_statement = async (ctx: For_statementContext): Promise<Value> => {
		let variable = ctx.IDENTIFIER().getText();
		// Loop variables are only to be used inside of the loop.
		if (this.globalEnviroment.has(variable)) {
			throw new Error(`Variable '${variable}' for loop already defined`);
		}

		let iterableExpression = await this.visit(ctx.expr());
		if (!isIterable(iterableExpression)) {
			throw new Error(`Expression in for loop is not iterable`);
		}

		try {
			for (let iterableValue of await iterableExpression.toIterable()) {
				try {
					// Rebind the loop variable each iteration; it is not a constant
					// because we redefine it every pass over the sequence.
					this.globalEnviroment.define(variable, iterableValue);
					await this.visit(ctx.block());
				} catch (e) {
					if (e instanceof ContinueStatement) {
						continue;
					}
					throw e;
				}
			}
		} catch (e) {
			if (e instanceof BreakStatement) {
				return null;
			}
			throw e;
		} finally {
			// This ensures the loop varible can't be used outside the loop context.
			this.globalEnviroment.remove(variable);
		}
		return null;
	};

	visitBlock = async (ctx: BlockContext): Promise<Value> => {
		let last: Value = null;
		for (const dclr of ctx.declarations_list()) {
			last = await this.visit(dclr);
		}
		return last;
	}

	visitChainedExpr = async (ctx: ChainedExprContext): Promise<Value> => {
		return await this.visit(ctx.chain_expr());
	};

	visitTrailerExpr = async (ctx: TrailerExprContext): Promise<Value> => {
		let value = await this.visit(ctx.atom());
		for (const trailer of ctx.trailer_list()) {
			if (trailer instanceof CallTrailerContext) {
				// This manages expressions like fnct()()()
				if (!(value instanceof Callable))
					throw new Error(
						`Trying to call on ${value} which is not callable`,
					);
				let args: Arguments = []
				if (trailer.arguments()) {
					args = await this.visit(trailer.arguments()) as Arguments;
				}
				if (args.length < value.minArity() || args.length > value.arity())
					throw new Error(
						`'${value}' expects ${describeArity(value.minArity(), value.arity())} arguments but got ${args.length}`,
					);
				value = await value.call(this.globalEnviroment, args);
			} else if (trailer instanceof DotTrailerContext) {
				// This handles expressions like obj.a.b.c.xyz
				let name = trailer.IDENTIFIER().getText();
				if (!(value instanceof ObjectInstance))
					throw new Error(
						`Trying to access a non object with .${name}`,
					);
				value = await value.get(name);
			}
		}
		return value;
	};

	visitMultiplicativeExpr = async (ctx: MultiplicativeExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		const right = await this.visit(ctx.expr(1));
		const op = ctx._op.text;

		switch (op) {
			case "*":
				if (typeof left === "number" && typeof right === "number")
					return left * right;
				if (left instanceof Percentage && right instanceof Percentage)
					return Percentage.multiply(left, right);
				break;
			case "/":
				if (typeof left === "number" && typeof right === "number")
					return left / right;
				if (left instanceof Percentage && right instanceof Percentage)
					return Percentage.divide(left, right);
				break;
			default:
				throw new Error(`Unknown operator '${op}'`);
		}

		throw new Error(
			`Cannot apply '${op}' to ${tag(left)} and ${tag(right)}`,
		);
	};

	visitOfExpr = async (ctx: OfExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		const right = await this.visit(ctx.expr(1));

		if (left instanceof Percentage && typeof right === "number")
			return right * (left.getValue() / 100);

		// TODO improve this error message to include types and values.
		throw new Error(`Cannot apply 'of' to ${tag(left)} and ${tag(right)}`);
	};

	visitExponentialExpr = async (ctx: ExponentialExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		const right = await this.visit(ctx.expr(1));

		if (typeof left === "number" && typeof right === "number")
			return Math.pow(left, right);

		// TODO improve this error message to include types and values.
		throw new Error(`Cannot apply ^ to ${tag(left)} and ${tag(right)}`);
	};

	visitUnaryExpr = async (ctx: UnaryExprContext): Promise<Value> => {
		const value = await this.visit(ctx.expr());
		if (typeof value === "number") {
			return -value;
		}

		// TODO improve this error message to include types and values.
		throw new Error(
			`Cannot apply unary - to ${tag(value)} since it's not a number`,
		);
	};

	visitEqualityExpr = async (ctx: EqualityExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		const right = await this.visit(ctx.expr(1));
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

	visitAdditiveExpr = async (ctx: AdditiveExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		const right = await this.visit(ctx.expr(1));
		const op = ctx._op.text;

		switch (op) {
			case "+":
				if (typeof left === "number" && typeof right === "number")
					return left + right;
				if (typeof left === "string" && typeof right === "string")
					return left + right;
				if (left instanceof Percentage && right instanceof Percentage)
					return Percentage.add(left, right);
				break;
			case "-":
				if (typeof left === "number" && typeof right === "number")
					return left - right;
				if (left instanceof Percentage && right instanceof Percentage)
					return Percentage.subtract(left, right);
				break;
			default:
				throw new Error(`Unknown operator '${op}'`);
		}

		throw new Error(
			`Cannot apply '${op}' to ${tag(left)} and ${tag(right)}`,
		);
	};

	visitComparisonExpr = async (ctx: ComparisonExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		const right = await this.visit(ctx.expr(1));
		const op = ctx._op.text;
		if (
			(typeof left === "number" && typeof right === "number") ||
			(typeof left === "string" && typeof right === "string")
		) {
			switch (op) {
				case ">":
					return left > right;
				case ">=":
					return left >= right;
				case "<":
					return left < right;
				case "<=":
					return left <= right;
			}
		}
		if (left instanceof Percentage && right instanceof Percentage) {
			switch (op) {
				case ">":
					return left.getValue() > right.getValue();
				case ">=":
					return left.getValue() >= right.getValue();
				case "<":
					return left.getValue() < right.getValue();
				case "<=":
					return left.getValue() <= right.getValue();
			}
		}
		throw new Error(
			`Cannot apply '${op}' to ${tag(left)} and ${tag(right)}`,
		);
	};

	visitXorExpr = async (ctx: XorExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		const right = await this.visit(ctx.expr(1));
		if (typeof left === "boolean" && typeof right === "boolean")
			return left !== right;
		throw new Error(`Cannot apply 'xor' to ${tag(left)} and ${tag(right)}`);
	};

	visitAndExpr = async (ctx: AndExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		if (left === false) return false; // short-circuit evaluation

		const right = await this.visit(ctx.expr(1));
		if (typeof left === "boolean" && typeof right === "boolean")
			return left && right;

		throw new Error(`Cannot apply 'and' to ${tag(left)} and ${tag(right)}`);
	};

	visitOrExpr = async (ctx: OrExprContext): Promise<Value> => {
		const left = await this.visit(ctx.expr(0));
		if (left === true) return true; // short-circuit evaluation

		const right = await this.visit(ctx.expr(1));
		if (typeof left === "boolean" && typeof right === "boolean")
			return left || right;
		throw new Error(`Cannot apply 'or' to ${tag(left)} and ${tag(right)}`);
	};

	visitPlainAtom = async (ctx: PlainAtomContext): Promise<Value> => {
		return await this.visit(ctx.atom());
	};

	visitPercentageExpr = async (ctx: PercentageExprContext): Promise<Value> => {
		let value = await this.visit(ctx.atom());
		if (typeof value == "number") return new Percentage(value);
		throw new Error(`Can't make percentage of ${value}`);
	};

	visitAtom = async (ctx: AtomContext): Promise<Value> => {
		if (ctx.NUMBER_LIT()) return this.visitNumberLit(ctx);
		if (ctx.PERCENTAGE_LIT()) return this.visitPercentageLit(ctx);
		if (ctx.STRING_LIT()) return this.visitStringLit(ctx);
		if (ctx.IDENTIFIER()) return this.visitIdentifier(ctx);
		if (ctx.TICKER()) return this.visitTicker(ctx);
		if (ctx.expr()) return await this.visit(ctx.expr()); // (expr)
		if (ctx.PERCENTAGE_CONSTANT()) return this.visitPercentageConstant(ctx);
		throw new Error("Unknown atom " + ctx.getText());
	};

	visitArguments = async (ctx: ArgumentsContext): Promise<Value> => {
		let args: Value[] = [];
		for (const expr of ctx.expr_list()) {
			args.push(await this.visit(expr));
		}
		return args;
	};

	// Atom visitors.

	private visitNumberLit = async (ctx: AtomContext): Promise<Value> => {
		return parseFloat(ctx.NUMBER_LIT()!.getText());
	};

	private visitPercentageLit = async (ctx: AtomContext): Promise<Value> => {
		const raw = ctx.PERCENTAGE_LIT()!.getText();
		return new Percentage(parseFloat(raw.slice(0, -1))); // strip %
	};

	private visitStringLit = async (ctx: AtomContext): Promise<Value> => {
		const raw = ctx.STRING_LIT()!.getText();
		return raw.slice(1, -1); // strip quotes
	};

	private visitIdentifier = async (ctx: AtomContext): Promise<Value> => {
		let variableName = ctx.IDENTIFIER().getText();
		return this.globalEnviroment.get(variableName);
	};

	// A ticker is lexically distinct from an identifier (ALL_CAPS), but resolves the
	// same way: ticker objects are registered in the environment under their symbol.
	private visitTicker = async (ctx: AtomContext): Promise<Value> => {
		let symbol = ctx.TICKER().getText();
		return this.globalEnviroment.get(symbol);
	};

	private visitPercentageConstant = async (ctx: AtomContext): Promise<Value> => {
		let constantName = ctx.getText();
		return this.globalEnviroment.get(constantName);
	}
}
