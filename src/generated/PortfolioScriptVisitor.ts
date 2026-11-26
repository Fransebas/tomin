// Generated from PortfolioScript.g4 by ANTLR 4.13.2

import {ParseTreeVisitor} from 'antlr4';


import { ProgramContext } from "./PortfolioScriptParser.js";
import { DeclarationsContext } from "./PortfolioScriptParser.js";
import { Var_declarationContext } from "./PortfolioScriptParser.js";
import { StatementContext } from "./PortfolioScriptParser.js";
import { Expr_statementContext } from "./PortfolioScriptParser.js";
import { Line_function_callContext } from "./PortfolioScriptParser.js";
import { If_statementContext } from "./PortfolioScriptParser.js";
import { Elseif_clauseContext } from "./PortfolioScriptParser.js";
import { Else_statementContext } from "./PortfolioScriptParser.js";
import { For_statementContext } from "./PortfolioScriptParser.js";
import { Break_statementContext } from "./PortfolioScriptParser.js";
import { Continue_statementContext } from "./PortfolioScriptParser.js";
import { BlockContext } from "./PortfolioScriptParser.js";
import { AndExprContext } from "./PortfolioScriptParser.js";
import { MultiplicativeExprContext } from "./PortfolioScriptParser.js";
import { OfExprContext } from "./PortfolioScriptParser.js";
import { ExponentialExprContext } from "./PortfolioScriptParser.js";
import { EqualityExprContext } from "./PortfolioScriptParser.js";
import { AdditiveExprContext } from "./PortfolioScriptParser.js";
import { ComparisonExprContext } from "./PortfolioScriptParser.js";
import { XorExprContext } from "./PortfolioScriptParser.js";
import { ChainedExprContext } from "./PortfolioScriptParser.js";
import { UnaryExprContext } from "./PortfolioScriptParser.js";
import { OrExprContext } from "./PortfolioScriptParser.js";
import { PlainAtomContext } from "./PortfolioScriptParser.js";
import { TrailerExprContext } from "./PortfolioScriptParser.js";
import { PercentageExprContext } from "./PortfolioScriptParser.js";
import { CallTrailerContext } from "./PortfolioScriptParser.js";
import { DotTrailerContext } from "./PortfolioScriptParser.js";
import { AtomContext } from "./PortfolioScriptParser.js";
import { ArgumentsContext } from "./PortfolioScriptParser.js";


/**
 * This interface defines a complete generic visitor for a parse tree produced
 * by `PortfolioScriptParser`.
 *
 * @param <Result> The return type of the visit operation. Use `void` for
 * operations with no return type.
 */
export default class PortfolioScriptVisitor<Result> extends ParseTreeVisitor<Result> {
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.program`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitProgram?: (ctx: ProgramContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.declarations`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitDeclarations?: (ctx: DeclarationsContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.var_declaration`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitVar_declaration?: (ctx: Var_declarationContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.statement`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitStatement?: (ctx: StatementContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.expr_statement`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitExpr_statement?: (ctx: Expr_statementContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.line_function_call`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitLine_function_call?: (ctx: Line_function_callContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.if_statement`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitIf_statement?: (ctx: If_statementContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.elseif_clause`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitElseif_clause?: (ctx: Elseif_clauseContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.else_statement`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitElse_statement?: (ctx: Else_statementContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.for_statement`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitFor_statement?: (ctx: For_statementContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.break_statement`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitBreak_statement?: (ctx: Break_statementContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.continue_statement`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitContinue_statement?: (ctx: Continue_statementContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.block`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitBlock?: (ctx: BlockContext) => Result;
	/**
	 * Visit a parse tree produced by the `AndExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitAndExpr?: (ctx: AndExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `MultiplicativeExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitMultiplicativeExpr?: (ctx: MultiplicativeExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `OfExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitOfExpr?: (ctx: OfExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `ExponentialExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitExponentialExpr?: (ctx: ExponentialExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `EqualityExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitEqualityExpr?: (ctx: EqualityExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `AdditiveExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitAdditiveExpr?: (ctx: AdditiveExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `ComparisonExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitComparisonExpr?: (ctx: ComparisonExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `XorExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitXorExpr?: (ctx: XorExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `ChainedExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitChainedExpr?: (ctx: ChainedExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `UnaryExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitUnaryExpr?: (ctx: UnaryExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `OrExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitOrExpr?: (ctx: OrExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `PlainAtom`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitPlainAtom?: (ctx: PlainAtomContext) => Result;
	/**
	 * Visit a parse tree produced by the `TrailerExpr`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitTrailerExpr?: (ctx: TrailerExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `PercentageExpr`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitPercentageExpr?: (ctx: PercentageExprContext) => Result;
	/**
	 * Visit a parse tree produced by the `CallTrailer`
	 * labeled alternative in `PortfolioScriptParser.trailer`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitCallTrailer?: (ctx: CallTrailerContext) => Result;
	/**
	 * Visit a parse tree produced by the `DotTrailer`
	 * labeled alternative in `PortfolioScriptParser.trailer`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitDotTrailer?: (ctx: DotTrailerContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.atom`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitAtom?: (ctx: AtomContext) => Result;
	/**
	 * Visit a parse tree produced by `PortfolioScriptParser.arguments`.
	 * @param ctx the parse tree
	 * @return the visitor result
	 */
	visitArguments?: (ctx: ArgumentsContext) => Result;
}

