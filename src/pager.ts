import readline from "node:readline";

// An interactive, `less`-style pager for a padded table (header + row lines,
// already column-aligned by the caller). It keeps a fixed-height window into the
// rows and redraws it in place as the user scrolls, so a portfolio with hundreds
// of holdings shows ten at a time instead of flooding the terminal.
//
// The keys: ↑/↓ or k/j move one row, PageUp/PageDown a page, g/G (or Home/End)
// jump to the ends, and q/Esc/Ctrl-C leave. On a non-TTY stream there is nothing
// to scroll, so it degrades to printing every row once and returning.
// The shape a value hands the pager: a caption plus a padded header line and one
// padded line per row. The value pre-sizes the columns (across every row) so a
// scrolling window doesn't jitter.
export type PagedTable = {
	// A one-line caption drawn above the header (e.g. "PORTFOLIO (63 positions)").
	title?: string;
	header: string;
	rows: string[];
};

// A value that knows how to render itself as a paged table. The REPL routes any
// result implementing this through the interactive pager instead of its default
// printer; anything else prints as before.
export interface Pageable {
	pagePrint(): PagedTable;
}

export function isPageable(value: unknown): value is Pageable {
	return (
		typeof value === "object" &&
		value !== null &&
		typeof (value as { pagePrint?: unknown }).pagePrint === "function"
	);
}

export type ScrollTableOptions = PagedTable & {
	// Visible data rows per frame.
	windowSize?: number;
	input?: NodeJS.ReadStream;
	output?: NodeJS.WriteStream;
};

export function scrollTable(opts: ScrollTableOptions): Promise<void> {
	const input = opts.input ?? process.stdin;
	const output = opts.output ?? process.stdout;
	const windowSize = opts.windowSize ?? 10;

	// Nothing to scroll — either there's no interactive terminal to take over
	// (piped/redirected), or the whole table already fits in one window. Dump it
	// once (no footer, no raw-mode capture) and return.
	if (!input.isTTY || !output.isTTY || opts.rows.length <= windowSize) {
		const lines: string[] = [];
		if (opts.title) lines.push(opts.title);
		lines.push(opts.header, ...opts.rows);
		output.write(lines.join("\n") + "\n");
		return Promise.resolve();
	}

	return new Promise<void>((resolve) => {
		let top = 0;
		const maxTop = Math.max(0, opts.rows.length - windowSize);
		const contentWidth = Math.max(
			opts.header.length,
			...opts.rows.map((r) => r.length),
		);

		// Build one frame: title, header, the current window (padded to a constant
		// height so the footer never shifts), a rule, then a status/help line.
		const frame = (): string[] => {
			const lines: string[] = [];
			if (opts.title) lines.push(opts.title);
			lines.push(opts.header);
			const view = opts.rows.slice(top, top + windowSize);
			lines.push(...view);
			for (let i = view.length; i < windowSize; i++) lines.push("");
			lines.push("─".repeat(contentWidth));
			const start = opts.rows.length === 0 ? 0 : top + 1;
			const end = Math.min(top + windowSize, opts.rows.length);
			lines.push(
				`rows ${start}–${end} of ${opts.rows.length}   ↑/↓ scroll · PgUp/PgDn page · g/G ends · q quit`,
			);
			return lines;
		};

		// `drawn` is how many terminal lines the last frame occupied; each redraw
		// walks the cursor back up over them and clears downward before rewriting,
		// so the frame updates in place instead of scrolling the scrollback.
		let drawn = 0;
		const render = () => {
			const lines = frame();
			if (drawn > 0) output.write(`\x1b[${drawn}A`);
			output.write("\x1b[0J");
			output.write(lines.join("\n") + "\n");
			drawn = lines.length;
		};

		const wasRaw = input.isRaw ?? false;
		// The REPL's readline owns stdin while we run; detach its keypress
		// listeners (and reattach them on exit) so it doesn't also react to the
		// keys we're consuming, then reinstate whatever raw-mode it had.
		const prevKeypress = input.listeners("keypress");
		input.removeAllListeners("keypress");
		readline.emitKeypressEvents(input);
		input.setRawMode(true);
		input.resume();

		// Restore the terminal to the state we found it in. Idempotent: the first
		// call does the work, later calls (e.g. the exit safety net firing after a
		// clean quit) are no-ops. Touches only terminal state, never `resolve`, so
		// it is safe to run from a signal/exit handler where the promise is moot.
		let restored = false;
		const restore = () => {
			if (restored) return;
			restored = true;
			input.removeListener("keypress", onKey);
			try {
				input.setRawMode(wasRaw);
			} catch {
				// stdin may already be torn down during exit; nothing more to do.
			}
			for (const listener of prevKeypress) {
				input.on("keypress", listener as (...args: unknown[]) => void);
			}
			for (const [event, handler] of safetyNet) {
				process.removeListener(event, handler);
			}
		};

		// Safety net: if the process is torn down while the pager owns the terminal
		// (SIGINT/SIGTERM/SIGHUP, or a plain exit), restore raw mode so the user's
		// shell isn't left dead. Removed again in `restore` once we exit cleanly.
		const safetyNet: [NodeJS.Signals | "exit", () => void][] = [
			["exit", restore],
			["SIGINT", () => { restore(); process.exit(130); }],
			["SIGTERM", () => { restore(); process.exit(143); }],
			["SIGHUP", () => { restore(); process.exit(129); }],
		];
		for (const [event, handler] of safetyNet) {
			process.on(event, handler);
		}

		const cleanup = () => {
			restore();
			resolve();
		};

		const onKey = (
			_str: string | undefined,
			key: { name?: string; shift?: boolean; ctrl?: boolean } | undefined,
		) => {
			if (!key) return;
			switch (key.name) {
				case "up":
				case "k":
					top = Math.max(0, top - 1);
					break;
				case "down":
				case "j":
					top = Math.min(maxTop, top + 1);
					break;
				case "pageup":
					top = Math.max(0, top - windowSize);
					break;
				case "pagedown":
				case "space":
					top = Math.min(maxTop, top + windowSize);
					break;
				case "g":
					// Shift+g (G) jumps to the bottom, plain g to the top.
					top = key.shift ? maxTop : 0;
					break;
				case "home":
					top = 0;
					break;
				case "end":
					top = maxTop;
					break;
				case "q":
				case "escape":
					cleanup();
					return;
				case "c":
					if (key.ctrl) {
						cleanup();
						return;
					}
					return;
				default:
					return; // ignore unmapped keys — no redraw
			}
			render();
		};

		input.on("keypress", onKey);
		render();
	});
}
