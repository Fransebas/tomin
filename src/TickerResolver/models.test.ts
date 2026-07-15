import { describe, it, expect } from "vitest";
import {
	latestSettledQuarter,
	fundamentalsKey,
	TICKERS_QUERY,
	PointTickerMetricKey,
} from "./models.js";
import { resolveKeyDefaults } from "./TickerResolver.js";

// All dates are ISO strings, parsed as UTC midnight — matching the UTC
// arithmetic inside latestSettledQuarter.
const utc = (d: string) => new Date(`${d}T00:00:00Z`);

describe("latestSettledQuarter", () => {
	it("picks the last quarter fully outside the 90-day window", () => {
		// cutoff 2026-04-14 sits in Q2, which hasn't ended → Q1
		expect(latestSettledQuarter(utc("2026-07-13"))).toBe("2026Q1");
	});

	it("flips to the next quarter exactly when its end leaves the window", () => {
		// Q2 ends 2026-06-30; 90 days later is 2026-09-28
		expect(latestSettledQuarter(utc("2026-09-27"))).toBe("2026Q1");
		expect(latestSettledQuarter(utc("2026-09-28"))).toBe("2026Q2");
	});

	it("wraps the year when the cutoff falls in Q1", () => {
		// cutoff 2026-01-01 is in Q1 2026, which hasn't ended → Q4 2025
		expect(latestSettledQuarter(utc("2026-04-01"))).toBe("2025Q4");
	});

	it("treats a Q4 end inside the window as unsettled", () => {
		// cutoff 2025-10-17 is in Q4 2025 (ends Dec 31) → Q3 2025
		expect(latestSettledQuarter(utc("2026-01-15"))).toBe("2025Q3");
	});

	it("maps every day of 2026 onto its quarter", () => {
		// Range table for the whole year: each flip is quarter end + 90 days.
		// Five ranges, not four — the window is a hair shorter than a quarter
		// (~91 days), so each flip lands a bit earlier and the last one falls
		// inside the year.
		const ranges: [from: string, to: string, period: string][] = [
			["2026-01-01", "2026-03-30", "2025Q3"],
			["2026-03-31", "2026-06-28", "2025Q4"], // Dec 31 + 90d
			["2026-06-29", "2026-09-27", "2026Q1"], // Mar 31 + 90d
			["2026-09-28", "2026-12-28", "2026Q2"], // Jun 30 + 90d
			["2026-12-29", "2026-12-31", "2026Q3"], // Sep 30 + 90d
		];
		const MS_PER_DAY = 86_400_000;

		for (const [from, to, period] of ranges) {
			for (
				let t = utc(from).getTime();
				t <= utc(to).getTime();
				t += MS_PER_DAY
			) {
				const day = new Date(t).toISOString().slice(0, 10);
				expect(`${day} → ${latestSettledQuarter(new Date(t))}`).toBe(
					`${day} → ${period}`,
				);
			}
		}
	});
});

describe("resolveKeyDefaults", () => {
	const today = utc("2026-07-13"); // latest settled quarter: 2026Q1

	it("fills the period of an abbreviated point key", () => {
		const key = fundamentalsKey("VOO", "revenue");
		expect(resolveKeyDefaults(key, today)).toBe("VOO.revenue.2026Q1");
	});

	it("leaves an already-canonical point key alone", () => {
		const key = fundamentalsKey("VOO", "revenue", "2023Q3");
		expect(resolveKeyDefaults(key, today)).toBe(key);
	});

	it("leaves explicit annual and TTM periods alone", () => {
		expect(resolveKeyDefaults(fundamentalsKey("VOO", "revenue", "2025"), today))
			.toBe("VOO.revenue.2025");
		expect(resolveKeyDefaults(fundamentalsKey("VOO", "revenue", "TTM"), today))
			.toBe("VOO.revenue.TTM");
	});

	it("fills the period of a wildcard metric too", () => {
		const key = "AAPL.all" as PointTickerMetricKey;
		expect(resolveKeyDefaults(key, today)).toBe("AAPL.all.2026Q1");
	});

	it("passes a tickers query through untouched", () => {
		expect(resolveKeyDefaults(TICKERS_QUERY, today)).toBe(TICKERS_QUERY);
		expect(resolveKeyDefaults("tickers.etf", today)).toBe("tickers.etf");
	});
});
