// The minimal SQLite surface SqliteTickerCache needs, abstracted so the same
// cache logic can run on two very different engines: the sqlite-wasm OO1 API
// (Node dev + vitest + the browser/OPFS path) and Bun's native `bun:sqlite`
// (the compiled single-file binary). Neither engine's own API is exposed above
// this seam, so SqliteTickerCache imports nothing environment-specific.
//
// Bind values are the only shapes our SQL ever binds: TEXT (JSON blobs, keys),
// REAL/INTEGER (bars, timestamps), or NULL for an absent best-effort column.
export type SqlBind = Record<string, string | number | null>;

// A prepared statement reused across a batch write. `run` binds one row's
// params and executes once; `finalize` releases it. (The read path uses the
// one-shot get/all below rather than a long-lived statement.)
export interface SqlStatement {
	run(bind: SqlBind): void;
	finalize(): void;
}

export interface SqlDatabase {
	// Execute one statement that returns no rows (schema, inserts, deletes).
	// Must be a single statement — callers split multi-statement DDL themselves
	// so this works on engines whose exec only prepares the first statement.
	exec(sql: string, bind?: SqlBind): void;
	// The first matching row as a plain object, or undefined when none match.
	get(sql: string, bind?: SqlBind): Record<string, unknown> | undefined;
	// Every matching row as plain objects.
	all(sql: string, bind?: SqlBind): Record<string, unknown>[];
	// Prepare a reusable statement for a batched write (see SqlStatement).
	prepare(sql: string): SqlStatement;
	// Run `fn` inside a single transaction, committing on return / rolling back
	// if it throws.
	transaction(fn: () => void): void;
	// Rows changed by the most recent exec — used to report delete counts.
	changes(): number;
}
