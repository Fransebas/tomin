import type { PriceBar } from "../TickerResolver/models";
import type { BacktestRenderer, BacktestResult, CurvePoint } from "./types";

// Renders a back-test's equity curve for the terminal: a block of summary stats
// (return, CAGR, max drawdown) over a braille line chart of the curve. Pure
// string output — it reads a BacktestResult and returns text, touching neither
// the resolver nor the console, so the CLI (or a test) decides where it goes.
//
// When the result carries a `benchmark` (e.g. VOO), both curves are drawn on the
// same canvas in distinct ANSI colors, with a legend and a side-by-side stats
// table, so the portfolio can be read against the market at a glance.
//
// The chart is drawn on a braille canvas: each character cell packs a 2×4 grid
// of dots (Unicode U+2800…U+28FF), so a modest W×H character box gives 2W×4H
// addressable points — enough to render a smooth, connected line in a few rows.

export interface TerminalRenderOptions {
	// Chart size in characters. Defaults suit an 80-column terminal.
	width?: number;
	height?: number;
	// Emit ANSI color so overlaid series are distinguishable. Defaults on; turn
	// off for plain output (tests, pipes, non-tty).
	color?: boolean;
}

// Braille dot bit per local (x in 0..1, y in 0..3) within a cell. Base is 0x2800.
const DOT_BITS = [
	[0x01, 0x08],
	[0x02, 0x10],
	[0x04, 0x20],
	[0x40, 0x80],
];

// ANSI foreground codes, one per series: the portfolio first, the benchmark
// second. Reset clears back to the terminal default.
const SERIES_COLORS = ["\x1b[36m", "\x1b[33m"]; // cyan, yellow
const RESET = "\x1b[0m";

// A series ready to draw: its label, its curve, and the color slot it occupies.
interface Series {
	label: string;
	curve: CurvePoint[];
	colorIndex: number;
}

interface CurveStats {
	first: CurvePoint;
	last: CurvePoint;
	totalReturn: number;
	cagr: number | null;
	maxDrawdown: number;
	bars: number;
}

export class TerminalBacktestRenderer implements BacktestRenderer {
	private readonly width: number;
	private readonly height: number;
	private readonly color: boolean;

	constructor(opts: TerminalRenderOptions = {}) {
		this.width = Math.max(10, opts.width ?? 64);
		this.height = Math.max(3, opts.height ?? 12);
		this.color = opts.color ?? true;
	}

	render(result: BacktestResult): string {
		const { curve } = result;
		if (curve.length === 0) return "(empty back-test: no price history)";
		if (curve.length === 1) {
			// One bar can't form a curve; report the single point plainly.
			const only = curve[0];
			return `${only.date}  value ${barValue(only.value).toFixed(4)} (need ≥2 bars to chart)`;
		}

		const series: Series[] = [{ label: "Portfolio", curve, colorIndex: 0 }];
		if (result.benchmark && result.benchmark.curve.length >= 2) {
			series.push({
				label: result.benchmark.label,
				curve: result.benchmark.curve,
				colorIndex: 1,
			});
		}

		const parts = [this.renderStats(series), ""];
		if (series.length > 1) parts.push(this.renderLegend(series), "");
		parts.push(this.renderChart(series));
		return parts.join("\n");
	}

	// Tint a string with a series' color, or leave it bare when color is off.
	private tint(text: string, colorIndex: number): string {
		if (!this.color) return text;
		return `${SERIES_COLORS[colorIndex % SERIES_COLORS.length]}${text}${RESET}`;
	}

	// The headline numbers for one curve, derived straight from it: window, total
	// return, annualized return, and the worst peak-to-trough fall.
	private statsFor(curve: CurvePoint[]): CurveStats {
		const first = curve[0];
		const last = curve[curve.length - 1];
		const years = this.yearsBetween(first.date, last.date);
		return {
			first,
			last,
			bars: curve.length,
			totalReturn: barValue(last.value) / barValue(first.value) - 1,
			cagr: years > 0 ? (barValue(last.value) / barValue(first.value)) ** (1 / years) - 1 : null,
			maxDrawdown: this.maxDrawdown(curve),
		};
	}

	// A label column followed by one value column per series. With a single series
	// this is the original one-column summary; with a benchmark it reads as a
	// side-by-side table so the two can be compared row by row.
	private renderStats(series: Series[]): string {
		const stats = series.map((s) => this.statsFor(s.curve));
		const window = series.length > 1 ? "  (shared window)" : "";

		const rows: [string, (s: CurveStats) => string][] = [
			["Period", (s) => `${s.first.date} → ${s.last.date}  (${s.bars} bars)`],
			["Start / End", (s) => `${barValue(s.first.value).toFixed(4)} → ${barValue(s.last.value).toFixed(4)}`],
			["Total return", (s) => signedPct(s.totalReturn)],
			["Annualized (CAGR)", (s) => (s.cagr === null ? "n/a (<1 day)" : signedPct(s.cagr))],
			["Max drawdown", (s) => signedPct(-s.maxDrawdown)],
		];

		const labelWidth = Math.max(...rows.map(([l]) => l.length));
		const lines: string[] = [];

		// A header naming each series' column — only when there's more than one.
		if (series.length > 1) {
			const cells = series
				.map((s) => this.tint(s.label.padEnd(COLUMN_WIDTH), s.colorIndex))
				.join("");
			lines.push(`${" ".repeat(labelWidth)}  ${cells}${window}`);
		}

		for (const [label, pick] of rows) {
			const cells = series
				.map((s, i) => {
					const text = pick(stats[i]);
					if (series.length === 1) return text;
					return this.tint(text.padEnd(COLUMN_WIDTH), series[i].colorIndex);
				})
				.join("");
			lines.push(`${label.padEnd(labelWidth)}  ${cells}`);
		}

		return lines.join("\n");
	}

	// A one-line key tying each color to its series.
	private renderLegend(series: Series[]): string {
		return series.map((s) => this.tint(`■ ${s.label}`, s.colorIndex)).join("   ");
	}

	// Worst drop from a running peak, as a positive fraction (0.2 = −20%).
	private maxDrawdown(curve: CurvePoint[]): number {
		let peak = -Infinity;
		let worst = 0;
		for (const point of curve) {
			const value = barValue(point.value);
			if (value > peak) peak = value;
			const dd = 1 - value / peak;
			if (dd > worst) worst = dd;
		}
		return worst;
	}

	private yearsBetween(startISO: string, endISO: string): number {
		const ms = Date.parse(endISO) - Date.parse(startISO);
		return ms > 0 ? ms / (365.25 * 24 * 60 * 60 * 1000) : 0;
	}

	// Draw every series on one braille canvas, flanked by a min/max y-axis gutter
	// and a first/last date axis underneath. A shared y-scale (across all series)
	// and a shared time axis keep the curves directly comparable; each series gets
	// its own color, so where lines overlap in a cell the dots merge and the cell
	// takes the earlier (portfolio-first) series' color.
	private renderChart(series: Series[]): string {
		const dotW = this.width * 2;
		const dotH = this.height * 4;

		// Shared y-range over every point of every series.
		const allValues = series.flatMap((s) => s.curve.map((p) => barValue(p.value)));
		let min = Math.min(...allValues);
		let max = Math.max(...allValues);
		if (min === max) {
			// Flat line: pad the range so it lands mid-canvas instead of dividing by 0.
			min -= 0.5;
			max += 0.5;
		}

		// Shared time axis: map columns to real dates so series with different
		// trading days still line up in time rather than by sample index.
		const allTimes = series.flatMap((s) => s.curve.map((p) => Date.parse(p.date)));
		const tMin = Math.min(...allTimes);
		const tMax = Math.max(...allTimes);

		// One cell grid per series so each keeps its own color; combined at output.
		const grids = series.map(() =>
			Array.from({ length: this.height }, () => new Array(this.width).fill(0)),
		);

		series.forEach((s, si) => {
			const times = s.curve.map((p) => Date.parse(p.date));
			const values = s.curve.map((p) => barValue(p.value));
			const colRow: number[] = [];
			for (let col = 0; col < dotW; col++) {
				const t = tMin + (col / (dotW - 1)) * (tMax - tMin);
				const v = valueAtTime(values, times, t);
				const norm = (v - min) / (max - min);
				colRow[col] = Math.min(dotH - 1, Math.max(0, Math.round((1 - norm) * (dotH - 1))));
			}
			const grid = grids[si];
			const plot = (col: number, row: number) => {
				grid[row >> 2][col >> 1] |= DOT_BITS[row & 3][col & 1];
			};
			for (let col = 0; col < dotW; col++) {
				const row = colRow[col];
				plot(col, row);
				if (col > 0) {
					// Fill the vertical span between this column and the previous so the
					// line reads as connected rather than a scatter of dots.
					const prev = colRow[col - 1];
					const [lo, hi] = prev < row ? [prev, row] : [row, prev];
					for (let r = lo; r <= hi; r++) plot(col, r);
				}
			}
		});

		// Y-axis gutter: the max value at the top row, the min at the bottom.
		const axisLabels = new Array(this.height).fill("");
		axisLabels[0] = max.toFixed(3);
		axisLabels[this.height - 1] = min.toFixed(3);
		const gutter = Math.max(...axisLabels.map((s) => s.length));

		const lines: string[] = [];
		for (let r = 0; r < this.height; r++) {
			const label = axisLabels[r].padStart(gutter);
			const bar = r === 0 || r === this.height - 1 ? "┤" : "│";
			lines.push(`${label} ${bar}${this.renderRow(grids, r)}`);
		}

		// X-axis: a rule plus the first and last dates at either end.
		const pad = " ".repeat(gutter + 1);
		lines.push(`${pad}└${"─".repeat(this.width)}`);
		const firstDate = isoDate(tMin);
		const lastDate = isoDate(tMax);
		const gap = Math.max(1, this.width - firstDate.length - lastDate.length);
		lines.push(`${pad} ${firstDate}${" ".repeat(gap)}${lastDate}`);

		return lines.join("\n");
	}

	// Build one character row by combining every series' dots cell by cell. The
	// dots OR together (so overlaps show both lines) while the cell's color is
	// the first series with any dot there; color runs are coalesced so the escape
	// only changes when the owning series does.
	private renderRow(grids: number[][][], r: number): string {
		let out = "";
		let activeColor = -1;
		for (let c = 0; c < this.width; c++) {
			let bits = 0;
			let owner = -1;
			for (let si = 0; si < grids.length; si++) {
				const cell = grids[si][r][c];
				if (cell !== 0) {
					bits |= cell;
					if (owner === -1) owner = si;
				}
			}
			if (this.color && grids.length > 1 && owner !== activeColor) {
				out += owner === -1 ? RESET : SERIES_COLORS[owner % SERIES_COLORS.length];
				activeColor = owner;
			}
			out += String.fromCharCode(0x2800 + bits);
		}
		if (this.color && activeColor !== -1) out += RESET;
		return out;
	}
}

// The single scalar the line chart draws for a candle: the adjusted close when
// present, else the raw close — the same preference the calculator's blend uses.
function barValue(bar: PriceBar): number {
	return bar.adjClose ?? bar.close;
}

// Linearly interpolate a series' value at time `t` (ms). `values` and `times`
// are the precomputed per-point value and Date.parse, index-aligned. Clamps to
// the endpoints outside the curve's own range so a series shorter than the
// shared axis just flat-lines.
function valueAtTime(values: number[], times: number[], t: number): number {
	if (t <= times[0]) return values[0];
	const n = times.length;
	if (t >= times[n - 1]) return values[n - 1];
	let i = 0;
	while (i < n - 1 && times[i + 1] < t) i++;
	const t0 = times[i];
	const t1 = times[i + 1];
	const frac = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
	return values[i] + (values[i + 1] - values[i]) * frac;
}

// The YYYY-MM-DD part of a timestamp, for axis labels.
function isoDate(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

// A fraction as a signed percentage: +12.34% / −5.00%.
function signedPct(fraction: number): string {
	const pct = fraction * 100;
	const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
	return `${sign}${Math.abs(pct).toFixed(2)}%`;
}

// Width of each series' value column in the stats table / header.
const COLUMN_WIDTH = 18;
