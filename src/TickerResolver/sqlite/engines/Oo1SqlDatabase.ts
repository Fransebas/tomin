import type { Database } from "@sqlite.org/sqlite-wasm";
import type { SqlBind, SqlDatabase, SqlStatement } from "./SqlDatabase";

// SqlDatabase backed by the sqlite-wasm OO1 API. This is the engine behind
// every non-Bun path — Node (in-memory + file image), vitest, and the browser's
// OPFS connection — so the caller supplies an already-opened OO1 `Database` and
// this class never touches node:fs or OPFS itself. The OO1 methods map almost
// one-to-one; the only translation is OO1's `{ bind }` wrapper for exec and its
// `prepare().bind().stepReset()` statement shape.
export class Oo1SqlDatabase implements SqlDatabase {
	constructor(private readonly db: Database) {}

	exec(sql: string, bind?: SqlBind): void {
		// OO1's exec rejects an explicit `undefined` second arg (it dereferences it),
		// so the no-bind call must omit the argument entirely.
		if (bind) this.db.exec(sql, { bind });
		else this.db.exec(sql);
	}

	get(sql: string, bind?: SqlBind): Record<string, unknown> | undefined {
		return this.db.selectObject(sql, bind);
	}

	all(sql: string, bind?: SqlBind): Record<string, unknown>[] {
		return this.db.selectObjects(sql, bind);
	}

	prepare(sql: string): SqlStatement {
		const stmt = this.db.prepare(sql);
		return {
			run: (bind: SqlBind) => {
				stmt.bind(bind).stepReset();
			},
			finalize: () => {
				stmt.finalize();
			},
		};
	}

	transaction(fn: () => void): void {
		this.db.transaction(fn);
	}

	changes(): number {
		return this.db.changes();
	}
}
