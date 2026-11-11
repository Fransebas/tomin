import { Database } from "bun:sqlite";
import type { SqlBind, SqlDatabase, SqlStatement } from "./SqlDatabase";

// SqlDatabase backed by Bun's native `bun:sqlite`. Only reachable under the Bun
// runtime (the compiled single-file binary), so it is always loaded by dynamic
// import behind a runtime check — importing `bun:sqlite` under Node would throw.
//
// Unlike the OO1 path there is no WASM and no file-image dance: `bun:sqlite`
// opens the database file directly through SQLite's real VFS, so writes are
// durable as they happen (persistence is the opener's concern, not this seam).
// Our SQL already binds `$name` params, which `bun:sqlite` supports as-is.
export class BunSqlDatabase implements SqlDatabase {
	constructor(private readonly db: Database) {}

	exec(sql: string, bind?: SqlBind): void {
		// A trailing `undefined` is read as a positional bind value ("expected 0
		// values, received 1"), so omit the argument when there's nothing to bind.
		if (bind) this.db.run(sql, bind);
		else this.db.run(sql);
	}

	get(sql: string, bind?: SqlBind): Record<string, unknown> | undefined {
		// Omit a missing bind (a trailing `undefined` is read as a positional
		// value); bun:sqlite returns null for no match, the cache wants undefined.
		const stmt = this.db.query(sql);
		return (bind ? stmt.get(bind) : stmt.get()) ?? undefined;
	}

	all(sql: string, bind?: SqlBind): Record<string, unknown>[] {
		const stmt = this.db.query(sql);
		return bind ? stmt.all(bind) : stmt.all();
	}

	prepare(sql: string): SqlStatement {
		const stmt = this.db.prepare(sql);
		return {
			run: (bind: SqlBind) => {
				stmt.run(bind);
			},
			finalize: () => {
				stmt.finalize();
			},
		};
	}

	transaction(fn: () => void): void {
		// bun:sqlite's transaction() returns a wrapped function; invoke it to run.
		this.db.transaction(fn)();
	}

	changes(): number {
		// No per-connection `changes` accessor on the Database; SQLite's own
		// changes() function reports rows touched by the most recent write (a
		// SELECT doesn't disturb it), which is exactly what the delete path reports.
		const row = this.db.query("SELECT changes() AS c").get();
		return (row?.c as number) ?? 0;
	}
}
