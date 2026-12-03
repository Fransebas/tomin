import type { ConfigSource } from "./ConfigSource.js";

// Settings handed in directly instead of read from the environment — e.g.
// { FMP_API_KEY: "..." } passed to TominFactory.createWithSettings. Keyed the
// same way env vars are, with no fallback to process.env: the point of
// passing settings explicitly is that they don't depend on what's in the
// environment.
export class ObjectConfigSource implements ConfigSource {
	constructor(private readonly values: Record<string, string>) {}

	get(key: string): string | undefined {
		return this.values[key];
	}
}
