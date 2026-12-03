import { existsSync } from "node:fs";
import type { ConfigSource } from "./ConfigSource.js";

// Settings read from process.env, optionally filling gaps from a project-root
// .env file first. A real exported var always wins — Node's loadEnvFile never
// overwrites a key process.env already has — so calling fromDotEnv() more than
// once in a process is harmless.
export class EnvConfigSource implements ConfigSource {
	private constructor() {}

	static fromDotEnv(path = ".env"): EnvConfigSource {
		if (existsSync(path)) process.loadEnvFile(path);
		return new EnvConfigSource();
	}

	get(key: string): string | undefined {
		return process.env[key];
	}
}
