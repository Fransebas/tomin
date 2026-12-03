// A source of named configuration values (API keys, etc.) that the provider
// factory reads instead of going straight to process.env — lets a caller swap
// in an explicit settings object (TominFactory.createWithSettings) for the
// environment (TominFactory.createFromEnv) without createProvider knowing
// which one it's talking to.
export interface ConfigSource {
	/** The value for `key`, or undefined if it isn't set. */
	get(key: string): string | undefined;
}
