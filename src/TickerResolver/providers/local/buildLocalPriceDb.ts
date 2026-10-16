// Rebuilds the local daily-price SQLite DB from the Stooq-format text dump in
// `daily/`. Re-runnable: it drops and recreates the tables each time, so the DB
// is a pure function of whatever `.us.txt` files are on disk.
//
//   npm run build-prices                 # default paths (below)
//   npm run build-prices -- <src> <db>   # override source dir / output db
//
// Source layout (Stooq "d_us_txt" bundle):
//   daily/us/<exchange> <type>/[bucket/]<symbol>.us.txt
//   e.g. daily/us/nasdaq stocks/1/aaap.us.txt
// Each file is CSV with a header line and rows:
//   <TICKER>,<PER>,<DATE>,<TIME>,<OPEN>,<HIGH>,<LOW>,<CLOSE>,<VOL>,<OPENINT>
//   AAAP.US,D,20260623,000000,25.12,25.12,25.095,25.095,1025112,0
//
// We keep the symbol as it appears in the <TICKER> column minus the `.US`
// market suffix (so `GRAF-U.US` -> `GRAF-U`); any mapping onto the project's
// ticker convention is a provider-layer concern, not this raw import.

import { readFileSync, readdirSync, statSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const HERE = dirname(fileURLToPath(import.meta.url));

// Defaults resolve relative to this file so the script works from any CWD.
const DEFAULT_SRC = join(HERE, "daily", "us");
const DEFAULT_DB = join(HERE, "prices.sqlite");

type InstrumentType = "stock" | "etf";

type DirInfo = { exchange: string; type: InstrumentType };

// Maps a top-level directory name ("nasdaq stocks", "nyse etfs", ...) to its
// exchange + instrument type. Returns undefined for anything unrecognized so a
// stray folder is skipped rather than silently mislabeled.
function parseDirName(name: string): DirInfo | undefined {
	const [exchange, kind] = name.split(" ");
	if (!exchange || !kind) return undefined;
	if (kind === "stocks") return { exchange, type: "stock" };
	if (kind === "etfs") return { exchange, type: "etf" };
	return undefined;
}

// 20260623 -> 2026-06-23. Returns undefined for anything that isn't 8 digits.
function toIsoDate(yyyymmdd: string): string | undefined {
	if (!/^\d{8}$/.test(yyyymmdd)) return undefined;
	return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

// The symbol as stored: the <TICKER> column uppercased, minus a trailing `.US`.
function normalizeSymbol(rawTicker: string): string {
	const up = rawTicker.trim().toUpperCase();
	return up.endsWith(".US") ? up.slice(0, -3) : up;
}

// Walk `dir` and yield every `.us.txt` file path under it (one bucket deep or
// flat — stooq nests high-volume folders into numbered buckets).
function* walkPriceFiles(dir: string): Generator<string> {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			yield* walkPriceFiles(full);
		} else if (entry.isFile() && entry.name.endsWith(".us.txt")) {
			yield full;
		}
	}
}

function createSchema(db: DatabaseSync): void {
	db.exec(`
		DROP TABLE IF EXISTS prices;
		DROP TABLE IF EXISTS tickers;

		CREATE TABLE tickers (
			symbol   TEXT PRIMARY KEY,   -- "AAAP", "GRAF-U", "PCG_G"
			exchange TEXT NOT NULL,      -- "nasdaq" | "nyse" | "nysemkt"
			type     TEXT NOT NULL       -- "stock" | "etf"
		);

		-- One row per (symbol, trading day). The composite PK doubles as the
		-- lookup index a price-range read needs: WHERE symbol = ? AND date BETWEEN.
		CREATE TABLE prices (
			symbol TEXT NOT NULL,
			date   TEXT NOT NULL,        -- ISO "YYYY-MM-DD"
			open   REAL,
			high   REAL,
			low    REAL,
			close  REAL NOT NULL,
			volume INTEGER,
			PRIMARY KEY (symbol, date)
		) WITHOUT ROWID;
	`);
}

type Stats = { files: number; empty: number; tickers: number; rows: number; skipped: number };

// Load one price file. Returns how many rows were inserted (0 for an empty or
// header-only file, which stooq leaves for de-listed/never-traded symbols).
function importFile(
	db: DatabaseSync,
	path: string,
	info: DirInfo,
	insertTicker: ReturnType<DatabaseSync["prepare"]>,
	insertPrice: ReturnType<DatabaseSync["prepare"]>,
	stats: Stats,
): void {
	const text = readFileSync(path, "utf8");
	if (text.trim() === "") {
		stats.empty++;
		return;
	}

	const lines = text.split("\n");
	let symbol: string | undefined;
	let rows = 0;

	for (const line of lines) {
		const row = line.trim();
		if (row === "" || row.startsWith("<")) continue; // header / blank

		const cols = row.split(",");
		if (cols.length < 8) {
			stats.skipped++;
			continue;
		}
		const [rawTicker, , rawDate, , open, high, low, close, vol] = cols;

		const date = toIsoDate(rawDate);
		const closeNum = Number(close);
		if (date === undefined || !Number.isFinite(closeNum)) {
			stats.skipped++;
			continue;
		}

		if (symbol === undefined) {
			symbol = normalizeSymbol(rawTicker);
			insertTicker.run(symbol, info.exchange, info.type);
			stats.tickers++;
		}

		const n = (s: string) => {
			const v = Number(s);
			return Number.isFinite(v) ? v : null;
		};
		insertPrice.run(symbol, date, n(open), n(high), n(low), closeNum, n(vol));
		rows++;
	}

	if (rows === 0) stats.empty++;
	stats.rows += rows;
}

function build(srcDir: string, dbPath: string): void {
	if (!existsSync(srcDir)) {
		throw new Error(`Source directory not found: ${srcDir}`);
	}

	// Start from a clean file so a rebuild never inherits stale rows.
	for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
		if (existsSync(p)) rmSync(p);
	}

	const db = new DatabaseSync(dbPath);
	// This DB is disposable (rebuilt from text at will), so trade durability for
	// bulk-load speed.
	db.exec("PRAGMA journal_mode = OFF");
	db.exec("PRAGMA synchronous = OFF");
	db.exec("PRAGMA temp_store = MEMORY");

	createSchema(db);

	const insertTicker = db.prepare(
		"INSERT OR REPLACE INTO tickers (symbol, exchange, type) VALUES (?, ?, ?)",
	);
	const insertPrice = db.prepare(
		`INSERT OR REPLACE INTO prices (symbol, date, open, high, low, close, volume)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
	);

	const stats: Stats = { files: 0, empty: 0, tickers: 0, rows: 0, skipped: 0 };
	const start = Date.now();

	for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const info = parseDirName(entry.name);
		if (info === undefined) {
			console.warn(`Skipping unrecognized folder: ${entry.name}`);
			continue;
		}

		const dir = join(srcDir, entry.name);
		console.log(`Importing ${entry.name} (${info.exchange}/${info.type})...`);

		// One transaction per top-level folder keeps the write amortized without
		// holding the whole 1.8 GB import in a single open transaction.
		db.exec("BEGIN");
		for (const file of walkPriceFiles(dir)) {
			stats.files++;
			importFile(db, file, info, insertTicker, insertPrice, stats);
			if (stats.files % 1000 === 0) {
				process.stdout.write(
					`  ${stats.files} files, ${stats.rows.toLocaleString()} rows\r`,
				);
			}
		}
		db.exec("COMMIT");
	}

	db.close();

	const secs = ((Date.now() - start) / 1000).toFixed(1);
	console.log("\nDone.");
	console.log(`  output:   ${dbPath}`);
	console.log(`  size:     ${(statSync(dbPath).size / 1e6).toFixed(1)} MB`);
	console.log(`  files:    ${stats.files} (${stats.empty} empty/header-only)`);
	console.log(`  tickers:  ${stats.tickers.toLocaleString()}`);
	console.log(`  rows:     ${stats.rows.toLocaleString()}`);
	if (stats.skipped) console.log(`  skipped:  ${stats.skipped} malformed lines`);
	console.log(`  elapsed:  ${secs}s`);
}

const [, , srcArg, dbArg] = process.argv;
build(srcArg ?? DEFAULT_SRC, dbArg ?? DEFAULT_DB);
