// Generated from PortfolioScript.g4 by ANTLR 4.13.2

import {ParseTreeListener} from "antlr4";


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
 * This interface defines a complete listener for a parse tree produced by
 * `PortfolioScriptParser`.
 */
export default class PortfolioScriptListener extends ParseTreeListener {
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.program`.
	 * @param ctx the parse tree
	 */
	enterProgram?: (ctx: ProgramContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.program`.
	 * @param ctx the parse tree
	 */
	exitProgram?: (ctx: ProgramContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.declarations`.
	 * @param ctx the parse tree
	 */
	enterDeclarations?: (ctx: DeclarationsContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.declarations`.
	 * @param ctx the parse tree
	 */
	exitDeclarations?: (ctx: DeclarationsContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.var_declaration`.
	 * @param ctx the parse tree
	 */
	enterVar_declaration?: (ctx: Var_declarationContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.var_declaration`.
	 * @param ctx the parse tree
	 */
	exitVar_declaration?: (ctx: Var_declarationContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.statement`.
	 * @param ctx the parse tree
	 */
	enterStatement?: (ctx: StatementContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.statement`.
	 * @param ctx the parse tree
	 */
	exitStatement?: (ctx: StatementContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.expr_statement`.
	 * @param ctx the parse tree
	 */
	enterExpr_statement?: (ctx: Expr_statementContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.expr_statement`.
	 * @param ctx the parse tree
	 */
	exitExpr_statement?: (ctx: Expr_statementContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.line_function_call`.
	 * @param ctx the parse tree
	 */
	enterLine_function_call?: (ctx: Line_function_callContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.line_function_call`.
	 * @param ctx the parse tree
	 */
	exitLine_function_call?: (ctx: Line_function_callContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.if_statement`.
	 * @param ctx the parse tree
	 */
	enterIf_statement?: (ctx: If_statementContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.if_statement`.
	 * @param ctx the parse tree
	 */
	exitIf_statement?: (ctx: If_statementContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.elseif_clause`.
	 * @param ctx the parse tree
	 */
	enterElseif_clause?: (ctx: Elseif_clauseContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.elseif_clause`.
	 * @param ctx the parse tree
	 */
	exitElseif_clause?: (ctx: Elseif_clauseContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.else_statement`.
	 * @param ctx the parse tree
	 */
	enterElse_statement?: (ctx: Else_statementContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.else_statement`.
	 * @param ctx the parse tree
	 */
	exitElse_statement?: (ctx: Else_statementContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.for_statement`.
	 * @param ctx the parse tree
	 */
	enterFor_statement?: (ctx: For_statementContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.for_statement`.
	 * @param ctx the parse tree
	 */
	exitFor_statement?: (ctx: For_statementContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.break_statement`.
	 * @param ctx the parse tree
	 */
	enterBreak_statement?: (ctx: Break_statementContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.break_statement`.
	 * @param ctx the parse tree
	 */
	exitBreak_statement?: (ctx: Break_statementContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.continue_statement`.
	 * @param ctx the parse tree
	 */
	enterContinue_statement?: (ctx: Continue_statementContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.continue_statement`.
	 * @param ctx the parse tree
	 */
	exitContinue_statement?: (ctx: Continue_statementContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.block`.
	 * @param ctx the parse tree
	 */
	enterBlock?: (ctx: BlockContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.block`.
	 * @param ctx the parse tree
	 */
	exitBlock?: (ctx: BlockContext) => void;
	/**
	 * Enter a parse tree produced by the `AndExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterAndExpr?: (ctx: AndExprContext) => void;
	/**
	 * Exit a parse tree produced by the `AndExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitAndExpr?: (ctx: AndExprContext) => void;
	/**
	 * Enter a parse tree produced by the `MultiplicativeExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterMultiplicativeExpr?: (ctx: MultiplicativeExprContext) => void;
	/**
	 * Exit a parse tree produced by the `MultiplicativeExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitMultiplicativeExpr?: (ctx: MultiplicativeExprContext) => void;
	/**
	 * Enter a parse tree produced by the `OfExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterOfExpr?: (ctx: OfExprContext) => void;
	/**
	 * Exit a parse tree produced by the `OfExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitOfExpr?: (ctx: OfExprContext) => void;
	/**
	 * Enter a parse tree produced by the `ExponentialExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterExponentialExpr?: (ctx: ExponentialExprContext) => void;
	/**
	 * Exit a parse tree produced by the `ExponentialExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitExponentialExpr?: (ctx: ExponentialExprContext) => void;
	/**
	 * Enter a parse tree produced by the `EqualityExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterEqualityExpr?: (ctx: EqualityExprContext) => void;
	/**
	 * Exit a parse tree produced by the `EqualityExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitEqualityExpr?: (ctx: EqualityExprContext) => void;
	/**
	 * Enter a parse tree produced by the `AdditiveExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterAdditiveExpr?: (ctx: AdditiveExprContext) => void;
	/**
	 * Exit a parse tree produced by the `AdditiveExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitAdditiveExpr?: (ctx: AdditiveExprContext) => void;
	/**
	 * Enter a parse tree produced by the `ComparisonExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterComparisonExpr?: (ctx: ComparisonExprContext) => void;
	/**
	 * Exit a parse tree produced by the `ComparisonExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitComparisonExpr?: (ctx: ComparisonExprContext) => void;
	/**
	 * Enter a parse tree produced by the `XorExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterXorExpr?: (ctx: XorExprContext) => void;
	/**
	 * Exit a parse tree produced by the `XorExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitXorExpr?: (ctx: XorExprContext) => void;
	/**
	 * Enter a parse tree produced by the `ChainedExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterChainedExpr?: (ctx: ChainedExprContext) => void;
	/**
	 * Exit a parse tree produced by the `ChainedExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitChainedExpr?: (ctx: ChainedExprContext) => void;
	/**
	 * Enter a parse tree produced by the `UnaryExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterUnaryExpr?: (ctx: UnaryExprContext) => void;
	/**
	 * Exit a parse tree produced by the `UnaryExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitUnaryExpr?: (ctx: UnaryExprContext) => void;
	/**
	 * Enter a parse tree produced by the `OrExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	enterOrExpr?: (ctx: OrExprContext) => void;
	/**
	 * Exit a parse tree produced by the `OrExpr`
	 * labeled alternative in `PortfolioScriptParser.expr`.
	 * @param ctx the parse tree
	 */
	exitOrExpr?: (ctx: OrExprContext) => void;
	/**
	 * Enter a parse tree produced by the `PlainAtom`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 */
	enterPlainAtom?: (ctx: PlainAtomContext) => void;
	/**
	 * Exit a parse tree produced by the `PlainAtom`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 */
	exitPlainAtom?: (ctx: PlainAtomContext) => void;
	/**
	 * Enter a parse tree produced by the `TrailerExpr`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 */
	enterTrailerExpr?: (ctx: TrailerExprContext) => void;
	/**
	 * Exit a parse tree produced by the `TrailerExpr`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 */
	exitTrailerExpr?: (ctx: TrailerExprContext) => void;
	/**
	 * Enter a parse tree produced by the `PercentageExpr`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 */
	enterPercentageExpr?: (ctx: PercentageExprContext) => void;
	/**
	 * Exit a parse tree produced by the `PercentageExpr`
	 * labeled alternative in `PortfolioScriptParser.chain_expr`.
	 * @param ctx the parse tree
	 */
	exitPercentageExpr?: (ctx: PercentageExprContext) => void;
	/**
	 * Enter a parse tree produced by the `CallTrailer`
	 * labeled alternative in `PortfolioScriptParser.trailer`.
	 * @param ctx the parse tree
	 */
	enterCallTrailer?: (ctx: CallTrailerContext) => void;
	/**
	 * Exit a parse tree produced by the `CallTrailer`
	 * labeled alternative in `PortfolioScriptParser.trailer`.
	 * @param ctx the parse tree
	 */
	exitCallTrailer?: (ctx: CallTrailerContext) => void;
	/**
	 * Enter a parse tree produced by the `DotTrailer`
	 * labeled alternative in `PortfolioScriptParser.trailer`.
	 * @param ctx the parse tree
	 */
	enterDotTrailer?: (ctx: DotTrailerContext) => void;
	/**
	 * Exit a parse tree produced by the `DotTrailer`
	 * labeled alternative in `PortfolioScriptParser.trailer`.
	 * @param ctx the parse tree
	 */
	exitDotTrailer?: (ctx: DotTrailerContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.atom`.
	 * @param ctx the parse tree
	 */
	enterAtom?: (ctx: AtomContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.atom`.
	 * @param ctx the parse tree
	 */
	exitAtom?: (ctx: AtomContext) => void;
	/**
	 * Enter a parse tree produced by `PortfolioScriptParser.arguments`.
	 * @param ctx the parse tree
	 */
	enterArguments?: (ctx: ArgumentsContext) => void;
	/**
	 * Exit a parse tree produced by `PortfolioScriptParser.arguments`.
	 * @param ctx the parse tree
	 */
	exitArguments?: (ctx: ArgumentsContext) => void;
}

