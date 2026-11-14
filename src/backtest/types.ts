import type { PriceBar } from "../TickerResolver/models";

// One point on an equity curve: a candle (each OHLC field normalized to 1.0 at
// the window start) on a given ISO date. The portfolio's value is carried as a
// PriceBar — the same model as a raw price series — so each field compounds its
// own series and a renderer can draw a candlestick, or just read `adjClose ??
// close` for a single line.
export interface CurvePoint {
	date: string;
	value: PriceBar;
}

// A named equity curve — the portfolio's own, or a benchmark it's compared to.
export interface NamedCurve {
	label: string;
	curve: CurvePoint[];
}

// The computed back-test: the portfolio's value over time, normalized to 1.0 at
// the start of the window. Plain data so any renderer can consume it. An optional
// `benchmark` carries a second curve (e.g. VOO) aligned to the same window, so a
// renderer can overlay the two for a side-by-side comparison.
export interface BacktestResult {
	curve: CurvePoint[];
	benchmark?: NamedCurve;
}

// Turns a result into concrete output — a strategy so one engine can feed many
// interfaces (terminal today, HTML later).
export interface BacktestRenderer {
	render(result: BacktestResult): string;
}
