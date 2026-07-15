// Generated from /Users/fransebas/Documents/etfMaker/PortfolioScript.g4 by ANTLR 4.13.1
import org.antlr.v4.runtime.tree.ParseTreeListener;

/**
 * This interface defines a complete listener for a parse tree produced by
 * {@link PortfolioScriptParser}.
 */
public interface PortfolioScriptListener extends ParseTreeListener {
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#program}.
	 * @param ctx the parse tree
	 */
	void enterProgram(PortfolioScriptParser.ProgramContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#program}.
	 * @param ctx the parse tree
	 */
	void exitProgram(PortfolioScriptParser.ProgramContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#declarations}.
	 * @param ctx the parse tree
	 */
	void enterDeclarations(PortfolioScriptParser.DeclarationsContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#declarations}.
	 * @param ctx the parse tree
	 */
	void exitDeclarations(PortfolioScriptParser.DeclarationsContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#var_declaration}.
	 * @param ctx the parse tree
	 */
	void enterVar_declaration(PortfolioScriptParser.Var_declarationContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#var_declaration}.
	 * @param ctx the parse tree
	 */
	void exitVar_declaration(PortfolioScriptParser.Var_declarationContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#statement}.
	 * @param ctx the parse tree
	 */
	void enterStatement(PortfolioScriptParser.StatementContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#statement}.
	 * @param ctx the parse tree
	 */
	void exitStatement(PortfolioScriptParser.StatementContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#expr_statement}.
	 * @param ctx the parse tree
	 */
	void enterExpr_statement(PortfolioScriptParser.Expr_statementContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#expr_statement}.
	 * @param ctx the parse tree
	 */
	void exitExpr_statement(PortfolioScriptParser.Expr_statementContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#line_function_call}.
	 * @param ctx the parse tree
	 */
	void enterLine_function_call(PortfolioScriptParser.Line_function_callContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#line_function_call}.
	 * @param ctx the parse tree
	 */
	void exitLine_function_call(PortfolioScriptParser.Line_function_callContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#if_statement}.
	 * @param ctx the parse tree
	 */
	void enterIf_statement(PortfolioScriptParser.If_statementContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#if_statement}.
	 * @param ctx the parse tree
	 */
	void exitIf_statement(PortfolioScriptParser.If_statementContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#for_statement}.
	 * @param ctx the parse tree
	 */
	void enterFor_statement(PortfolioScriptParser.For_statementContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#for_statement}.
	 * @param ctx the parse tree
	 */
	void exitFor_statement(PortfolioScriptParser.For_statementContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#else_statement}.
	 * @param ctx the parse tree
	 */
	void enterElse_statement(PortfolioScriptParser.Else_statementContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#else_statement}.
	 * @param ctx the parse tree
	 */
	void exitElse_statement(PortfolioScriptParser.Else_statementContext ctx);
	/**
	 * Enter a parse tree produced by the {@code AndExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterAndExpr(PortfolioScriptParser.AndExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code AndExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitAndExpr(PortfolioScriptParser.AndExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code MultiplicativeExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterMultiplicativeExpr(PortfolioScriptParser.MultiplicativeExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code MultiplicativeExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitMultiplicativeExpr(PortfolioScriptParser.MultiplicativeExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code OfExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterOfExpr(PortfolioScriptParser.OfExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code OfExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitOfExpr(PortfolioScriptParser.OfExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code ExponentialExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterExponentialExpr(PortfolioScriptParser.ExponentialExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code ExponentialExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitExponentialExpr(PortfolioScriptParser.ExponentialExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code EqualityExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterEqualityExpr(PortfolioScriptParser.EqualityExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code EqualityExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitEqualityExpr(PortfolioScriptParser.EqualityExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code AdditiveExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterAdditiveExpr(PortfolioScriptParser.AdditiveExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code AdditiveExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitAdditiveExpr(PortfolioScriptParser.AdditiveExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code ComparisonExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterComparisonExpr(PortfolioScriptParser.ComparisonExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code ComparisonExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitComparisonExpr(PortfolioScriptParser.ComparisonExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code XorExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterXorExpr(PortfolioScriptParser.XorExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code XorExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitXorExpr(PortfolioScriptParser.XorExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code ChainedExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterChainedExpr(PortfolioScriptParser.ChainedExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code ChainedExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitChainedExpr(PortfolioScriptParser.ChainedExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code UnaryExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterUnaryExpr(PortfolioScriptParser.UnaryExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code UnaryExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitUnaryExpr(PortfolioScriptParser.UnaryExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code OrExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void enterOrExpr(PortfolioScriptParser.OrExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code OrExpr}
	 * labeled alternative in {@link PortfolioScriptParser#expr}.
	 * @param ctx the parse tree
	 */
	void exitOrExpr(PortfolioScriptParser.OrExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code PlainAtom}
	 * labeled alternative in {@link PortfolioScriptParser#chain_expr}.
	 * @param ctx the parse tree
	 */
	void enterPlainAtom(PortfolioScriptParser.PlainAtomContext ctx);
	/**
	 * Exit a parse tree produced by the {@code PlainAtom}
	 * labeled alternative in {@link PortfolioScriptParser#chain_expr}.
	 * @param ctx the parse tree
	 */
	void exitPlainAtom(PortfolioScriptParser.PlainAtomContext ctx);
	/**
	 * Enter a parse tree produced by the {@code TrailerExpr}
	 * labeled alternative in {@link PortfolioScriptParser#chain_expr}.
	 * @param ctx the parse tree
	 */
	void enterTrailerExpr(PortfolioScriptParser.TrailerExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code TrailerExpr}
	 * labeled alternative in {@link PortfolioScriptParser#chain_expr}.
	 * @param ctx the parse tree
	 */
	void exitTrailerExpr(PortfolioScriptParser.TrailerExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code PercentageExpr}
	 * labeled alternative in {@link PortfolioScriptParser#chain_expr}.
	 * @param ctx the parse tree
	 */
	void enterPercentageExpr(PortfolioScriptParser.PercentageExprContext ctx);
	/**
	 * Exit a parse tree produced by the {@code PercentageExpr}
	 * labeled alternative in {@link PortfolioScriptParser#chain_expr}.
	 * @param ctx the parse tree
	 */
	void exitPercentageExpr(PortfolioScriptParser.PercentageExprContext ctx);
	/**
	 * Enter a parse tree produced by the {@code CallTrailer}
	 * labeled alternative in {@link PortfolioScriptParser#trailer}.
	 * @param ctx the parse tree
	 */
	void enterCallTrailer(PortfolioScriptParser.CallTrailerContext ctx);
	/**
	 * Exit a parse tree produced by the {@code CallTrailer}
	 * labeled alternative in {@link PortfolioScriptParser#trailer}.
	 * @param ctx the parse tree
	 */
	void exitCallTrailer(PortfolioScriptParser.CallTrailerContext ctx);
	/**
	 * Enter a parse tree produced by the {@code DotTrailer}
	 * labeled alternative in {@link PortfolioScriptParser#trailer}.
	 * @param ctx the parse tree
	 */
	void enterDotTrailer(PortfolioScriptParser.DotTrailerContext ctx);
	/**
	 * Exit a parse tree produced by the {@code DotTrailer}
	 * labeled alternative in {@link PortfolioScriptParser#trailer}.
	 * @param ctx the parse tree
	 */
	void exitDotTrailer(PortfolioScriptParser.DotTrailerContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#atom}.
	 * @param ctx the parse tree
	 */
	void enterAtom(PortfolioScriptParser.AtomContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#atom}.
	 * @param ctx the parse tree
	 */
	void exitAtom(PortfolioScriptParser.AtomContext ctx);
	/**
	 * Enter a parse tree produced by {@link PortfolioScriptParser#arguments}.
	 * @param ctx the parse tree
	 */
	void enterArguments(PortfolioScriptParser.ArgumentsContext ctx);
	/**
	 * Exit a parse tree produced by {@link PortfolioScriptParser#arguments}.
	 * @param ctx the parse tree
	 */
	void exitArguments(PortfolioScriptParser.ArgumentsContext ctx);
}