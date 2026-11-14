import { describe, it, expect } from "vitest";
import { TerminalBacktestRenderer } from "./TerminalBacktestRenderer";
import type { BacktestResult, CurvePoint } from "./types";

function curve(values: number[], startISO = "2021-01-04"): CurvePoint[] {
	const start = Date.parse(startISO);
	const day = 24 * 60 * 60 * 1000;
	return values.map((value, i) => {
		const date = new Date(start + i * day).toISOString().slice(0, 10);
		// The renderer reads a candle's `adjClose ?? close`; a close-only bar suffices.
		return { date, value: { date, close: value } };
	});
}

// color: false keeps the output plain so assertions don't fight ANSI escapes.
const renderer = new TerminalBacktestRenderer({ width: 20, height: 6, color: false });

describe("TerminalBacktestRenderer", () => {
	it("reports the single point when there's only one bar", () => {
		const out = renderer.render({ curve: curve([1]) });
		expect(out).toContain("need ≥2 bars to chart");
	});

	it("renders one-column stats with no legend for a lone portfolio", () => {
		const out = renderer.render({ curve: curve([1, 1.1, 1.21]) });
		expect(out).toContain("Total return");
		expect(out).toContain("+21.00%");
		// No benchmark → no legend, no shared-window header.
		expect(out).not.toContain("■");
		expect(out).not.toContain("shared window");
	});

	it("lays out a side-by-side table and legend when a benchmark is present", () => {
		const result: BacktestResult = {
			curve: curve([1, 1.2]),
			benchmark: { label: "VOO", curve: curve([1, 1.5]) },
		};
		const out = renderer.render(result);
		// Header names both columns; legend ties each to its series.
		expect(out).toContain("Portfolio");
		expect(out).toContain("VOO");
		expect(out).toContain("shared window");
		expect(out).toContain("■ Portfolio");
		expect(out).toContain("■ VOO");
		// Both returns appear: portfolio +20%, benchmark +50%.
		expect(out).toContain("+20.00%");
		expect(out).toContain("+50.00%");
	});

	it("emits ANSI color for overlaid series when color is on", () => {
		const colored = new TerminalBacktestRenderer({ width: 20, height: 6, color: true });
		const out = colored.render({
			curve: curve([1, 1.2]),
			benchmark: { label: "VOO", curve: curve([1, 1.5]) },
		});
		expect(out).toContain("\x1b[36m"); // cyan (portfolio)
		expect(out).toContain("\x1b[33m"); // yellow (benchmark)
	});

	it("ignores a degenerate benchmark with fewer than two points", () => {
		const out = renderer.render({
			curve: curve([1, 1.2]),
			benchmark: { label: "VOO", curve: curve([1]) },
		});
		expect(out).not.toContain("shared window");
		expect(out).not.toContain("■");
	});
});
