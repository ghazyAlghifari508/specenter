/**
 * Type declarations for the shared database environment loader.
 */

/** Parse a single env file. Missing files yield an empty object. */
export function readEnvFile(filePath: string): Record<string, string>

/**
 * Load `.env` and `.env.local` from `rootDir` into `target` using the
 * documented precedence: explicit vars > .env.local > .env.
 */
export function loadProjectEnv(rootDir: string, target?: NodeJS.ProcessEnv): Record<string, string>
