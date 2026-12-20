/**
 * Shared environment loading for database CLI scripts.
 *
 * Precedence (highest to lowest):
 *   1. Explicitly supplied process environment variables.
 *   2. .env.local
 *   3. .env (lower-priority defaults)
 *
 * A key that is explicitly supplied is preserved even when its value is an
 * empty string (presence is checked by key membership, never truthiness).
 * Uses Node's supported `util.parseEnv` parser rather than a custom one.
 */

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'

/**
 * Parse a single env file. Missing files yield an empty object.
 * @param {string} filePath
 * @returns {Record<string, string>}
 */
export function readEnvFile(filePath) {
  if (!existsSync(filePath)) return {}
  return parseEnv(readFileSync(filePath, 'utf-8'))
}

/**
 * Load `.env` and `.env.local` from `rootDir` into `target` using the
 * documented precedence: explicit vars > .env.local > .env.
 *
 * @param {string} rootDir
 * @param {NodeJS.ProcessEnv} [target]
 * @returns {Record<string, string>} the merged values that were applied
 */
export function loadProjectEnv(rootDir, target = process.env) {
  const explicit = {}
  for (const key of Object.keys(target)) {
    explicit[key] = target[key]
  }

  const merged = {
    ...readEnvFile(resolve(rootDir, '.env')),
    ...readEnvFile(resolve(rootDir, '.env.local')),
  }

  // Explicitly supplied process environment variables have the highest
  // priority — including explicitly empty values.
  for (const [key, value] of Object.entries(explicit)) {
    if (value !== undefined) {
      merged[key] = value
    }
  }

  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined) {
      target[key] = value
    }
  }

  return merged
}
