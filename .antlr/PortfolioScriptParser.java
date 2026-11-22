// Generated from /Users/fransebas/Documents/alpaca-broker/etfMaker/PortfolioScript.g4 by ANTLR 4.13.1
import org.antlr.v4.runtime.atn.*;
import org.antlr.v4.runtime.dfa.DFA;
import org.antlr.v4.runtime.*;
import org.antlr.v4.runtime.misc.*;
import org.antlr.v4.runtime.tree.*;
import java.util.List;
import java.util.Iterator;
import java.util.ArrayList;

@SuppressWarnings({"all", "warnings", "unchecked", "unused", "cast", "CheckReturnValue"})
public class PortfolioScriptParser extends Parser {
	static { RuntimeMetaData.checkVersion("4.13.1", RuntimeMetaData.VERSION); }

	protected static final DFA[] _decisionToDFA;
	protected static final PredictionContextCache _sharedContextCache =
		new PredictionContextCache();
	public static final int
		T__0=1, T__1=2, T__2=3, T__3=4, T__4=5, T__5=6, T__6=7, T__7=8, T__8=9, 
		T__9=10, T__10=11, T__11=12, T__12=13, T__13=14, T__14=15, T__15=16, T__16=17, 
		L_PAREN=18, R_PAREN=19, L_CURLY=20, R_CURLY=21, L_BRACKET=22, R_BRACKET=23, 
		ASSIGN=24, EQQ=25, COMMA=26, DOLLAR=27, COLON=28, DOT=29, IF=30, ELSE=31, 
		FOR=32, EACH=33, BREAK=34, CONTINUE=35, IN=36, END=37, PERCENT=38, UNDERSCORE=39, 
		TICKER=40, IDENTIFIER=41, PERCENTAGE_CONSTANT=42, PERCENTAGE_LIT=43, NUMBER_LIT=44, 
		STRING_LIT=45, LOCK_COMMENT=46, LINE_COMMENT=47, WS=48, NEWLINE=49;
	public static final int
		RULE_program = 0, RULE_declarations = 1, RULE_var_declaration = 2, RULE_statement = 3, 
		RULE_expr_statement = 4, RULE_line_function_call = 5, RULE_if_statement = 6, 
		RULE_elseif_clause = 7, RULE_else_statement = 8, RULE_for_statement = 9, 
		RULE_break_statement = 10, RULE_continue_statement = 11, RULE_block = 12, 
		RULE_expr = 13, RULE_chain_expr = 14, RULE_trailer = 15, RULE_atom = 16, 
		RULE_arguments = 17;
	private static String[] makeRuleNames() {
		return new String[] {
			"program", "declarations", "var_declaration", "statement", "expr_statement", 
			"line_function_call", "if_statement", "elseif_clause", "else_statement", 
			"for_statement", "break_statement", "continue_statement", "block", "expr", 
			"chain_expr", "trailer", "atom", "arguments"
		};
	}
	public static final String[] ruleNames = makeRuleNames();

	private static String[] makeLiteralNames() {
		return new String[] {
			null, "'+'", "'++'", "'~'", "'~~'", "'^'", "'-'", "'*'", "'/'", "'of'", 
			"'>'", "'>='", "'<'", "'<='", "'!='", "'and'", "'xor'", "'or'", "'('", 
			"')'", "'{'", "'}'", "'['", "']'", "'='", "'=='", "','", "'$'", "':'", 
			"'.'", "'if'", "'else'", "'for'", "'each'", "'break'", "'continue'", 
			"'in'", "'end'", "'%'", "'_'", null, null, "'ALL%'"
		};
	}
	private static final String[] _LITERAL_NAMES = makeLiteralNames();
	private static String[] makeSymbolicNames() {
		return new String[] {
			null, null, null, null, null, null, null, null, null, null, null, null, 
			null, null, null, null, null, null, "L_PAREN", "R_PAREN", "L_CURLY", 
			"R_CURLY", "L_BRACKET", "R_BRACKET", "ASSIGN", "EQQ", "COMMA", "DOLLAR", 
			"COLON", "DOT", "IF", "ELSE", "FOR", "EACH", "BREAK", "CONTINUE", "IN", 
			"END", "PERCENT", "UNDERSCORE", "TICKER", "IDENTIFIER", "PERCENTAGE_CONSTANT", 
			"PERCENTAGE_LIT", "NUMBER_LIT", "STRING_LIT", "LOCK_COMMENT", "LINE_COMMENT", 
			"WS", "NEWLINE"
		};
	}
	private static final String[] _SYMBOLIC_NAMES = makeSymbolicNames();
	public static final Vocabulary VOCABULARY = new VocabularyImpl(_LITERAL_NAMES, _SYMBOLIC_NAMES);

	/**
	 * @deprecated Use {@link #VOCABULARY} instead.
	 */
	@Deprecated
	public static final String[] tokenNames;
	static {
		tokenNames = new String[_SYMBOLIC_NAMES.length];
		for (int i = 0; i < tokenNames.length; i++) {
			tokenNames[i] = VOCABULARY.getLiteralName(i);
			if (tokenNames[i] == null) {
				tokenNames[i] = VOCABULARY.getSymbolicName(i);
			}

			if (tokenNames[i] == null) {
				tokenNames[i] = "<INVALID>";
			}
		}
	}

	@Override
	@Deprecated
	public String[] getTokenNames() {
		return tokenNames;
	}

	@Override

	public Vocabulary getVocabulary() {
		return VOCABULARY;
	}

	@Override
	public String getGrammarFileName() { return "PortfolioScript.g4"; }

	@Override
	public String[] getRuleNames() { return ruleNames; }

	@Override
	public String getSerializedATN() { return _serializedATN; }

	@Override
	public ATN getATN() { return _ATN; }

	public PortfolioScriptParser(TokenStream input) {
		super(input);
		_interp = new ParserATNSimulator(this,_ATN,_decisionToDFA,_sharedContextCache);
	}

	@SuppressWarnings("CheckReturnValue")
	public static class ProgramContext extends ParserRuleContext {
		public TerminalNode EOF() { return getToken(PortfolioScriptParser.EOF, 0); }
		public List<DeclarationsContext> declarations() {
			return getRuleContexts(DeclarationsContext.class);
		}
		public DeclarationsContext declarations(int i) {
			return getRuleContext(DeclarationsContext.class,i);
		}
		public ProgramContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_program; }
	}

	public final ProgramContext program() throws RecognitionException {
		ProgramContext _localctx = new ProgramContext(_ctx, getState());
		enterRule(_localctx, 0, RULE_program);
		int _la;
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(39);
			_errHandler.sync(this);
			_la = _input.LA(1);
			while ((((_la) & ~0x3f) == 0 && ((1L << _la) & 632276094550110L) != 0)) {
				{
				{
				setState(36);
				declarations();
				}
				}
				setState(41);
				_errHandler.sync(this);
				_la = _input.LA(1);
			}
			setState(42);
			match(EOF);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class DeclarationsContext extends ParserRuleContext {
		public Var_declarationContext var_declaration() {
			return getRuleContext(Var_declarationContext.class,0);
		}
		public StatementContext statement() {
			return getRuleContext(StatementContext.class,0);
		}
		public DeclarationsContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_declarations; }
	}

	public final DeclarationsContext declarations() throws RecognitionException {
		DeclarationsContext _localctx = new DeclarationsContext(_ctx, getState());
		enterRule(_localctx, 2, RULE_declarations);
		try {
			setState(46);
			_errHandler.sync(this);
			switch ( getInterpreter().adaptivePredict(_input,1,_ctx) ) {
			case 1:
				enterOuterAlt(_localctx, 1);
				{
				setState(44);
				var_declaration();
				}
				break;
			case 2:
				enterOuterAlt(_localctx, 2);
				{
				setState(45);
				statement();
				}
				break;
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Var_declarationContext extends ParserRuleContext {
		public TerminalNode IDENTIFIER() { return getToken(PortfolioScriptParser.IDENTIFIER, 0); }
		public TerminalNode ASSIGN() { return getToken(PortfolioScriptParser.ASSIGN, 0); }
		public ExprContext expr() {
			return getRuleContext(ExprContext.class,0);
		}
		public Var_declarationContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_var_declaration; }
	}

	public final Var_declarationContext var_declaration() throws RecognitionException {
		Var_declarationContext _localctx = new Var_declarationContext(_ctx, getState());
		enterRule(_localctx, 4, RULE_var_declaration);
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(48);
			match(IDENTIFIER);
			setState(49);
			match(ASSIGN);
			setState(50);
			expr(0);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class StatementContext extends ParserRuleContext {
		public Expr_statementContext expr_statement() {
			return getRuleContext(Expr_statementContext.class,0);
		}
		public Line_function_callContext line_function_call() {
			return getRuleContext(Line_function_callContext.class,0);
		}
		public If_statementContext if_statement() {
			return getRuleContext(If_statementContext.class,0);
		}
		public For_statementContext for_statement() {
			return getRuleContext(For_statementContext.class,0);
		}
		public Break_statementContext break_statement() {
			return getRuleContext(Break_statementContext.class,0);
		}
		public Continue_statementContext continue_statement() {
			return getRuleContext(Continue_statementContext.class,0);
		}
		public TerminalNode NEWLINE() { return getToken(PortfolioScriptParser.NEWLINE, 0); }
		public StatementContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_statement; }
	}

	public final StatementContext statement() throws RecognitionException {
		StatementContext _localctx = new StatementContext(_ctx, getState());
		enterRule(_localctx, 6, RULE_statement);
		try {
			setState(59);
			_errHandler.sync(this);
			switch ( getInterpreter().adaptivePredict(_input,2,_ctx) ) {
			case 1:
				enterOuterAlt(_localctx, 1);
				{
				setState(52);
				expr_statement();
				}
				break;
			case 2:
				enterOuterAlt(_localctx, 2);
				{
				setState(53);
				line_function_call();
				}
				break;
			case 3:
				enterOuterAlt(_localctx, 3);
				{
				setState(54);
				if_statement();
				}
				break;
			case 4:
				enterOuterAlt(_localctx, 4);
				{
				setState(55);
				for_statement();
				}
				break;
			case 5:
				enterOuterAlt(_localctx, 5);
				{
				setState(56);
				break_statement();
				}
				break;
			case 6:
				enterOuterAlt(_localctx, 6);
				{
				setState(57);
				continue_statement();
				}
				break;
			case 7:
				enterOuterAlt(_localctx, 7);
				{
				setState(58);
				match(NEWLINE);
				}
				break;
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Expr_statementContext extends ParserRuleContext {
		public ExprContext expr() {
			return getRuleContext(ExprContext.class,0);
		}
		public TerminalNode NEWLINE() { return getToken(PortfolioScriptParser.NEWLINE, 0); }
		public Expr_statementContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_expr_statement; }
	}

	public final Expr_statementContext expr_statement() throws RecognitionException {
		Expr_statementContext _localctx = new Expr_statementContext(_ctx, getState());
		enterRule(_localctx, 8, RULE_expr_statement);
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(61);
			expr(0);
			setState(62);
			match(NEWLINE);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Line_function_callContext extends ParserRuleContext {
		public Token op;
		public ArgumentsContext arguments() {
			return getRuleContext(ArgumentsContext.class,0);
		}
		public TerminalNode NEWLINE() { return getToken(PortfolioScriptParser.NEWLINE, 0); }
		public TerminalNode IDENTIFIER() { return getToken(PortfolioScriptParser.IDENTIFIER, 0); }
		public Line_function_callContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_line_function_call; }
	}

	public final Line_function_callContext line_function_call() throws RecognitionException {
		Line_function_callContext _localctx = new Line_function_callContext(_ctx, getState());
		enterRule(_localctx, 10, RULE_line_function_call);
		int _la;
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(64);
			((Line_function_callContext)_localctx).op = _input.LT(1);
			_la = _input.LA(1);
			if ( !((((_la) & ~0x3f) == 0 && ((1L << _la) & 2199023255582L) != 0)) ) {
				((Line_function_callContext)_localctx).op = (Token)_errHandler.recoverInline(this);
			}
			else {
				if ( _input.LA(1)==Token.EOF ) matchedEOF = true;
				_errHandler.reportMatch(this);
				consume();
			}
			setState(65);
			arguments();
			setState(66);
			match(NEWLINE);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class If_statementContext extends ParserRuleContext {
		public TerminalNode IF() { return getToken(PortfolioScriptParser.IF, 0); }
		public ExprContext expr() {
			return getRuleContext(ExprContext.class,0);
		}
		public TerminalNode COLON() { return getToken(PortfolioScriptParser.COLON, 0); }
		public BlockContext block() {
			return getRuleContext(BlockContext.class,0);
		}
		public TerminalNode END() { return getToken(PortfolioScriptParser.END, 0); }
		public List<Elseif_clauseContext> elseif_clause() {
			return getRuleContexts(Elseif_clauseContext.class);
		}
		public Elseif_clauseContext elseif_clause(int i) {
			return getRuleContext(Elseif_clauseContext.class,i);
		}
		public Else_statementContext else_statement() {
			return getRuleContext(Else_statementContext.class,0);
		}
		public If_statementContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_if_statement; }
	}

	public final If_statementContext if_statement() throws RecognitionException {
		If_statementContext _localctx = new If_statementContext(_ctx, getState());
		enterRule(_localctx, 12, RULE_if_statement);
		int _la;
		try {
			int _alt;
			enterOuterAlt(_localctx, 1);
			{
			setState(68);
			match(IF);
			setState(69);
			expr(0);
			setState(70);
			match(COLON);
			setState(71);
			block();
			setState(75);
			_errHandler.sync(this);
			_alt = getInterpreter().adaptivePredict(_input,3,_ctx);
			while ( _alt!=2 && _alt!=org.antlr.v4.runtime.atn.ATN.INVALID_ALT_NUMBER ) {
				if ( _alt==1 ) {
					{
					{
					setState(72);
					elseif_clause();
					}
					} 
				}
				setState(77);
				_errHandler.sync(this);
				_alt = getInterpreter().adaptivePredict(_input,3,_ctx);
			}
			setState(79);
			_errHandler.sync(this);
			_la = _input.LA(1);
			if (_la==ELSE) {
				{
				setState(78);
				else_statement();
				}
			}

			setState(81);
			match(END);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Elseif_clauseContext extends ParserRuleContext {
		public TerminalNode ELSE() { return getToken(PortfolioScriptParser.ELSE, 0); }
		public TerminalNode IF() { return getToken(PortfolioScriptParser.IF, 0); }
		public ExprContext expr() {
			return getRuleContext(ExprContext.class,0);
		}
		public TerminalNode COLON() { return getToken(PortfolioScriptParser.COLON, 0); }
		public BlockContext block() {
			return getRuleContext(BlockContext.class,0);
		}
		public Elseif_clauseContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_elseif_clause; }
	}

	public final Elseif_clauseContext elseif_clause() throws RecognitionException {
		Elseif_clauseContext _localctx = new Elseif_clauseContext(_ctx, getState());
		enterRule(_localctx, 14, RULE_elseif_clause);
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(83);
			match(ELSE);
			setState(84);
			match(IF);
			setState(85);
			expr(0);
			setState(86);
			match(COLON);
			setState(87);
			block();
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Else_statementContext extends ParserRuleContext {
		public TerminalNode ELSE() { return getToken(PortfolioScriptParser.ELSE, 0); }
		public TerminalNode COLON() { return getToken(PortfolioScriptParser.COLON, 0); }
		public BlockContext block() {
			return getRuleContext(BlockContext.class,0);
		}
		public Else_statementContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_else_statement; }
	}

	public final Else_statementContext else_statement() throws RecognitionException {
		Else_statementContext _localctx = new Else_statementContext(_ctx, getState());
		enterRule(_localctx, 16, RULE_else_statement);
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(89);
			match(ELSE);
			setState(90);
			match(COLON);
			setState(91);
			block();
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class For_statementContext extends ParserRuleContext {
		public TerminalNode FOR() { return getToken(PortfolioScriptParser.FOR, 0); }
		public TerminalNode EACH() { return getToken(PortfolioScriptParser.EACH, 0); }
		public TerminalNode IDENTIFIER() { return getToken(PortfolioScriptParser.IDENTIFIER, 0); }
		public TerminalNode IN() { return getToken(PortfolioScriptParser.IN, 0); }
		public ExprContext expr() {
			return getRuleContext(ExprContext.class,0);
		}
		public TerminalNode COLON() { return getToken(PortfolioScriptParser.COLON, 0); }
		public BlockContext block() {
			return getRuleContext(BlockContext.class,0);
		}
		public TerminalNode END() { return getToken(PortfolioScriptParser.END, 0); }
		public For_statementContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_for_statement; }
	}

	public final For_statementContext for_statement() throws RecognitionException {
		For_statementContext _localctx = new For_statementContext(_ctx, getState());
		enterRule(_localctx, 18, RULE_for_statement);
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(93);
			match(FOR);
			setState(94);
			match(EACH);
			setState(95);
			match(IDENTIFIER);
			setState(96);
			match(IN);
			setState(97);
			expr(0);
			setState(98);
			match(COLON);
			setState(99);
			block();
			setState(100);
			match(END);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Break_statementContext extends ParserRuleContext {
		public TerminalNode BREAK() { return getToken(PortfolioScriptParser.BREAK, 0); }
		public TerminalNode NEWLINE() { return getToken(PortfolioScriptParser.NEWLINE, 0); }
		public Break_statementContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_break_statement; }
	}

	public final Break_statementContext break_statement() throws RecognitionException {
		Break_statementContext _localctx = new Break_statementContext(_ctx, getState());
		enterRule(_localctx, 20, RULE_break_statement);
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(102);
			match(BREAK);
			setState(103);
			match(NEWLINE);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Continue_statementContext extends ParserRuleContext {
		public TerminalNode CONTINUE() { return getToken(PortfolioScriptParser.CONTINUE, 0); }
		public TerminalNode NEWLINE() { return getToken(PortfolioScriptParser.NEWLINE, 0); }
		public Continue_statementContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_continue_statement; }
	}

	public final Continue_statementContext continue_statement() throws RecognitionException {
		Continue_statementContext _localctx = new Continue_statementContext(_ctx, getState());
		enterRule(_localctx, 22, RULE_continue_statement);
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(105);
			match(CONTINUE);
			setState(106);
			match(NEWLINE);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class BlockContext extends ParserRuleContext {
		public List<DeclarationsContext> declarations() {
			return getRuleContexts(DeclarationsContext.class);
		}
		public DeclarationsContext declarations(int i) {
			return getRuleContext(DeclarationsContext.class,i);
		}
		public BlockContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_block; }
	}

	public final BlockContext block() throws RecognitionException {
		BlockContext _localctx = new BlockContext(_ctx, getState());
		enterRule(_localctx, 24, RULE_block);
		int _la;
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(111);
			_errHandler.sync(this);
			_la = _input.LA(1);
			while ((((_la) & ~0x3f) == 0 && ((1L << _la) & 632276094550110L) != 0)) {
				{
				{
				setState(108);
				declarations();
				}
				}
				setState(113);
				_errHandler.sync(this);
				_la = _input.LA(1);
			}
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class ExprContext extends ParserRuleContext {
		public ExprContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_expr; }
	 
		public ExprContext() { }
		public void copyFrom(ExprContext ctx) {
			super.copyFrom(ctx);
		}
	}
	@SuppressWarnings("CheckReturnValue")
	public static class AndExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public AndExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class MultiplicativeExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public MultiplicativeExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class OfExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public OfExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class ExponentialExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public ExponentialExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class EqualityExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public TerminalNode EQQ() { return getToken(PortfolioScriptParser.EQQ, 0); }
		public EqualityExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class AdditiveExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public AdditiveExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class ComparisonExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public ComparisonExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class XorExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public XorExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class ChainedExprContext extends ExprContext {
		public Chain_exprContext chain_expr() {
			return getRuleContext(Chain_exprContext.class,0);
		}
		public ChainedExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class UnaryExprContext extends ExprContext {
		public Token op;
		public ExprContext expr() {
			return getRuleContext(ExprContext.class,0);
		}
		public UnaryExprContext(ExprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class OrExprContext extends ExprContext {
		public Token op;
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public OrExprContext(ExprContext ctx) { copyFrom(ctx); }
	}

	public final ExprContext expr() throws RecognitionException {
		return expr(0);
	}

	private ExprContext expr(int _p) throws RecognitionException {
		ParserRuleContext _parentctx = _ctx;
		int _parentState = getState();
		ExprContext _localctx = new ExprContext(_ctx, _parentState);
		ExprContext _prevctx = _localctx;
		int _startState = 26;
		enterRecursionRule(_localctx, 26, RULE_expr, _p);
		int _la;
		try {
			int _alt;
			enterOuterAlt(_localctx, 1);
			{
			setState(118);
			_errHandler.sync(this);
			switch (_input.LA(1)) {
			case L_PAREN:
			case TICKER:
			case IDENTIFIER:
			case PERCENTAGE_CONSTANT:
			case PERCENTAGE_LIT:
			case NUMBER_LIT:
			case STRING_LIT:
				{
				_localctx = new ChainedExprContext(_localctx);
				_ctx = _localctx;
				_prevctx = _localctx;

				setState(115);
				chain_expr();
				}
				break;
			case T__5:
				{
				_localctx = new UnaryExprContext(_localctx);
				_ctx = _localctx;
				_prevctx = _localctx;
				setState(116);
				((UnaryExprContext)_localctx).op = match(T__5);
				setState(117);
				expr(9);
				}
				break;
			default:
				throw new NoViableAltException(this);
			}
			_ctx.stop = _input.LT(-1);
			setState(149);
			_errHandler.sync(this);
			_alt = getInterpreter().adaptivePredict(_input,8,_ctx);
			while ( _alt!=2 && _alt!=org.antlr.v4.runtime.atn.ATN.INVALID_ALT_NUMBER ) {
				if ( _alt==1 ) {
					if ( _parseListeners!=null ) triggerExitRuleEvent();
					_prevctx = _localctx;
					{
					setState(147);
					_errHandler.sync(this);
					switch ( getInterpreter().adaptivePredict(_input,7,_ctx) ) {
					case 1:
						{
						_localctx = new ExponentialExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(120);
						if (!(precpred(_ctx, 10))) throw new FailedPredicateException(this, "precpred(_ctx, 10)");
						setState(121);
						((ExponentialExprContext)_localctx).op = match(T__4);
						setState(122);
						expr(10);
						}
						break;
					case 2:
						{
						_localctx = new MultiplicativeExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(123);
						if (!(precpred(_ctx, 8))) throw new FailedPredicateException(this, "precpred(_ctx, 8)");
						setState(124);
						((MultiplicativeExprContext)_localctx).op = _input.LT(1);
						_la = _input.LA(1);
						if ( !(_la==T__6 || _la==T__7) ) {
							((MultiplicativeExprContext)_localctx).op = (Token)_errHandler.recoverInline(this);
						}
						else {
							if ( _input.LA(1)==Token.EOF ) matchedEOF = true;
							_errHandler.reportMatch(this);
							consume();
						}
						setState(125);
						expr(9);
						}
						break;
					case 3:
						{
						_localctx = new OfExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(126);
						if (!(precpred(_ctx, 7))) throw new FailedPredicateException(this, "precpred(_ctx, 7)");
						setState(127);
						((OfExprContext)_localctx).op = match(T__8);
						setState(128);
						expr(8);
						}
						break;
					case 4:
						{
						_localctx = new AdditiveExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(129);
						if (!(precpred(_ctx, 6))) throw new FailedPredicateException(this, "precpred(_ctx, 6)");
						setState(130);
						((AdditiveExprContext)_localctx).op = _input.LT(1);
						_la = _input.LA(1);
						if ( !(_la==T__0 || _la==T__5) ) {
							((AdditiveExprContext)_localctx).op = (Token)_errHandler.recoverInline(this);
						}
						else {
							if ( _input.LA(1)==Token.EOF ) matchedEOF = true;
							_errHandler.reportMatch(this);
							consume();
						}
						setState(131);
						expr(7);
						}
						break;
					case 5:
						{
						_localctx = new ComparisonExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(132);
						if (!(precpred(_ctx, 5))) throw new FailedPredicateException(this, "precpred(_ctx, 5)");
						setState(133);
						((ComparisonExprContext)_localctx).op = _input.LT(1);
						_la = _input.LA(1);
						if ( !((((_la) & ~0x3f) == 0 && ((1L << _la) & 15360L) != 0)) ) {
							((ComparisonExprContext)_localctx).op = (Token)_errHandler.recoverInline(this);
						}
						else {
							if ( _input.LA(1)==Token.EOF ) matchedEOF = true;
							_errHandler.reportMatch(this);
							consume();
						}
						setState(134);
						expr(6);
						}
						break;
					case 6:
						{
						_localctx = new EqualityExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(135);
						if (!(precpred(_ctx, 4))) throw new FailedPredicateException(this, "precpred(_ctx, 4)");
						setState(136);
						((EqualityExprContext)_localctx).op = _input.LT(1);
						_la = _input.LA(1);
						if ( !(_la==T__13 || _la==EQQ) ) {
							((EqualityExprContext)_localctx).op = (Token)_errHandler.recoverInline(this);
						}
						else {
							if ( _input.LA(1)==Token.EOF ) matchedEOF = true;
							_errHandler.reportMatch(this);
							consume();
						}
						setState(137);
						expr(5);
						}
						break;
					case 7:
						{
						_localctx = new AndExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(138);
						if (!(precpred(_ctx, 3))) throw new FailedPredicateException(this, "precpred(_ctx, 3)");
						setState(139);
						((AndExprContext)_localctx).op = match(T__14);
						setState(140);
						expr(4);
						}
						break;
					case 8:
						{
						_localctx = new XorExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(141);
						if (!(precpred(_ctx, 2))) throw new FailedPredicateException(this, "precpred(_ctx, 2)");
						setState(142);
						((XorExprContext)_localctx).op = match(T__15);
						setState(143);
						expr(3);
						}
						break;
					case 9:
						{
						_localctx = new OrExprContext(new ExprContext(_parentctx, _parentState));
						pushNewRecursionContext(_localctx, _startState, RULE_expr);
						setState(144);
						if (!(precpred(_ctx, 1))) throw new FailedPredicateException(this, "precpred(_ctx, 1)");
						setState(145);
						((OrExprContext)_localctx).op = match(T__16);
						setState(146);
						expr(2);
						}
						break;
					}
					} 
				}
				setState(151);
				_errHandler.sync(this);
				_alt = getInterpreter().adaptivePredict(_input,8,_ctx);
			}
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			unrollRecursionContexts(_parentctx);
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class Chain_exprContext extends ParserRuleContext {
		public Chain_exprContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_chain_expr; }
	 
		public Chain_exprContext() { }
		public void copyFrom(Chain_exprContext ctx) {
			super.copyFrom(ctx);
		}
	}
	@SuppressWarnings("CheckReturnValue")
	public static class TrailerExprContext extends Chain_exprContext {
		public AtomContext atom() {
			return getRuleContext(AtomContext.class,0);
		}
		public List<TrailerContext> trailer() {
			return getRuleContexts(TrailerContext.class);
		}
		public TrailerContext trailer(int i) {
			return getRuleContext(TrailerContext.class,i);
		}
		public TrailerExprContext(Chain_exprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class PlainAtomContext extends Chain_exprContext {
		public AtomContext atom() {
			return getRuleContext(AtomContext.class,0);
		}
		public PlainAtomContext(Chain_exprContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class PercentageExprContext extends Chain_exprContext {
		public AtomContext atom() {
			return getRuleContext(AtomContext.class,0);
		}
		public TerminalNode PERCENT() { return getToken(PortfolioScriptParser.PERCENT, 0); }
		public PercentageExprContext(Chain_exprContext ctx) { copyFrom(ctx); }
	}

	public final Chain_exprContext chain_expr() throws RecognitionException {
		Chain_exprContext _localctx = new Chain_exprContext(_ctx, getState());
		enterRule(_localctx, 28, RULE_chain_expr);
		try {
			int _alt;
			setState(162);
			_errHandler.sync(this);
			switch ( getInterpreter().adaptivePredict(_input,10,_ctx) ) {
			case 1:
				_localctx = new PlainAtomContext(_localctx);
				enterOuterAlt(_localctx, 1);
				{
				setState(152);
				atom();
				}
				break;
			case 2:
				_localctx = new TrailerExprContext(_localctx);
				enterOuterAlt(_localctx, 2);
				{
				setState(153);
				atom();
				setState(155); 
				_errHandler.sync(this);
				_alt = 1;
				do {
					switch (_alt) {
					case 1:
						{
						{
						setState(154);
						trailer();
						}
						}
						break;
					default:
						throw new NoViableAltException(this);
					}
					setState(157); 
					_errHandler.sync(this);
					_alt = getInterpreter().adaptivePredict(_input,9,_ctx);
				} while ( _alt!=2 && _alt!=org.antlr.v4.runtime.atn.ATN.INVALID_ALT_NUMBER );
				}
				break;
			case 3:
				_localctx = new PercentageExprContext(_localctx);
				enterOuterAlt(_localctx, 3);
				{
				setState(159);
				atom();
				setState(160);
				match(PERCENT);
				}
				break;
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class TrailerContext extends ParserRuleContext {
		public TrailerContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_trailer; }
	 
		public TrailerContext() { }
		public void copyFrom(TrailerContext ctx) {
			super.copyFrom(ctx);
		}
	}
	@SuppressWarnings("CheckReturnValue")
	public static class DotTrailerContext extends TrailerContext {
		public TerminalNode DOT() { return getToken(PortfolioScriptParser.DOT, 0); }
		public TerminalNode IDENTIFIER() { return getToken(PortfolioScriptParser.IDENTIFIER, 0); }
		public DotTrailerContext(TrailerContext ctx) { copyFrom(ctx); }
	}
	@SuppressWarnings("CheckReturnValue")
	public static class CallTrailerContext extends TrailerContext {
		public TerminalNode L_PAREN() { return getToken(PortfolioScriptParser.L_PAREN, 0); }
		public TerminalNode R_PAREN() { return getToken(PortfolioScriptParser.R_PAREN, 0); }
		public ArgumentsContext arguments() {
			return getRuleContext(ArgumentsContext.class,0);
		}
		public CallTrailerContext(TrailerContext ctx) { copyFrom(ctx); }
	}

	public final TrailerContext trailer() throws RecognitionException {
		TrailerContext _localctx = new TrailerContext(_ctx, getState());
		enterRule(_localctx, 30, RULE_trailer);
		int _la;
		try {
			setState(171);
			_errHandler.sync(this);
			switch (_input.LA(1)) {
			case L_PAREN:
				_localctx = new CallTrailerContext(_localctx);
				enterOuterAlt(_localctx, 1);
				{
				setState(164);
				match(L_PAREN);
				setState(166);
				_errHandler.sync(this);
				_la = _input.LA(1);
				if ((((_la) & ~0x3f) == 0 && ((1L << _la) & 69269232812096L) != 0)) {
					{
					setState(165);
					arguments();
					}
				}

				setState(168);
				match(R_PAREN);
				}
				break;
			case DOT:
				_localctx = new DotTrailerContext(_localctx);
				enterOuterAlt(_localctx, 2);
				{
				setState(169);
				match(DOT);
				setState(170);
				match(IDENTIFIER);
				}
				break;
			default:
				throw new NoViableAltException(this);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class AtomContext extends ParserRuleContext {
		public TerminalNode L_PAREN() { return getToken(PortfolioScriptParser.L_PAREN, 0); }
		public ExprContext expr() {
			return getRuleContext(ExprContext.class,0);
		}
		public TerminalNode R_PAREN() { return getToken(PortfolioScriptParser.R_PAREN, 0); }
		public TerminalNode PERCENTAGE_LIT() { return getToken(PortfolioScriptParser.PERCENTAGE_LIT, 0); }
		public TerminalNode NUMBER_LIT() { return getToken(PortfolioScriptParser.NUMBER_LIT, 0); }
		public TerminalNode STRING_LIT() { return getToken(PortfolioScriptParser.STRING_LIT, 0); }
		public TerminalNode IDENTIFIER() { return getToken(PortfolioScriptParser.IDENTIFIER, 0); }
		public TerminalNode TICKER() { return getToken(PortfolioScriptParser.TICKER, 0); }
		public TerminalNode PERCENTAGE_CONSTANT() { return getToken(PortfolioScriptParser.PERCENTAGE_CONSTANT, 0); }
		public AtomContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_atom; }
	}

	public final AtomContext atom() throws RecognitionException {
		AtomContext _localctx = new AtomContext(_ctx, getState());
		enterRule(_localctx, 32, RULE_atom);
		try {
			setState(183);
			_errHandler.sync(this);
			switch (_input.LA(1)) {
			case L_PAREN:
				enterOuterAlt(_localctx, 1);
				{
				setState(173);
				match(L_PAREN);
				setState(174);
				expr(0);
				setState(175);
				match(R_PAREN);
				}
				break;
			case PERCENTAGE_LIT:
				enterOuterAlt(_localctx, 2);
				{
				setState(177);
				match(PERCENTAGE_LIT);
				}
				break;
			case NUMBER_LIT:
				enterOuterAlt(_localctx, 3);
				{
				setState(178);
				match(NUMBER_LIT);
				}
				break;
			case STRING_LIT:
				enterOuterAlt(_localctx, 4);
				{
				setState(179);
				match(STRING_LIT);
				}
				break;
			case IDENTIFIER:
				enterOuterAlt(_localctx, 5);
				{
				setState(180);
				match(IDENTIFIER);
				}
				break;
			case TICKER:
				enterOuterAlt(_localctx, 6);
				{
				setState(181);
				match(TICKER);
				}
				break;
			case PERCENTAGE_CONSTANT:
				enterOuterAlt(_localctx, 7);
				{
				setState(182);
				match(PERCENTAGE_CONSTANT);
				}
				break;
			default:
				throw new NoViableAltException(this);
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	@SuppressWarnings("CheckReturnValue")
	public static class ArgumentsContext extends ParserRuleContext {
		public List<ExprContext> expr() {
			return getRuleContexts(ExprContext.class);
		}
		public ExprContext expr(int i) {
			return getRuleContext(ExprContext.class,i);
		}
		public List<TerminalNode> COMMA() { return getTokens(PortfolioScriptParser.COMMA); }
		public TerminalNode COMMA(int i) {
			return getToken(PortfolioScriptParser.COMMA, i);
		}
		public ArgumentsContext(ParserRuleContext parent, int invokingState) {
			super(parent, invokingState);
		}
		@Override public int getRuleIndex() { return RULE_arguments; }
	}

	public final ArgumentsContext arguments() throws RecognitionException {
		ArgumentsContext _localctx = new ArgumentsContext(_ctx, getState());
		enterRule(_localctx, 34, RULE_arguments);
		int _la;
		try {
			enterOuterAlt(_localctx, 1);
			{
			setState(185);
			expr(0);
			setState(190);
			_errHandler.sync(this);
			_la = _input.LA(1);
			while (_la==COMMA) {
				{
				{
				setState(186);
				match(COMMA);
				setState(187);
				expr(0);
				}
				}
				setState(192);
				_errHandler.sync(this);
				_la = _input.LA(1);
			}
			}
		}
		catch (RecognitionException re) {
			_localctx.exception = re;
			_errHandler.reportError(this, re);
			_errHandler.recover(this, re);
		}
		finally {
			exitRule();
		}
		return _localctx;
	}

	public boolean sempred(RuleContext _localctx, int ruleIndex, int predIndex) {
		switch (ruleIndex) {
		case 13:
			return expr_sempred((ExprContext)_localctx, predIndex);
		}
		return true;
	}
	private boolean expr_sempred(ExprContext _localctx, int predIndex) {
		switch (predIndex) {
		case 0:
			return precpred(_ctx, 10);
		case 1:
			return precpred(_ctx, 8);
		case 2:
			return precpred(_ctx, 7);
		case 3:
			return precpred(_ctx, 6);
		case 4:
			return precpred(_ctx, 5);
		case 5:
			return precpred(_ctx, 4);
		case 6:
			return precpred(_ctx, 3);
		case 7:
			return precpred(_ctx, 2);
		case 8:
			return precpred(_ctx, 1);
		}
		return true;
	}

	public static final String _serializedATN =
		"\u0004\u00011\u00c2\u0002\u0000\u0007\u0000\u0002\u0001\u0007\u0001\u0002"+
		"\u0002\u0007\u0002\u0002\u0003\u0007\u0003\u0002\u0004\u0007\u0004\u0002"+
		"\u0005\u0007\u0005\u0002\u0006\u0007\u0006\u0002\u0007\u0007\u0007\u0002"+
		"\b\u0007\b\u0002\t\u0007\t\u0002\n\u0007\n\u0002\u000b\u0007\u000b\u0002"+
		"\f\u0007\f\u0002\r\u0007\r\u0002\u000e\u0007\u000e\u0002\u000f\u0007\u000f"+
		"\u0002\u0010\u0007\u0010\u0002\u0011\u0007\u0011\u0001\u0000\u0005\u0000"+
		"&\b\u0000\n\u0000\f\u0000)\t\u0000\u0001\u0000\u0001\u0000\u0001\u0001"+
		"\u0001\u0001\u0003\u0001/\b\u0001\u0001\u0002\u0001\u0002\u0001\u0002"+
		"\u0001\u0002\u0001\u0003\u0001\u0003\u0001\u0003\u0001\u0003\u0001\u0003"+
		"\u0001\u0003\u0001\u0003\u0003\u0003<\b\u0003\u0001\u0004\u0001\u0004"+
		"\u0001\u0004\u0001\u0005\u0001\u0005\u0001\u0005\u0001\u0005\u0001\u0006"+
		"\u0001\u0006\u0001\u0006\u0001\u0006\u0001\u0006\u0005\u0006J\b\u0006"+
		"\n\u0006\f\u0006M\t\u0006\u0001\u0006\u0003\u0006P\b\u0006\u0001\u0006"+
		"\u0001\u0006\u0001\u0007\u0001\u0007\u0001\u0007\u0001\u0007\u0001\u0007"+
		"\u0001\u0007\u0001\b\u0001\b\u0001\b\u0001\b\u0001\t\u0001\t\u0001\t\u0001"+
		"\t\u0001\t\u0001\t\u0001\t\u0001\t\u0001\t\u0001\n\u0001\n\u0001\n\u0001"+
		"\u000b\u0001\u000b\u0001\u000b\u0001\f\u0005\fn\b\f\n\f\f\fq\t\f\u0001"+
		"\r\u0001\r\u0001\r\u0001\r\u0003\rw\b\r\u0001\r\u0001\r\u0001\r\u0001"+
		"\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001"+
		"\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001"+
		"\r\u0001\r\u0001\r\u0001\r\u0001\r\u0001\r\u0005\r\u0094\b\r\n\r\f\r\u0097"+
		"\t\r\u0001\u000e\u0001\u000e\u0001\u000e\u0004\u000e\u009c\b\u000e\u000b"+
		"\u000e\f\u000e\u009d\u0001\u000e\u0001\u000e\u0001\u000e\u0003\u000e\u00a3"+
		"\b\u000e\u0001\u000f\u0001\u000f\u0003\u000f\u00a7\b\u000f\u0001\u000f"+
		"\u0001\u000f\u0001\u000f\u0003\u000f\u00ac\b\u000f\u0001\u0010\u0001\u0010"+
		"\u0001\u0010\u0001\u0010\u0001\u0010\u0001\u0010\u0001\u0010\u0001\u0010"+
		"\u0001\u0010\u0001\u0010\u0003\u0010\u00b8\b\u0010\u0001\u0011\u0001\u0011"+
		"\u0001\u0011\u0005\u0011\u00bd\b\u0011\n\u0011\f\u0011\u00c0\t\u0011\u0001"+
		"\u0011\u0000\u0001\u001a\u0012\u0000\u0002\u0004\u0006\b\n\f\u000e\u0010"+
		"\u0012\u0014\u0016\u0018\u001a\u001c\u001e \"\u0000\u0005\u0002\u0000"+
		"\u0001\u0004))\u0001\u0000\u0007\b\u0002\u0000\u0001\u0001\u0006\u0006"+
		"\u0001\u0000\n\r\u0002\u0000\u000e\u000e\u0019\u0019\u00d0\u0000\'\u0001"+
		"\u0000\u0000\u0000\u0002.\u0001\u0000\u0000\u0000\u00040\u0001\u0000\u0000"+
		"\u0000\u0006;\u0001\u0000\u0000\u0000\b=\u0001\u0000\u0000\u0000\n@\u0001"+
		"\u0000\u0000\u0000\fD\u0001\u0000\u0000\u0000\u000eS\u0001\u0000\u0000"+
		"\u0000\u0010Y\u0001\u0000\u0000\u0000\u0012]\u0001\u0000\u0000\u0000\u0014"+
		"f\u0001\u0000\u0000\u0000\u0016i\u0001\u0000\u0000\u0000\u0018o\u0001"+
		"\u0000\u0000\u0000\u001av\u0001\u0000\u0000\u0000\u001c\u00a2\u0001\u0000"+
		"\u0000\u0000\u001e\u00ab\u0001\u0000\u0000\u0000 \u00b7\u0001\u0000\u0000"+
		"\u0000\"\u00b9\u0001\u0000\u0000\u0000$&\u0003\u0002\u0001\u0000%$\u0001"+
		"\u0000\u0000\u0000&)\u0001\u0000\u0000\u0000\'%\u0001\u0000\u0000\u0000"+
		"\'(\u0001\u0000\u0000\u0000(*\u0001\u0000\u0000\u0000)\'\u0001\u0000\u0000"+
		"\u0000*+\u0005\u0000\u0000\u0001+\u0001\u0001\u0000\u0000\u0000,/\u0003"+
		"\u0004\u0002\u0000-/\u0003\u0006\u0003\u0000.,\u0001\u0000\u0000\u0000"+
		".-\u0001\u0000\u0000\u0000/\u0003\u0001\u0000\u0000\u000001\u0005)\u0000"+
		"\u000012\u0005\u0018\u0000\u000023\u0003\u001a\r\u00003\u0005\u0001\u0000"+
		"\u0000\u00004<\u0003\b\u0004\u00005<\u0003\n\u0005\u00006<\u0003\f\u0006"+
		"\u00007<\u0003\u0012\t\u00008<\u0003\u0014\n\u00009<\u0003\u0016\u000b"+
		"\u0000:<\u00051\u0000\u0000;4\u0001\u0000\u0000\u0000;5\u0001\u0000\u0000"+
		"\u0000;6\u0001\u0000\u0000\u0000;7\u0001\u0000\u0000\u0000;8\u0001\u0000"+
		"\u0000\u0000;9\u0001\u0000\u0000\u0000;:\u0001\u0000\u0000\u0000<\u0007"+
		"\u0001\u0000\u0000\u0000=>\u0003\u001a\r\u0000>?\u00051\u0000\u0000?\t"+
		"\u0001\u0000\u0000\u0000@A\u0007\u0000\u0000\u0000AB\u0003\"\u0011\u0000"+
		"BC\u00051\u0000\u0000C\u000b\u0001\u0000\u0000\u0000DE\u0005\u001e\u0000"+
		"\u0000EF\u0003\u001a\r\u0000FG\u0005\u001c\u0000\u0000GK\u0003\u0018\f"+
		"\u0000HJ\u0003\u000e\u0007\u0000IH\u0001\u0000\u0000\u0000JM\u0001\u0000"+
		"\u0000\u0000KI\u0001\u0000\u0000\u0000KL\u0001\u0000\u0000\u0000LO\u0001"+
		"\u0000\u0000\u0000MK\u0001\u0000\u0000\u0000NP\u0003\u0010\b\u0000ON\u0001"+
		"\u0000\u0000\u0000OP\u0001\u0000\u0000\u0000PQ\u0001\u0000\u0000\u0000"+
		"QR\u0005%\u0000\u0000R\r\u0001\u0000\u0000\u0000ST\u0005\u001f\u0000\u0000"+
		"TU\u0005\u001e\u0000\u0000UV\u0003\u001a\r\u0000VW\u0005\u001c\u0000\u0000"+
		"WX\u0003\u0018\f\u0000X\u000f\u0001\u0000\u0000\u0000YZ\u0005\u001f\u0000"+
		"\u0000Z[\u0005\u001c\u0000\u0000[\\\u0003\u0018\f\u0000\\\u0011\u0001"+
		"\u0000\u0000\u0000]^\u0005 \u0000\u0000^_\u0005!\u0000\u0000_`\u0005)"+
		"\u0000\u0000`a\u0005$\u0000\u0000ab\u0003\u001a\r\u0000bc\u0005\u001c"+
		"\u0000\u0000cd\u0003\u0018\f\u0000de\u0005%\u0000\u0000e\u0013\u0001\u0000"+
		"\u0000\u0000fg\u0005\"\u0000\u0000gh\u00051\u0000\u0000h\u0015\u0001\u0000"+
		"\u0000\u0000ij\u0005#\u0000\u0000jk\u00051\u0000\u0000k\u0017\u0001\u0000"+
		"\u0000\u0000ln\u0003\u0002\u0001\u0000ml\u0001\u0000\u0000\u0000nq\u0001"+
		"\u0000\u0000\u0000om\u0001\u0000\u0000\u0000op\u0001\u0000\u0000\u0000"+
		"p\u0019\u0001\u0000\u0000\u0000qo\u0001\u0000\u0000\u0000rs\u0006\r\uffff"+
		"\uffff\u0000sw\u0003\u001c\u000e\u0000tu\u0005\u0006\u0000\u0000uw\u0003"+
		"\u001a\r\tvr\u0001\u0000\u0000\u0000vt\u0001\u0000\u0000\u0000w\u0095"+
		"\u0001\u0000\u0000\u0000xy\n\n\u0000\u0000yz\u0005\u0005\u0000\u0000z"+
		"\u0094\u0003\u001a\r\n{|\n\b\u0000\u0000|}\u0007\u0001\u0000\u0000}\u0094"+
		"\u0003\u001a\r\t~\u007f\n\u0007\u0000\u0000\u007f\u0080\u0005\t\u0000"+
		"\u0000\u0080\u0094\u0003\u001a\r\b\u0081\u0082\n\u0006\u0000\u0000\u0082"+
		"\u0083\u0007\u0002\u0000\u0000\u0083\u0094\u0003\u001a\r\u0007\u0084\u0085"+
		"\n\u0005\u0000\u0000\u0085\u0086\u0007\u0003\u0000\u0000\u0086\u0094\u0003"+
		"\u001a\r\u0006\u0087\u0088\n\u0004\u0000\u0000\u0088\u0089\u0007\u0004"+
		"\u0000\u0000\u0089\u0094\u0003\u001a\r\u0005\u008a\u008b\n\u0003\u0000"+
		"\u0000\u008b\u008c\u0005\u000f\u0000\u0000\u008c\u0094\u0003\u001a\r\u0004"+
		"\u008d\u008e\n\u0002\u0000\u0000\u008e\u008f\u0005\u0010\u0000\u0000\u008f"+
		"\u0094\u0003\u001a\r\u0003\u0090\u0091\n\u0001\u0000\u0000\u0091\u0092"+
		"\u0005\u0011\u0000\u0000\u0092\u0094\u0003\u001a\r\u0002\u0093x\u0001"+
		"\u0000\u0000\u0000\u0093{\u0001\u0000\u0000\u0000\u0093~\u0001\u0000\u0000"+
		"\u0000\u0093\u0081\u0001\u0000\u0000\u0000\u0093\u0084\u0001\u0000\u0000"+
		"\u0000\u0093\u0087\u0001\u0000\u0000\u0000\u0093\u008a\u0001\u0000\u0000"+
		"\u0000\u0093\u008d\u0001\u0000\u0000\u0000\u0093\u0090\u0001\u0000\u0000"+
		"\u0000\u0094\u0097\u0001\u0000\u0000\u0000\u0095\u0093\u0001\u0000\u0000"+
		"\u0000\u0095\u0096\u0001\u0000\u0000\u0000\u0096\u001b\u0001\u0000\u0000"+
		"\u0000\u0097\u0095\u0001\u0000\u0000\u0000\u0098\u00a3\u0003 \u0010\u0000"+
		"\u0099\u009b\u0003 \u0010\u0000\u009a\u009c\u0003\u001e\u000f\u0000\u009b"+
		"\u009a\u0001\u0000\u0000\u0000\u009c\u009d\u0001\u0000\u0000\u0000\u009d"+
		"\u009b\u0001\u0000\u0000\u0000\u009d\u009e\u0001\u0000\u0000\u0000\u009e"+
		"\u00a3\u0001\u0000\u0000\u0000\u009f\u00a0\u0003 \u0010\u0000\u00a0\u00a1"+
		"\u0005&\u0000\u0000\u00a1\u00a3\u0001\u0000\u0000\u0000\u00a2\u0098\u0001"+
		"\u0000\u0000\u0000\u00a2\u0099\u0001\u0000\u0000\u0000\u00a2\u009f\u0001"+
		"\u0000\u0000\u0000\u00a3\u001d\u0001\u0000\u0000\u0000\u00a4\u00a6\u0005"+
		"\u0012\u0000\u0000\u00a5\u00a7\u0003\"\u0011\u0000\u00a6\u00a5\u0001\u0000"+
		"\u0000\u0000\u00a6\u00a7\u0001\u0000\u0000\u0000\u00a7\u00a8\u0001\u0000"+
		"\u0000\u0000\u00a8\u00ac\u0005\u0013\u0000\u0000\u00a9\u00aa\u0005\u001d"+
		"\u0000\u0000\u00aa\u00ac\u0005)\u0000\u0000\u00ab\u00a4\u0001\u0000\u0000"+
		"\u0000\u00ab\u00a9\u0001\u0000\u0000\u0000\u00ac\u001f\u0001\u0000\u0000"+
		"\u0000\u00ad\u00ae\u0005\u0012\u0000\u0000\u00ae\u00af\u0003\u001a\r\u0000"+
		"\u00af\u00b0\u0005\u0013\u0000\u0000\u00b0\u00b8\u0001\u0000\u0000\u0000"+
		"\u00b1\u00b8\u0005+\u0000\u0000\u00b2\u00b8\u0005,\u0000\u0000\u00b3\u00b8"+
		"\u0005-\u0000\u0000\u00b4\u00b8\u0005)\u0000\u0000\u00b5\u00b8\u0005("+
		"\u0000\u0000\u00b6\u00b8\u0005*\u0000\u0000\u00b7\u00ad\u0001\u0000\u0000"+
		"\u0000\u00b7\u00b1\u0001\u0000\u0000\u0000\u00b7\u00b2\u0001\u0000\u0000"+
		"\u0000\u00b7\u00b3\u0001\u0000\u0000\u0000\u00b7\u00b4\u0001\u0000\u0000"+
		"\u0000\u00b7\u00b5\u0001\u0000\u0000\u0000\u00b7\u00b6\u0001\u0000\u0000"+
		"\u0000\u00b8!\u0001\u0000\u0000\u0000\u00b9\u00be\u0003\u001a\r\u0000"+
		"\u00ba\u00bb\u0005\u001a\u0000\u0000\u00bb\u00bd\u0003\u001a\r\u0000\u00bc"+
		"\u00ba\u0001\u0000\u0000\u0000\u00bd\u00c0\u0001\u0000\u0000\u0000\u00be"+
		"\u00bc\u0001\u0000\u0000\u0000\u00be\u00bf\u0001\u0000\u0000\u0000\u00bf"+
		"#\u0001\u0000\u0000\u0000\u00c0\u00be\u0001\u0000\u0000\u0000\u000f\'"+
		".;KOov\u0093\u0095\u009d\u00a2\u00a6\u00ab\u00b7\u00be";
	public static final ATN _ATN =
		new ATNDeserializer().deserialize(_serializedATN.toCharArray());
	static {
		_decisionToDFA = new DFA[_ATN.getNumberOfDecisions()];
		for (int i = 0; i < _ATN.getNumberOfDecisions(); i++) {
			_decisionToDFA[i] = new DFA(_ATN.getDecisionState(i), i);
		}
	}
}