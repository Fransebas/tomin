import { describe, it, expect } from "vitest";
import {
	latestSettledQuarter,
	fundamentalsKey,
	TICKERS_QUERY,
	PointTickerMetricKey,
	calendarBuckets,
	bucketSpan,
	classifyCoverage,
	isValidQuery,
	pricePointEntries,
	PriceBar,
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

	it("defaults a bare spot price to yesterday, not the settled quarter", () => {
		// today = 2026-07-13, so yesterday = 2026-07-12.
		expect(resolveKeyDefaults(fundamentalsKey("AAPL", "price"), today))
			.toBe("AAPL.price.2026-07-12");
	});

	it("leaves an explicit period/day on a price key alone", () => {
		expect(resolveKeyDefaults(fundamentalsKey("AAPL", "price", "2026-05-07"), today))
			.toBe("AAPL.price.2026-05-07");
		expect(resolveKeyDefaults(fundamentalsKey("AAPL", "price", "2026Q1"), today))
			.toBe("AAPL.price.2026Q1");
	});
});

describe("isValidQuery", () => {
	it("accepts price as a point market metric", () => {
		expect(isValidQuery("AAPL.price")).toBe(true);
		expect(isValidQuery("AAPL.market.price")).toBe(true);
	});

	it("still accepts statement metrics and rejects unknown ones", () => {
		expect(isValidQuery("AAPL.revenue")).toBe(true);
		expect(isValidQuery("AAPL.not_a_metric")).toBe(false);
	});
});

describe("pricePointEntries", () => {
	const bar = (date: string, close: number): PriceBar => ({ date, close });

	it("forward-fills every calendar day from the first bar through `through`", () => {
		// A gap (no 11-24 bar) and a trailing holiday (11-26) both fill to the prior
		// close — the Thanksgiving case: AAPL.price.2026-11-26 resolves to 11-25.
		const bars = [bar("2026-11-23", 10), bar("2026-11-25", 12)];
		expect(pricePointEntries("AAPL", "price", bars, "2026-11-27")).toEqual([
			{ key: "AAPL.price.2026-11-23", value: 10 },
			{ key: "AAPL.price.2026-11-24", value: 10 },
			{ key: "AAPL.price.2026-11-25", value: 12 },
			{ key: "AAPL.price.2026-11-26", value: 12 },
			{ key: "AAPL.price.2026-11-27", value: 12 },
		]);
	});

	it("fills at least through the last bar when `through` is earlier", () => {
		const bars = [bar("2026-11-23", 10), bar("2026-11-25", 12)];
		const days = pricePointEntries("AAPL", "price", bars, "2026-11-01").map((e) => e.key);
		expect(days).toEqual([
			"AAPL.price.2026-11-23",
			"AAPL.price.2026-11-24",
			"AAPL.price.2026-11-25",
		]);
	});

	it("returns nothing for an empty series", () => {
		expect(pricePointEntries("AAPL", "price", [])).toEqual([]);
	});
});

describe("calendarBuckets", () => {
	it("rolls a whole year up to a year bucket", () => {
		expect(calendarBuckets("2025-01-01", "2025-12-31")).toEqual(["2025"]);
	});

	it("rolls a whole month up to a month bucket", () => {
		expect(calendarBuckets("2026-05-01", "2026-05-31")).toEqual(["2026-05"]);
	});

	it("leaves a partial period as day buckets", () => {
		expect(calendarBuckets("2026-05-07", "2026-05-10")).toEqual([
			"2026-05-07",
			"2026-05-08",
			"2026-05-09",
			"2026-05-10",
		]);
	});

	it("tiles a multi-year span into minimal mixed buckets", () => {
		const buckets = calendarBuckets("2024-03-15", "2026-11-18");
		// Whole interior year rolls up; the partial edges and partial-year months
		// fall to month/day buckets. Never the coarser bucket the span doesn't fill.
		expect(buckets).toContain("2025"); // whole interior year
		expect(buckets).toContain("2024-04"); // first whole month after the edge
		expect(buckets).toContain("2024-12");
		expect(buckets).toContain("2026-10"); // last whole month before the edge
		expect(buckets).toContain("2024-03-15"); // leading partial day
		expect(buckets).toContain("2026-11-18"); // trailing partial day
		expect(buckets).not.toContain("2026"); // the year is NOT fully covered
		expect(buckets).not.toContain("2026-11"); // nor is November
		expect(buckets).not.toContain("2024-03"); // nor the leading March
	});

	it("does not merge across a year boundary it does not fully fill", () => {
		expect(calendarBuckets("2024-12-31", "2025-01-01")).toEqual([
			"2024-12-31",
			"2025-01-01",
		]);
	});
});

describe("bucketSpan", () => {
	it("expands a year to Jan 1..Dec 31", () => {
		expect(bucketSpan("2026")).toEqual({ start: "2026-01-01", end: "2026-12-31" });
	});

	it("expands a month to the 1st..its last day, leap-aware", () => {
		expect(bucketSpan("2026-05")).toEqual({ start: "2026-05-01", end: "2026-05-31" });
		expect(bucketSpan("2026-02")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
		expect(bucketSpan("2024-02")).toEqual({ start: "2024-02-01", end: "2024-02-29" });
	});

	it("expands a day to itself", () => {
		expect(bucketSpan("2026-05-07")).toEqual({ start: "2026-05-07", end: "2026-05-07" });
	});
});

describe("classifyCoverage", () => {
	it("is a clean HIT for a window inside a completed month", () => {
		expect(classifyCoverage("2026-05-07", "2026-05-12", ["2026-05"])).toEqual({
			partial: [],
			missing: [],
		});
	});

	it("is a clean HIT for a span against its own tiling", () => {
		const buckets = calendarBuckets("2024-03-15", "2026-11-18");
		expect(classifyCoverage("2024-03-15", "2026-11-18", buckets)).toEqual({
			partial: [],
			missing: [],
		});
	});

	it("treats the whole window as missing when nothing is covered", () => {
		expect(classifyCoverage("2026-05-07", "2026-05-12", [])).toEqual({
			partial: [],
			missing: [{ start: "2026-05-07", end: "2026-05-12" }],
		});
	});

	// 2026-05-05..08 is Tue..Fri of one ISO week; 2026-05-11..12 is Mon..Tue of the
	// next. Data runs through Wed 2026-05-06.
	const throughWed = calendarBuckets("2026-05-04", "2026-05-06"); // Mon..Wed

	it("is a HIT when the query only asks through the last fetched day (the Tuesday fix)", () => {
		// Asking exactly up to the data's end: nothing is missing, not even a
		// partial — the rest of the week simply isn't being asked for.
		expect(classifyCoverage("2026-05-04", "2026-05-06", throughWed)).toEqual({
			partial: [],
			missing: [],
		});
	});

	it("is PARTIAL when the query reaches later days of the data's own week", () => {
		// Thu/Fri fall in the SAME week as the data (which has Mon..Wed) → partial,
		// not missing: those days just don't exist yet.
		expect(classifyCoverage("2026-05-04", "2026-05-08", throughWed)).toEqual({
			partial: [{ start: "2026-05-07", end: "2026-05-08" }],
			missing: [],
		});
	});

	it("is a MISS once the query crosses into a wholly empty week", () => {
		// Thu/Fri (data's week) → partial; Mon/Tue of next week (no data) → missing.
		expect(classifyCoverage("2026-05-04", "2026-05-12", throughWed)).toEqual({
			partial: [{ start: "2026-05-07", end: "2026-05-10" }],
			missing: [{ start: "2026-05-11", end: "2026-05-12" }],
		});
	});

	it("forgives the leading edge before the earliest data (young ticker)", () => {
		// Data starts 2020; a query reaching back to 2016 is not a miss — history
		// doesn't grow backwards (see the provider caveat in classifyCoverage).
		const buckets = calendarBuckets("2020-03-16", "2020-03-31");
		expect(classifyCoverage("2016-01-01", "2020-03-31", buckets)).toEqual({
			partial: [],
			missing: [],
		});
	});

	it("reports an interior empty week as missing even between covered data", () => {
		// Two disjoint fetches (January and March) leave February un-fetched.
		const buckets = [...calendarBuckets("2022-01-01", "2022-01-31"),
			...calendarBuckets("2022-03-01", "2022-03-31")];
		const { missing } = classifyCoverage("2022-02-09", "2022-02-15", buckets);
		expect(missing).toEqual([{ start: "2022-02-09", end: "2022-02-15" }]);
	});
});
