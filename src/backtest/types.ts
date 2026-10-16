// The computed back-test: the portfolio's value over time, normalized to 1.0 at
// the start of the window. Plain data so any renderer can consume it.
export interface BacktestResult {
	curve: { date: string; value: number }[];
}

// Turns a result into concrete output — a strategy so one engine can feed many
// interfaces (terminal today, HTML later).
export interface BacktestRenderer {
	render(result: BacktestResult): string;
}
