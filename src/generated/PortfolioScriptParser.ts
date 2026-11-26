// Generated from PortfolioScript.g4 by ANTLR 4.13.2
// noinspection ES6UnusedImports,JSUnusedGlobalSymbols,JSUnusedLocalSymbols

import {
	ATN,
	ATNDeserializer, DecisionState, DFA, FailedPredicateException,
	RecognitionException, NoViableAltException, BailErrorStrategy,
	Parser, ParserATNSimulator,
	RuleContext, ParserRuleContext, PredictionMode, PredictionContextCache,
	TerminalNode, RuleNode,
	Token, TokenStream,
	Interval, IntervalSet
} from 'antlr4';
import PortfolioScriptListener from "./PortfolioScriptListener.js";
import PortfolioScriptVisitor from "./PortfolioScriptVisitor.js";

// for running tests with parameters, TODO: discuss strategy for typed parameters in CI
// eslint-disable-next-line no-unused-vars
type int = number;

export default class PortfolioScriptParser extends Parser {
	public static readonly T__0 = 1;
	public static readonly T__1 = 2;
	public static readonly T__2 = 3;
	public static readonly T__3 = 4;
	public static readonly T__4 = 5;
	public static readonly T__5 = 6;
	public static readonly T__6 = 7;
	public static readonly T__7 = 8;
	public static readonly T__8 = 9;
	public static readonly T__9 = 10;
	public static readonly T__10 = 11;
	public static readonly T__11 = 12;
	public static readonly T__12 = 13;
	public static readonly T__13 = 14;
	public static readonly T__14 = 15;
	public static readonly T__15 = 16;
	public static readonly T__16 = 17;
	public static readonly L_PAREN = 18;
	public static readonly R_PAREN = 19;
	public static readonly L_CURLY = 20;
	public static readonly R_CURLY = 21;
	public static readonly L_BRACKET = 22;
	public static readonly R_BRACKET = 23;
	public static readonly ASSIGN = 24;
	public static readonly EQQ = 25;
	public static readonly COMMA = 26;
	public static readonly DOLLAR = 27;
	public static readonly COLON = 28;
	public static readonly DOT = 29;
	public static readonly IF = 30;
	public static readonly ELSE = 31;
	public static readonly FOR = 32;
	public static readonly EACH = 33;
	public static readonly BREAK = 34;
	public static readonly CONTINUE = 35;
	public static readonly IN = 36;
	public static readonly END = 37;
	public static readonly PERCENT = 38;
	public static readonly UNDERSCORE = 39;
	public static readonly TICKER = 40;
	public static readonly IDENTIFIER = 41;
	public static readonly PERCENTAGE_CONSTANT = 42;
	public static readonly PERCENTAGE_LIT = 43;
	public static readonly NUMBER_LIT = 44;
	public static readonly STRING_LIT = 45;
	public static readonly LOCK_COMMENT = 46;
	public static readonly LINE_COMMENT = 47;
	public static readonly WS = 48;
	public static readonly NEWLINE = 49;
	public static override readonly EOF = Token.EOF;
	public static readonly RULE_program = 0;
	public static readonly RULE_declarations = 1;
	public static readonly RULE_var_declaration = 2;
	public static readonly RULE_statement = 3;
	public static readonly RULE_expr_statement = 4;
	public static readonly RULE_line_function_call = 5;
	public static readonly RULE_if_statement = 6;
	public static readonly RULE_elseif_clause = 7;
	public static readonly RULE_else_statement = 8;
	public static readonly RULE_for_statement = 9;
	public static readonly RULE_break_statement = 10;
	public static readonly RULE_continue_statement = 11;
	public static readonly RULE_block = 12;
	public static readonly RULE_expr = 13;
	public static readonly RULE_chain_expr = 14;
	public static readonly RULE_trailer = 15;
	public static readonly RULE_atom = 16;
	public static readonly RULE_arguments = 17;
	public static readonly literalNames: (string | null)[] = [ null, "'+'", 
                                                            "'++'", "'~'", 
                                                            "'~~'", "'^'", 
                                                            "'-'", "'*'", 
                                                            "'/'", "'of'", 
                                                            "'>'", "'>='", 
                                                            "'<'", "'<='", 
                                                            "'!='", "'and'", 
                                                            "'xor'", "'or'", 
                                                            "'('", "')'", 
                                                            "'{'", "'}'", 
                                                            "'['", "']'", 
                                                            "'='", "'=='", 
                                                            "','", "'$'", 
                                                            "':'", "'.'", 
                                                            "'if'", "'else'", 
                                                            "'for'", "'each'", 
                                                            "'break'", "'continue'", 
                                                            "'in'", "'end'", 
                                                            "'%'", "'_'", 
                                                            null, null, 
                                                            "'ALL%'" ];
	public static readonly symbolicNames: (string | null)[] = [ null, null, 
                                                             null, null, 
                                                             null, null, 
                                                             null, null, 
                                                             null, null, 
                                                             null, null, 
                                                             null, null, 
                                                             null, null, 
                                                             null, null, 
                                                             "L_PAREN", 
                                                             "R_PAREN", 
                                                             "L_CURLY", 
                                                             "R_CURLY", 
                                                             "L_BRACKET", 
                                                             "R_BRACKET", 
                                                             "ASSIGN", "EQQ", 
                                                             "COMMA", "DOLLAR", 
                                                             "COLON", "DOT", 
                                                             "IF", "ELSE", 
                                                             "FOR", "EACH", 
                                                             "BREAK", "CONTINUE", 
                                                             "IN", "END", 
                                                             "PERCENT", 
                                                             "UNDERSCORE", 
                                                             "TICKER", "IDENTIFIER", 
                                                             "PERCENTAGE_CONSTANT", 
                                                             "PERCENTAGE_LIT", 
                                                             "NUMBER_LIT", 
                                                             "STRING_LIT", 
                                                             "LOCK_COMMENT", 
                                                             "LINE_COMMENT", 
                                                             "WS", "NEWLINE" ];
	// tslint:disable:no-trailing-whitespace
	public static readonly ruleNames: string[] = [
		"program", "declarations", "var_declaration", "statement", "expr_statement", 
		"line_function_call", "if_statement", "elseif_clause", "else_statement", 
		"for_statement", "break_statement", "continue_statement", "block", "expr", 
		"chain_expr", "trailer", "atom", "arguments",
	];
	public get grammarFileName(): string { return "PortfolioScript.g4"; }
	public get literalNames(): (string | null)[] { return PortfolioScriptParser.literalNames; }
	public get symbolicNames(): (string | null)[] { return PortfolioScriptParser.symbolicNames; }
	public get ruleNames(): string[] { return PortfolioScriptParser.ruleNames; }
	public get serializedATN(): number[] { return PortfolioScriptParser._serializedATN; }

	protected createFailedPredicateException(predicate?: string, message?: string): FailedPredicateException {
		return new FailedPredicateException(this, predicate, message);
	}

	constructor(input: TokenStream) {
		super(input);
		this._interp = new ParserATNSimulator(this, PortfolioScriptParser._ATN, PortfolioScriptParser.DecisionsToDFA, new PredictionContextCache());
	}
	// @RuleVersion(0)
	public program(): ProgramContext {
		let localctx: ProgramContext = new ProgramContext(this, this._ctx, this.state);
		this.enterRule(localctx, 0, PortfolioScriptParser.RULE_program);
		let _la: number;
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 39;
			this._errHandler.sync(this);
			_la = this._input.LA(1);
			while ((((_la) & ~0x1F) === 0 && ((1 << _la) & 1074004062) !== 0) || ((((_la - 32)) & ~0x1F) === 0 && ((1 << (_la - 32)) & 147213) !== 0)) {
				{
				{
				this.state = 36;
				this.declarations();
				}
				}
				this.state = 41;
				this._errHandler.sync(this);
				_la = this._input.LA(1);
			}
			this.state = 42;
			this.match(PortfolioScriptParser.EOF);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public declarations(): DeclarationsContext {
		let localctx: DeclarationsContext = new DeclarationsContext(this, this._ctx, this.state);
		this.enterRule(localctx, 2, PortfolioScriptParser.RULE_declarations);
		try {
			this.state = 46;
			this._errHandler.sync(this);
			switch ( this._interp.adaptivePredict(this._input, 1, this._ctx) ) {
			case 1:
				this.enterOuterAlt(localctx, 1);
				{
				this.state = 44;
				this.var_declaration();
				}
				break;
			case 2:
				this.enterOuterAlt(localctx, 2);
				{
				this.state = 45;
				this.statement();
				}
				break;
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public var_declaration(): Var_declarationContext {
		let localctx: Var_declarationContext = new Var_declarationContext(this, this._ctx, this.state);
		this.enterRule(localctx, 4, PortfolioScriptParser.RULE_var_declaration);
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 48;
			this.match(PortfolioScriptParser.IDENTIFIER);
			this.state = 49;
			this.match(PortfolioScriptParser.ASSIGN);
			this.state = 50;
			this.expr(0);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public statement(): StatementContext {
		let localctx: StatementContext = new StatementContext(this, this._ctx, this.state);
		this.enterRule(localctx, 6, PortfolioScriptParser.RULE_statement);
		try {
			this.state = 59;
			this._errHandler.sync(this);
			switch ( this._interp.adaptivePredict(this._input, 2, this._ctx) ) {
			case 1:
				this.enterOuterAlt(localctx, 1);
				{
				this.state = 52;
				this.expr_statement();
				}
				break;
			case 2:
				this.enterOuterAlt(localctx, 2);
				{
				this.state = 53;
				this.line_function_call();
				}
				break;
			case 3:
				this.enterOuterAlt(localctx, 3);
				{
				this.state = 54;
				this.if_statement();
				}
				break;
			case 4:
				this.enterOuterAlt(localctx, 4);
				{
				this.state = 55;
				this.for_statement();
				}
				break;
			case 5:
				this.enterOuterAlt(localctx, 5);
				{
				this.state = 56;
				this.break_statement();
				}
				break;
			case 6:
				this.enterOuterAlt(localctx, 6);
				{
				this.state = 57;
				this.continue_statement();
				}
				break;
			case 7:
				this.enterOuterAlt(localctx, 7);
				{
				this.state = 58;
				this.match(PortfolioScriptParser.NEWLINE);
				}
				break;
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public expr_statement(): Expr_statementContext {
		let localctx: Expr_statementContext = new Expr_statementContext(this, this._ctx, this.state);
		this.enterRule(localctx, 8, PortfolioScriptParser.RULE_expr_statement);
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 61;
			this.expr(0);
			this.state = 62;
			this.match(PortfolioScriptParser.NEWLINE);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public line_function_call(): Line_function_callContext {
		let localctx: Line_function_callContext = new Line_function_callContext(this, this._ctx, this.state);
		this.enterRule(localctx, 10, PortfolioScriptParser.RULE_line_function_call);
		let _la: number;
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 64;
			localctx._op = this._input.LT(1);
			_la = this._input.LA(1);
			if(!((((_la) & ~0x1F) === 0 && ((1 << _la) & 30) !== 0) || _la===41)) {
			    localctx._op = this._errHandler.recoverInline(this);
			}
			else {
				this._errHandler.reportMatch(this);
			    this.consume();
			}
			this.state = 65;
			this.arguments();
			this.state = 66;
			this.match(PortfolioScriptParser.NEWLINE);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public if_statement(): If_statementContext {
		let localctx: If_statementContext = new If_statementContext(this, this._ctx, this.state);
		this.enterRule(localctx, 12, PortfolioScriptParser.RULE_if_statement);
		let _la: number;
		try {
			let _alt: number;
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 68;
			this.match(PortfolioScriptParser.IF);
			this.state = 69;
			this.expr(0);
			this.state = 70;
			this.match(PortfolioScriptParser.COLON);
			this.state = 71;
			this.block();
			this.state = 75;
			this._errHandler.sync(this);
			_alt = this._interp.adaptivePredict(this._input, 3, this._ctx);
			while (_alt !== 2 && _alt !== ATN.INVALID_ALT_NUMBER) {
				if (_alt === 1) {
					{
					{
					this.state = 72;
					this.elseif_clause();
					}
					}
				}
				this.state = 77;
				this._errHandler.sync(this);
				_alt = this._interp.adaptivePredict(this._input, 3, this._ctx);
			}
			this.state = 79;
			this._errHandler.sync(this);
			_la = this._input.LA(1);
			if (_la===31) {
				{
				this.state = 78;
				this.else_statement();
				}
			}

			this.state = 81;
			this.match(PortfolioScriptParser.END);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public elseif_clause(): Elseif_clauseContext {
		let localctx: Elseif_clauseContext = new Elseif_clauseContext(this, this._ctx, this.state);
		this.enterRule(localctx, 14, PortfolioScriptParser.RULE_elseif_clause);
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 83;
			this.match(PortfolioScriptParser.ELSE);
			this.state = 84;
			this.match(PortfolioScriptParser.IF);
			this.state = 85;
			this.expr(0);
			this.state = 86;
			this.match(PortfolioScriptParser.COLON);
			this.state = 87;
			this.block();
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public else_statement(): Else_statementContext {
		let localctx: Else_statementContext = new Else_statementContext(this, this._ctx, this.state);
		this.enterRule(localctx, 16, PortfolioScriptParser.RULE_else_statement);
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 89;
			this.match(PortfolioScriptParser.ELSE);
			this.state = 90;
			this.match(PortfolioScriptParser.COLON);
			this.state = 91;
			this.block();
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public for_statement(): For_statementContext {
		let localctx: For_statementContext = new For_statementContext(this, this._ctx, this.state);
		this.enterRule(localctx, 18, PortfolioScriptParser.RULE_for_statement);
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 93;
			this.match(PortfolioScriptParser.FOR);
			this.state = 94;
			this.match(PortfolioScriptParser.EACH);
			this.state = 95;
			this.match(PortfolioScriptParser.IDENTIFIER);
			this.state = 96;
			this.match(PortfolioScriptParser.IN);
			this.state = 97;
			this.expr(0);
			this.state = 98;
			this.match(PortfolioScriptParser.COLON);
			this.state = 99;
			this.block();
			this.state = 100;
			this.match(PortfolioScriptParser.END);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public break_statement(): Break_statementContext {
		let localctx: Break_statementContext = new Break_statementContext(this, this._ctx, this.state);
		this.enterRule(localctx, 20, PortfolioScriptParser.RULE_break_statement);
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 102;
			this.match(PortfolioScriptParser.BREAK);
			this.state = 103;
			this.match(PortfolioScriptParser.NEWLINE);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public continue_statement(): Continue_statementContext {
		let localctx: Continue_statementContext = new Continue_statementContext(this, this._ctx, this.state);
		this.enterRule(localctx, 22, PortfolioScriptParser.RULE_continue_statement);
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 105;
			this.match(PortfolioScriptParser.CONTINUE);
			this.state = 106;
			this.match(PortfolioScriptParser.NEWLINE);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public block(): BlockContext {
		let localctx: BlockContext = new BlockContext(this, this._ctx, this.state);
		this.enterRule(localctx, 24, PortfolioScriptParser.RULE_block);
		let _la: number;
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 111;
			this._errHandler.sync(this);
			_la = this._input.LA(1);
			while ((((_la) & ~0x1F) === 0 && ((1 << _la) & 1074004062) !== 0) || ((((_la - 32)) & ~0x1F) === 0 && ((1 << (_la - 32)) & 147213) !== 0)) {
				{
				{
				this.state = 108;
				this.declarations();
				}
				}
				this.state = 113;
				this._errHandler.sync(this);
				_la = this._input.LA(1);
			}
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}

	public expr(): ExprContext;
	public expr(_p: number): ExprContext;
	// @RuleVersion(0)
	public expr(_p?: number): ExprContext {
		if (_p === undefined) {
			_p = 0;
		}

		let _parentctx: ParserRuleContext = this._ctx;
		let _parentState: number = this.state;
		let localctx: ExprContext = new ExprContext(this, this._ctx, _parentState);
		let _prevctx: ExprContext = localctx;
		let _startState: number = 26;
		this.enterRecursionRule(localctx, 26, PortfolioScriptParser.RULE_expr, _p);
		let _la: number;
		try {
			let _alt: number;
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 118;
			this._errHandler.sync(this);
			switch (this._input.LA(1)) {
			case 18:
			case 40:
			case 41:
			case 42:
			case 43:
			case 44:
			case 45:
				{
				localctx = new ChainedExprContext(this, localctx);
				this._ctx = localctx;
				_prevctx = localctx;

				this.state = 115;
				this.chain_expr();
				}
				break;
			case 6:
				{
				localctx = new UnaryExprContext(this, localctx);
				this._ctx = localctx;
				_prevctx = localctx;
				this.state = 116;
				(localctx as UnaryExprContext)._op = this.match(PortfolioScriptParser.T__5);
				this.state = 117;
				this.expr(9);
				}
				break;
			default:
				throw new NoViableAltException(this);
			}
			this._ctx.stop = this._input.LT(-1);
			this.state = 149;
			this._errHandler.sync(this);
			_alt = this._interp.adaptivePredict(this._input, 8, this._ctx);
			while (_alt !== 2 && _alt !== ATN.INVALID_ALT_NUMBER) {
				if (_alt === 1) {
					if (this._parseListeners != null) {
						this.triggerExitRuleEvent();
					}
					_prevctx = localctx;
					{
					this.state = 147;
					this._errHandler.sync(this);
					switch ( this._interp.adaptivePredict(this._input, 7, this._ctx) ) {
					case 1:
						{
						localctx = new ExponentialExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 120;
						if (!(this.precpred(this._ctx, 10))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 10)");
						}
						this.state = 121;
						(localctx as ExponentialExprContext)._op = this.match(PortfolioScriptParser.T__4);
						this.state = 122;
						this.expr(10);
						}
						break;
					case 2:
						{
						localctx = new MultiplicativeExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 123;
						if (!(this.precpred(this._ctx, 8))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 8)");
						}
						this.state = 124;
						(localctx as MultiplicativeExprContext)._op = this._input.LT(1);
						_la = this._input.LA(1);
						if(!(_la===7 || _la===8)) {
						    (localctx as MultiplicativeExprContext)._op = this._errHandler.recoverInline(this);
						}
						else {
							this._errHandler.reportMatch(this);
						    this.consume();
						}
						this.state = 125;
						this.expr(9);
						}
						break;
					case 3:
						{
						localctx = new OfExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 126;
						if (!(this.precpred(this._ctx, 7))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 7)");
						}
						this.state = 127;
						(localctx as OfExprContext)._op = this.match(PortfolioScriptParser.T__8);
						this.state = 128;
						this.expr(8);
						}
						break;
					case 4:
						{
						localctx = new AdditiveExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 129;
						if (!(this.precpred(this._ctx, 6))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 6)");
						}
						this.state = 130;
						(localctx as AdditiveExprContext)._op = this._input.LT(1);
						_la = this._input.LA(1);
						if(!(_la===1 || _la===6)) {
						    (localctx as AdditiveExprContext)._op = this._errHandler.recoverInline(this);
						}
						else {
							this._errHandler.reportMatch(this);
						    this.consume();
						}
						this.state = 131;
						this.expr(7);
						}
						break;
					case 5:
						{
						localctx = new ComparisonExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 132;
						if (!(this.precpred(this._ctx, 5))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 5)");
						}
						this.state = 133;
						(localctx as ComparisonExprContext)._op = this._input.LT(1);
						_la = this._input.LA(1);
						if(!((((_la) & ~0x1F) === 0 && ((1 << _la) & 15360) !== 0))) {
						    (localctx as ComparisonExprContext)._op = this._errHandler.recoverInline(this);
						}
						else {
							this._errHandler.reportMatch(this);
						    this.consume();
						}
						this.state = 134;
						this.expr(6);
						}
						break;
					case 6:
						{
						localctx = new EqualityExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 135;
						if (!(this.precpred(this._ctx, 4))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 4)");
						}
						this.state = 136;
						(localctx as EqualityExprContext)._op = this._input.LT(1);
						_la = this._input.LA(1);
						if(!(_la===14 || _la===25)) {
						    (localctx as EqualityExprContext)._op = this._errHandler.recoverInline(this);
						}
						else {
							this._errHandler.reportMatch(this);
						    this.consume();
						}
						this.state = 137;
						this.expr(5);
						}
						break;
					case 7:
						{
						localctx = new AndExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 138;
						if (!(this.precpred(this._ctx, 3))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 3)");
						}
						this.state = 139;
						(localctx as AndExprContext)._op = this.match(PortfolioScriptParser.T__14);
						this.state = 140;
						this.expr(4);
						}
						break;
					case 8:
						{
						localctx = new XorExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 141;
						if (!(this.precpred(this._ctx, 2))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 2)");
						}
						this.state = 142;
						(localctx as XorExprContext)._op = this.match(PortfolioScriptParser.T__15);
						this.state = 143;
						this.expr(3);
						}
						break;
					case 9:
						{
						localctx = new OrExprContext(this, new ExprContext(this, _parentctx, _parentState));
						this.pushNewRecursionContext(localctx, _startState, PortfolioScriptParser.RULE_expr);
						this.state = 144;
						if (!(this.precpred(this._ctx, 1))) {
							throw this.createFailedPredicateException("this.precpred(this._ctx, 1)");
						}
						this.state = 145;
						(localctx as OrExprContext)._op = this.match(PortfolioScriptParser.T__16);
						this.state = 146;
						this.expr(2);
						}
						break;
					}
					}
				}
				this.state = 151;
				this._errHandler.sync(this);
				_alt = this._interp.adaptivePredict(this._input, 8, this._ctx);
			}
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.unrollRecursionContexts(_parentctx);
		}
		return localctx;
	}
	// @RuleVersion(0)
	public chain_expr(): Chain_exprContext {
		let localctx: Chain_exprContext = new Chain_exprContext(this, this._ctx, this.state);
		this.enterRule(localctx, 28, PortfolioScriptParser.RULE_chain_expr);
		try {
			let _alt: number;
			this.state = 162;
			this._errHandler.sync(this);
			switch ( this._interp.adaptivePredict(this._input, 10, this._ctx) ) {
			case 1:
				localctx = new PlainAtomContext(this, localctx);
				this.enterOuterAlt(localctx, 1);
				{
				this.state = 152;
				this.atom();
				}
				break;
			case 2:
				localctx = new TrailerExprContext(this, localctx);
				this.enterOuterAlt(localctx, 2);
				{
				this.state = 153;
				this.atom();
				this.state = 155;
				this._errHandler.sync(this);
				_alt = 1;
				do {
					switch (_alt) {
					case 1:
						{
						{
						this.state = 154;
						this.trailer();
						}
						}
						break;
					default:
						throw new NoViableAltException(this);
					}
					this.state = 157;
					this._errHandler.sync(this);
					_alt = this._interp.adaptivePredict(this._input, 9, this._ctx);
				} while (_alt !== 2 && _alt !== ATN.INVALID_ALT_NUMBER);
				}
				break;
			case 3:
				localctx = new PercentageExprContext(this, localctx);
				this.enterOuterAlt(localctx, 3);
				{
				this.state = 159;
				this.atom();
				this.state = 160;
				this.match(PortfolioScriptParser.PERCENT);
				}
				break;
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public trailer(): TrailerContext {
		let localctx: TrailerContext = new TrailerContext(this, this._ctx, this.state);
		this.enterRule(localctx, 30, PortfolioScriptParser.RULE_trailer);
		let _la: number;
		try {
			this.state = 171;
			this._errHandler.sync(this);
			switch (this._input.LA(1)) {
			case 18:
				localctx = new CallTrailerContext(this, localctx);
				this.enterOuterAlt(localctx, 1);
				{
				this.state = 164;
				this.match(PortfolioScriptParser.L_PAREN);
				this.state = 166;
				this._errHandler.sync(this);
				_la = this._input.LA(1);
				if (_la===6 || _la===18 || ((((_la - 40)) & ~0x1F) === 0 && ((1 << (_la - 40)) & 63) !== 0)) {
					{
					this.state = 165;
					this.arguments();
					}
				}

				this.state = 168;
				this.match(PortfolioScriptParser.R_PAREN);
				}
				break;
			case 29:
				localctx = new DotTrailerContext(this, localctx);
				this.enterOuterAlt(localctx, 2);
				{
				this.state = 169;
				this.match(PortfolioScriptParser.DOT);
				this.state = 170;
				this.match(PortfolioScriptParser.IDENTIFIER);
				}
				break;
			default:
				throw new NoViableAltException(this);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public atom(): AtomContext {
		let localctx: AtomContext = new AtomContext(this, this._ctx, this.state);
		this.enterRule(localctx, 32, PortfolioScriptParser.RULE_atom);
		try {
			this.state = 183;
			this._errHandler.sync(this);
			switch (this._input.LA(1)) {
			case 18:
				this.enterOuterAlt(localctx, 1);
				{
				this.state = 173;
				this.match(PortfolioScriptParser.L_PAREN);
				this.state = 174;
				this.expr(0);
				this.state = 175;
				this.match(PortfolioScriptParser.R_PAREN);
				}
				break;
			case 43:
				this.enterOuterAlt(localctx, 2);
				{
				this.state = 177;
				this.match(PortfolioScriptParser.PERCENTAGE_LIT);
				}
				break;
			case 44:
				this.enterOuterAlt(localctx, 3);
				{
				this.state = 178;
				this.match(PortfolioScriptParser.NUMBER_LIT);
				}
				break;
			case 45:
				this.enterOuterAlt(localctx, 4);
				{
				this.state = 179;
				this.match(PortfolioScriptParser.STRING_LIT);
				}
				break;
			case 41:
				this.enterOuterAlt(localctx, 5);
				{
				this.state = 180;
				this.match(PortfolioScriptParser.IDENTIFIER);
				}
				break;
			case 40:
				this.enterOuterAlt(localctx, 6);
				{
				this.state = 181;
				this.match(PortfolioScriptParser.TICKER);
				}
				break;
			case 42:
				this.enterOuterAlt(localctx, 7);
				{
				this.state = 182;
				this.match(PortfolioScriptParser.PERCENTAGE_CONSTANT);
				}
				break;
			default:
				throw new NoViableAltException(this);
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}
	// @RuleVersion(0)
	public arguments(): ArgumentsContext {
		let localctx: ArgumentsContext = new ArgumentsContext(this, this._ctx, this.state);
		this.enterRule(localctx, 34, PortfolioScriptParser.RULE_arguments);
		let _la: number;
		try {
			this.enterOuterAlt(localctx, 1);
			{
			this.state = 185;
			this.expr(0);
			this.state = 190;
			this._errHandler.sync(this);
			_la = this._input.LA(1);
			while (_la===26) {
				{
				{
				this.state = 186;
				this.match(PortfolioScriptParser.COMMA);
				this.state = 187;
				this.expr(0);
				}
				}
				this.state = 192;
				this._errHandler.sync(this);
				_la = this._input.LA(1);
			}
			}
		}
		catch (re) {
			if (re instanceof RecognitionException) {
				localctx.exception = re;
				this._errHandler.reportError(this, re);
				this._errHandler.recover(this, re);
			} else {
				throw re;
			}
		}
		finally {
			this.exitRule();
		}
		return localctx;
	}

	public sempred(localctx: RuleContext, ruleIndex: number, predIndex: number): boolean {
		switch (ruleIndex) {
		case 13:
			return this.expr_sempred(localctx as ExprContext, predIndex);
		}
		return true;
	}
	private expr_sempred(localctx: ExprContext, predIndex: number): boolean {
		switch (predIndex) {
		case 0:
			return this.precpred(this._ctx, 10);
		case 1:
			return this.precpred(this._ctx, 8);
		case 2:
			return this.precpred(this._ctx, 7);
		case 3:
			return this.precpred(this._ctx, 6);
		case 4:
			return this.precpred(this._ctx, 5);
		case 5:
			return this.precpred(this._ctx, 4);
		case 6:
			return this.precpred(this._ctx, 3);
		case 7:
			return this.precpred(this._ctx, 2);
		case 8:
			return this.precpred(this._ctx, 1);
		}
		return true;
	}

	public static readonly _serializedATN: number[] = [4,1,49,194,2,0,7,0,2,
	1,7,1,2,2,7,2,2,3,7,3,2,4,7,4,2,5,7,5,2,6,7,6,2,7,7,7,2,8,7,8,2,9,7,9,2,
	10,7,10,2,11,7,11,2,12,7,12,2,13,7,13,2,14,7,14,2,15,7,15,2,16,7,16,2,17,
	7,17,1,0,5,0,38,8,0,10,0,12,0,41,9,0,1,0,1,0,1,1,1,1,3,1,47,8,1,1,2,1,2,
	1,2,1,2,1,3,1,3,1,3,1,3,1,3,1,3,1,3,3,3,60,8,3,1,4,1,4,1,4,1,5,1,5,1,5,
	1,5,1,6,1,6,1,6,1,6,1,6,5,6,74,8,6,10,6,12,6,77,9,6,1,6,3,6,80,8,6,1,6,
	1,6,1,7,1,7,1,7,1,7,1,7,1,7,1,8,1,8,1,8,1,8,1,9,1,9,1,9,1,9,1,9,1,9,1,9,
	1,9,1,9,1,10,1,10,1,10,1,11,1,11,1,11,1,12,5,12,110,8,12,10,12,12,12,113,
	9,12,1,13,1,13,1,13,1,13,3,13,119,8,13,1,13,1,13,1,13,1,13,1,13,1,13,1,
	13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,1,13,
	1,13,1,13,1,13,1,13,1,13,1,13,5,13,148,8,13,10,13,12,13,151,9,13,1,14,1,
	14,1,14,4,14,156,8,14,11,14,12,14,157,1,14,1,14,1,14,3,14,163,8,14,1,15,
	1,15,3,15,167,8,15,1,15,1,15,1,15,3,15,172,8,15,1,16,1,16,1,16,1,16,1,16,
	1,16,1,16,1,16,1,16,1,16,3,16,184,8,16,1,17,1,17,1,17,5,17,189,8,17,10,
	17,12,17,192,9,17,1,17,0,1,26,18,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,
	30,32,34,0,5,2,0,1,4,41,41,1,0,7,8,2,0,1,1,6,6,1,0,10,13,2,0,14,14,25,25,
	208,0,39,1,0,0,0,2,46,1,0,0,0,4,48,1,0,0,0,6,59,1,0,0,0,8,61,1,0,0,0,10,
	64,1,0,0,0,12,68,1,0,0,0,14,83,1,0,0,0,16,89,1,0,0,0,18,93,1,0,0,0,20,102,
	1,0,0,0,22,105,1,0,0,0,24,111,1,0,0,0,26,118,1,0,0,0,28,162,1,0,0,0,30,
	171,1,0,0,0,32,183,1,0,0,0,34,185,1,0,0,0,36,38,3,2,1,0,37,36,1,0,0,0,38,
	41,1,0,0,0,39,37,1,0,0,0,39,40,1,0,0,0,40,42,1,0,0,0,41,39,1,0,0,0,42,43,
	5,0,0,1,43,1,1,0,0,0,44,47,3,4,2,0,45,47,3,6,3,0,46,44,1,0,0,0,46,45,1,
	0,0,0,47,3,1,0,0,0,48,49,5,41,0,0,49,50,5,24,0,0,50,51,3,26,13,0,51,5,1,
	0,0,0,52,60,3,8,4,0,53,60,3,10,5,0,54,60,3,12,6,0,55,60,3,18,9,0,56,60,
	3,20,10,0,57,60,3,22,11,0,58,60,5,49,0,0,59,52,1,0,0,0,59,53,1,0,0,0,59,
	54,1,0,0,0,59,55,1,0,0,0,59,56,1,0,0,0,59,57,1,0,0,0,59,58,1,0,0,0,60,7,
	1,0,0,0,61,62,3,26,13,0,62,63,5,49,0,0,63,9,1,0,0,0,64,65,7,0,0,0,65,66,
	3,34,17,0,66,67,5,49,0,0,67,11,1,0,0,0,68,69,5,30,0,0,69,70,3,26,13,0,70,
	71,5,28,0,0,71,75,3,24,12,0,72,74,3,14,7,0,73,72,1,0,0,0,74,77,1,0,0,0,
	75,73,1,0,0,0,75,76,1,0,0,0,76,79,1,0,0,0,77,75,1,0,0,0,78,80,3,16,8,0,
	79,78,1,0,0,0,79,80,1,0,0,0,80,81,1,0,0,0,81,82,5,37,0,0,82,13,1,0,0,0,
	83,84,5,31,0,0,84,85,5,30,0,0,85,86,3,26,13,0,86,87,5,28,0,0,87,88,3,24,
	12,0,88,15,1,0,0,0,89,90,5,31,0,0,90,91,5,28,0,0,91,92,3,24,12,0,92,17,
	1,0,0,0,93,94,5,32,0,0,94,95,5,33,0,0,95,96,5,41,0,0,96,97,5,36,0,0,97,
	98,3,26,13,0,98,99,5,28,0,0,99,100,3,24,12,0,100,101,5,37,0,0,101,19,1,
	0,0,0,102,103,5,34,0,0,103,104,5,49,0,0,104,21,1,0,0,0,105,106,5,35,0,0,
	106,107,5,49,0,0,107,23,1,0,0,0,108,110,3,2,1,0,109,108,1,0,0,0,110,113,
	1,0,0,0,111,109,1,0,0,0,111,112,1,0,0,0,112,25,1,0,0,0,113,111,1,0,0,0,
	114,115,6,13,-1,0,115,119,3,28,14,0,116,117,5,6,0,0,117,119,3,26,13,9,118,
	114,1,0,0,0,118,116,1,0,0,0,119,149,1,0,0,0,120,121,10,10,0,0,121,122,5,
	5,0,0,122,148,3,26,13,10,123,124,10,8,0,0,124,125,7,1,0,0,125,148,3,26,
	13,9,126,127,10,7,0,0,127,128,5,9,0,0,128,148,3,26,13,8,129,130,10,6,0,
	0,130,131,7,2,0,0,131,148,3,26,13,7,132,133,10,5,0,0,133,134,7,3,0,0,134,
	148,3,26,13,6,135,136,10,4,0,0,136,137,7,4,0,0,137,148,3,26,13,5,138,139,
	10,3,0,0,139,140,5,15,0,0,140,148,3,26,13,4,141,142,10,2,0,0,142,143,5,
	16,0,0,143,148,3,26,13,3,144,145,10,1,0,0,145,146,5,17,0,0,146,148,3,26,
	13,2,147,120,1,0,0,0,147,123,1,0,0,0,147,126,1,0,0,0,147,129,1,0,0,0,147,
	132,1,0,0,0,147,135,1,0,0,0,147,138,1,0,0,0,147,141,1,0,0,0,147,144,1,0,
	0,0,148,151,1,0,0,0,149,147,1,0,0,0,149,150,1,0,0,0,150,27,1,0,0,0,151,
	149,1,0,0,0,152,163,3,32,16,0,153,155,3,32,16,0,154,156,3,30,15,0,155,154,
	1,0,0,0,156,157,1,0,0,0,157,155,1,0,0,0,157,158,1,0,0,0,158,163,1,0,0,0,
	159,160,3,32,16,0,160,161,5,38,0,0,161,163,1,0,0,0,162,152,1,0,0,0,162,
	153,1,0,0,0,162,159,1,0,0,0,163,29,1,0,0,0,164,166,5,18,0,0,165,167,3,34,
	17,0,166,165,1,0,0,0,166,167,1,0,0,0,167,168,1,0,0,0,168,172,5,19,0,0,169,
	170,5,29,0,0,170,172,5,41,0,0,171,164,1,0,0,0,171,169,1,0,0,0,172,31,1,
	0,0,0,173,174,5,18,0,0,174,175,3,26,13,0,175,176,5,19,0,0,176,184,1,0,0,
	0,177,184,5,43,0,0,178,184,5,44,0,0,179,184,5,45,0,0,180,184,5,41,0,0,181,
	184,5,40,0,0,182,184,5,42,0,0,183,173,1,0,0,0,183,177,1,0,0,0,183,178,1,
	0,0,0,183,179,1,0,0,0,183,180,1,0,0,0,183,181,1,0,0,0,183,182,1,0,0,0,184,
	33,1,0,0,0,185,190,3,26,13,0,186,187,5,26,0,0,187,189,3,26,13,0,188,186,
	1,0,0,0,189,192,1,0,0,0,190,188,1,0,0,0,190,191,1,0,0,0,191,35,1,0,0,0,
	192,190,1,0,0,0,15,39,46,59,75,79,111,118,147,149,157,162,166,171,183,190];

	private static __ATN: ATN;
	public static get _ATN(): ATN {
		if (!PortfolioScriptParser.__ATN) {
			PortfolioScriptParser.__ATN = new ATNDeserializer().deserialize(PortfolioScriptParser._serializedATN);
		}

		return PortfolioScriptParser.__ATN;
	}


	static DecisionsToDFA = PortfolioScriptParser._ATN.decisionToState.map( (ds: DecisionState, index: number) => new DFA(ds, index) );

}

export class ProgramContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public EOF(): TerminalNode {
		return this.getToken(PortfolioScriptParser.EOF, 0);
	}
	public declarations_list(): DeclarationsContext[] {
		return this.getTypedRuleContexts(DeclarationsContext) as DeclarationsContext[];
	}
	public declarations(i: number): DeclarationsContext {
		return this.getTypedRuleContext(DeclarationsContext, i) as DeclarationsContext;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_program;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterProgram) {
	 		listener.enterProgram(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitProgram) {
	 		listener.exitProgram(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitProgram) {
			return visitor.visitProgram(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class DeclarationsContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public var_declaration(): Var_declarationContext {
		return this.getTypedRuleContext(Var_declarationContext, 0) as Var_declarationContext;
	}
	public statement(): StatementContext {
		return this.getTypedRuleContext(StatementContext, 0) as StatementContext;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_declarations;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterDeclarations) {
	 		listener.enterDeclarations(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitDeclarations) {
	 		listener.exitDeclarations(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitDeclarations) {
			return visitor.visitDeclarations(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Var_declarationContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public IDENTIFIER(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IDENTIFIER, 0);
	}
	public ASSIGN(): TerminalNode {
		return this.getToken(PortfolioScriptParser.ASSIGN, 0);
	}
	public expr(): ExprContext {
		return this.getTypedRuleContext(ExprContext, 0) as ExprContext;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_var_declaration;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterVar_declaration) {
	 		listener.enterVar_declaration(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitVar_declaration) {
	 		listener.exitVar_declaration(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitVar_declaration) {
			return visitor.visitVar_declaration(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class StatementContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public expr_statement(): Expr_statementContext {
		return this.getTypedRuleContext(Expr_statementContext, 0) as Expr_statementContext;
	}
	public line_function_call(): Line_function_callContext {
		return this.getTypedRuleContext(Line_function_callContext, 0) as Line_function_callContext;
	}
	public if_statement(): If_statementContext {
		return this.getTypedRuleContext(If_statementContext, 0) as If_statementContext;
	}
	public for_statement(): For_statementContext {
		return this.getTypedRuleContext(For_statementContext, 0) as For_statementContext;
	}
	public break_statement(): Break_statementContext {
		return this.getTypedRuleContext(Break_statementContext, 0) as Break_statementContext;
	}
	public continue_statement(): Continue_statementContext {
		return this.getTypedRuleContext(Continue_statementContext, 0) as Continue_statementContext;
	}
	public NEWLINE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.NEWLINE, 0);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_statement;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterStatement) {
	 		listener.enterStatement(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitStatement) {
	 		listener.exitStatement(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitStatement) {
			return visitor.visitStatement(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Expr_statementContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public expr(): ExprContext {
		return this.getTypedRuleContext(ExprContext, 0) as ExprContext;
	}
	public NEWLINE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.NEWLINE, 0);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_expr_statement;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterExpr_statement) {
	 		listener.enterExpr_statement(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitExpr_statement) {
	 		listener.exitExpr_statement(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitExpr_statement) {
			return visitor.visitExpr_statement(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Line_function_callContext extends ParserRuleContext {
	public _op!: Token;
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public arguments(): ArgumentsContext {
		return this.getTypedRuleContext(ArgumentsContext, 0) as ArgumentsContext;
	}
	public NEWLINE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.NEWLINE, 0);
	}
	public IDENTIFIER(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IDENTIFIER, 0);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_line_function_call;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterLine_function_call) {
	 		listener.enterLine_function_call(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitLine_function_call) {
	 		listener.exitLine_function_call(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitLine_function_call) {
			return visitor.visitLine_function_call(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class If_statementContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public IF(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IF, 0);
	}
	public expr(): ExprContext {
		return this.getTypedRuleContext(ExprContext, 0) as ExprContext;
	}
	public COLON(): TerminalNode {
		return this.getToken(PortfolioScriptParser.COLON, 0);
	}
	public block(): BlockContext {
		return this.getTypedRuleContext(BlockContext, 0) as BlockContext;
	}
	public END(): TerminalNode {
		return this.getToken(PortfolioScriptParser.END, 0);
	}
	public elseif_clause_list(): Elseif_clauseContext[] {
		return this.getTypedRuleContexts(Elseif_clauseContext) as Elseif_clauseContext[];
	}
	public elseif_clause(i: number): Elseif_clauseContext {
		return this.getTypedRuleContext(Elseif_clauseContext, i) as Elseif_clauseContext;
	}
	public else_statement(): Else_statementContext {
		return this.getTypedRuleContext(Else_statementContext, 0) as Else_statementContext;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_if_statement;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterIf_statement) {
	 		listener.enterIf_statement(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitIf_statement) {
	 		listener.exitIf_statement(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitIf_statement) {
			return visitor.visitIf_statement(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Elseif_clauseContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public ELSE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.ELSE, 0);
	}
	public IF(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IF, 0);
	}
	public expr(): ExprContext {
		return this.getTypedRuleContext(ExprContext, 0) as ExprContext;
	}
	public COLON(): TerminalNode {
		return this.getToken(PortfolioScriptParser.COLON, 0);
	}
	public block(): BlockContext {
		return this.getTypedRuleContext(BlockContext, 0) as BlockContext;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_elseif_clause;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterElseif_clause) {
	 		listener.enterElseif_clause(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitElseif_clause) {
	 		listener.exitElseif_clause(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitElseif_clause) {
			return visitor.visitElseif_clause(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Else_statementContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public ELSE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.ELSE, 0);
	}
	public COLON(): TerminalNode {
		return this.getToken(PortfolioScriptParser.COLON, 0);
	}
	public block(): BlockContext {
		return this.getTypedRuleContext(BlockContext, 0) as BlockContext;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_else_statement;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterElse_statement) {
	 		listener.enterElse_statement(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitElse_statement) {
	 		listener.exitElse_statement(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitElse_statement) {
			return visitor.visitElse_statement(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class For_statementContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public FOR(): TerminalNode {
		return this.getToken(PortfolioScriptParser.FOR, 0);
	}
	public EACH(): TerminalNode {
		return this.getToken(PortfolioScriptParser.EACH, 0);
	}
	public IDENTIFIER(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IDENTIFIER, 0);
	}
	public IN(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IN, 0);
	}
	public expr(): ExprContext {
		return this.getTypedRuleContext(ExprContext, 0) as ExprContext;
	}
	public COLON(): TerminalNode {
		return this.getToken(PortfolioScriptParser.COLON, 0);
	}
	public block(): BlockContext {
		return this.getTypedRuleContext(BlockContext, 0) as BlockContext;
	}
	public END(): TerminalNode {
		return this.getToken(PortfolioScriptParser.END, 0);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_for_statement;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterFor_statement) {
	 		listener.enterFor_statement(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitFor_statement) {
	 		listener.exitFor_statement(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitFor_statement) {
			return visitor.visitFor_statement(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Break_statementContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public BREAK(): TerminalNode {
		return this.getToken(PortfolioScriptParser.BREAK, 0);
	}
	public NEWLINE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.NEWLINE, 0);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_break_statement;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterBreak_statement) {
	 		listener.enterBreak_statement(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitBreak_statement) {
	 		listener.exitBreak_statement(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitBreak_statement) {
			return visitor.visitBreak_statement(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Continue_statementContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public CONTINUE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.CONTINUE, 0);
	}
	public NEWLINE(): TerminalNode {
		return this.getToken(PortfolioScriptParser.NEWLINE, 0);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_continue_statement;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterContinue_statement) {
	 		listener.enterContinue_statement(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitContinue_statement) {
	 		listener.exitContinue_statement(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitContinue_statement) {
			return visitor.visitContinue_statement(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class BlockContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public declarations_list(): DeclarationsContext[] {
		return this.getTypedRuleContexts(DeclarationsContext) as DeclarationsContext[];
	}
	public declarations(i: number): DeclarationsContext {
		return this.getTypedRuleContext(DeclarationsContext, i) as DeclarationsContext;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_block;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterBlock) {
	 		listener.enterBlock(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitBlock) {
	 		listener.exitBlock(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitBlock) {
			return visitor.visitBlock(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class ExprContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_expr;
	}
	public override copyFrom(ctx: ExprContext): void {
		super.copyFrom(ctx);
	}
}
export class AndExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterAndExpr) {
	 		listener.enterAndExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitAndExpr) {
	 		listener.exitAndExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitAndExpr) {
			return visitor.visitAndExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class MultiplicativeExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterMultiplicativeExpr) {
	 		listener.enterMultiplicativeExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitMultiplicativeExpr) {
	 		listener.exitMultiplicativeExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitMultiplicativeExpr) {
			return visitor.visitMultiplicativeExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class OfExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterOfExpr) {
	 		listener.enterOfExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitOfExpr) {
	 		listener.exitOfExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitOfExpr) {
			return visitor.visitOfExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class ExponentialExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterExponentialExpr) {
	 		listener.enterExponentialExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitExponentialExpr) {
	 		listener.exitExponentialExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitExponentialExpr) {
			return visitor.visitExponentialExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class EqualityExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public EQQ(): TerminalNode {
		return this.getToken(PortfolioScriptParser.EQQ, 0);
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterEqualityExpr) {
	 		listener.enterEqualityExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitEqualityExpr) {
	 		listener.exitEqualityExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitEqualityExpr) {
			return visitor.visitEqualityExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class AdditiveExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterAdditiveExpr) {
	 		listener.enterAdditiveExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitAdditiveExpr) {
	 		listener.exitAdditiveExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitAdditiveExpr) {
			return visitor.visitAdditiveExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class ComparisonExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterComparisonExpr) {
	 		listener.enterComparisonExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitComparisonExpr) {
	 		listener.exitComparisonExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitComparisonExpr) {
			return visitor.visitComparisonExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class XorExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterXorExpr) {
	 		listener.enterXorExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitXorExpr) {
	 		listener.exitXorExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitXorExpr) {
			return visitor.visitXorExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class ChainedExprContext extends ExprContext {
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public chain_expr(): Chain_exprContext {
		return this.getTypedRuleContext(Chain_exprContext, 0) as Chain_exprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterChainedExpr) {
	 		listener.enterChainedExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitChainedExpr) {
	 		listener.exitChainedExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitChainedExpr) {
			return visitor.visitChainedExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class UnaryExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr(): ExprContext {
		return this.getTypedRuleContext(ExprContext, 0) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterUnaryExpr) {
	 		listener.enterUnaryExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitUnaryExpr) {
	 		listener.exitUnaryExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitUnaryExpr) {
			return visitor.visitUnaryExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class OrExprContext extends ExprContext {
	public _op!: Token;
	constructor(parser: PortfolioScriptParser, ctx: ExprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterOrExpr) {
	 		listener.enterOrExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitOrExpr) {
	 		listener.exitOrExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitOrExpr) {
			return visitor.visitOrExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class Chain_exprContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_chain_expr;
	}
	public override copyFrom(ctx: Chain_exprContext): void {
		super.copyFrom(ctx);
	}
}
export class TrailerExprContext extends Chain_exprContext {
	constructor(parser: PortfolioScriptParser, ctx: Chain_exprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public atom(): AtomContext {
		return this.getTypedRuleContext(AtomContext, 0) as AtomContext;
	}
	public trailer_list(): TrailerContext[] {
		return this.getTypedRuleContexts(TrailerContext) as TrailerContext[];
	}
	public trailer(i: number): TrailerContext {
		return this.getTypedRuleContext(TrailerContext, i) as TrailerContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterTrailerExpr) {
	 		listener.enterTrailerExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitTrailerExpr) {
	 		listener.exitTrailerExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitTrailerExpr) {
			return visitor.visitTrailerExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class PlainAtomContext extends Chain_exprContext {
	constructor(parser: PortfolioScriptParser, ctx: Chain_exprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public atom(): AtomContext {
		return this.getTypedRuleContext(AtomContext, 0) as AtomContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterPlainAtom) {
	 		listener.enterPlainAtom(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitPlainAtom) {
	 		listener.exitPlainAtom(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitPlainAtom) {
			return visitor.visitPlainAtom(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class PercentageExprContext extends Chain_exprContext {
	constructor(parser: PortfolioScriptParser, ctx: Chain_exprContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public atom(): AtomContext {
		return this.getTypedRuleContext(AtomContext, 0) as AtomContext;
	}
	public PERCENT(): TerminalNode {
		return this.getToken(PortfolioScriptParser.PERCENT, 0);
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterPercentageExpr) {
	 		listener.enterPercentageExpr(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitPercentageExpr) {
	 		listener.exitPercentageExpr(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitPercentageExpr) {
			return visitor.visitPercentageExpr(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class TrailerContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_trailer;
	}
	public override copyFrom(ctx: TrailerContext): void {
		super.copyFrom(ctx);
	}
}
export class DotTrailerContext extends TrailerContext {
	constructor(parser: PortfolioScriptParser, ctx: TrailerContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public DOT(): TerminalNode {
		return this.getToken(PortfolioScriptParser.DOT, 0);
	}
	public IDENTIFIER(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IDENTIFIER, 0);
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterDotTrailer) {
	 		listener.enterDotTrailer(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitDotTrailer) {
	 		listener.exitDotTrailer(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitDotTrailer) {
			return visitor.visitDotTrailer(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
export class CallTrailerContext extends TrailerContext {
	constructor(parser: PortfolioScriptParser, ctx: TrailerContext) {
		super(parser, ctx.parentCtx, ctx.invokingState);
		super.copyFrom(ctx);
	}
	public L_PAREN(): TerminalNode {
		return this.getToken(PortfolioScriptParser.L_PAREN, 0);
	}
	public R_PAREN(): TerminalNode {
		return this.getToken(PortfolioScriptParser.R_PAREN, 0);
	}
	public arguments(): ArgumentsContext {
		return this.getTypedRuleContext(ArgumentsContext, 0) as ArgumentsContext;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterCallTrailer) {
	 		listener.enterCallTrailer(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitCallTrailer) {
	 		listener.exitCallTrailer(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitCallTrailer) {
			return visitor.visitCallTrailer(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class AtomContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public L_PAREN(): TerminalNode {
		return this.getToken(PortfolioScriptParser.L_PAREN, 0);
	}
	public expr(): ExprContext {
		return this.getTypedRuleContext(ExprContext, 0) as ExprContext;
	}
	public R_PAREN(): TerminalNode {
		return this.getToken(PortfolioScriptParser.R_PAREN, 0);
	}
	public PERCENTAGE_LIT(): TerminalNode {
		return this.getToken(PortfolioScriptParser.PERCENTAGE_LIT, 0);
	}
	public NUMBER_LIT(): TerminalNode {
		return this.getToken(PortfolioScriptParser.NUMBER_LIT, 0);
	}
	public STRING_LIT(): TerminalNode {
		return this.getToken(PortfolioScriptParser.STRING_LIT, 0);
	}
	public IDENTIFIER(): TerminalNode {
		return this.getToken(PortfolioScriptParser.IDENTIFIER, 0);
	}
	public TICKER(): TerminalNode {
		return this.getToken(PortfolioScriptParser.TICKER, 0);
	}
	public PERCENTAGE_CONSTANT(): TerminalNode {
		return this.getToken(PortfolioScriptParser.PERCENTAGE_CONSTANT, 0);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_atom;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterAtom) {
	 		listener.enterAtom(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitAtom) {
	 		listener.exitAtom(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitAtom) {
			return visitor.visitAtom(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}


export class ArgumentsContext extends ParserRuleContext {
	constructor(parser?: PortfolioScriptParser, parent?: ParserRuleContext, invokingState?: number) {
		super(parent, invokingState);
    	this.parser = parser;
	}
	public expr_list(): ExprContext[] {
		return this.getTypedRuleContexts(ExprContext) as ExprContext[];
	}
	public expr(i: number): ExprContext {
		return this.getTypedRuleContext(ExprContext, i) as ExprContext;
	}
	public COMMA_list(): TerminalNode[] {
	    	return this.getTokens(PortfolioScriptParser.COMMA);
	}
	public COMMA(i: number): TerminalNode {
		return this.getToken(PortfolioScriptParser.COMMA, i);
	}
    public get ruleIndex(): number {
    	return PortfolioScriptParser.RULE_arguments;
	}
	public enterRule(listener: PortfolioScriptListener): void {
	    if(listener.enterArguments) {
	 		listener.enterArguments(this);
		}
	}
	public exitRule(listener: PortfolioScriptListener): void {
	    if(listener.exitArguments) {
	 		listener.exitArguments(this);
		}
	}
	// @Override
	public accept<Result>(visitor: PortfolioScriptVisitor<Result>): Result {
		if (visitor.visitArguments) {
			return visitor.visitArguments(this);
		} else {
			return visitor.visitChildren(this);
		}
	}
}
