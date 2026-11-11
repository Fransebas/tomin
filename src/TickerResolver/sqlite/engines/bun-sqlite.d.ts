// Minimal ambient declaration for the Bun-only `bun:sqlite` module, scoped to
// the surface BunSqlDatabase uses. Lets the project typecheck under Node tooling
// (tsc / vitest / editor) without pulling in the full `bun-types` package, which
// would clash with @types/node's globals. The real module is provided by the Bun
// runtime when the compiled binary runs.
declare module "bun:sqlite" {
	type SqlParams = Record<string, string | number | null>;
	interface Changes {
		changes: number;
		lastInsertRowid: number | bigint;
	}
	export interface Statement {
		all(bind?: SqlParams): Record<string, unknown>[];
		get(bind?: SqlParams): Record<string, unknown> | null;
		run(bind?: SqlParams): Changes;
		finalize(): void;
	}
	export class Database {
		constructor(
			filename?: string,
			options?: { create?: boolean; readonly?: boolean; readwrite?: boolean },
		);
		query(sql: string): Statement;
		prepare(sql: string): Statement;
		run(sql: string, bind?: SqlParams): Changes;
		transaction(fn: () => void): () => void;
		close(): void;
	}
}
