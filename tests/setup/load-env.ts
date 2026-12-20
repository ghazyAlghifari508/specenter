/**
 * Loads .env.local into process.env for tests that need real credentials.
 *
 * This runs once before all tests. Vite/Vitest does NOT automatically
 * load .env.local (it loads .env.test and .env). For integration tests
 * that need DATABASE_URL, we load it explicitly.
 *
 * Precedence: explicit process.env > .env.local > .env
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '../..')

function loadEnvFile(filePath: string) {
  if (!existsSync(filePath)) return
  const content = readFileSync(filePath, 'utf-8')
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue
    const eqIndex = trimmed.indexOf('=')
    const key = trimmed.slice(0, eqIndex).trim()
    let value = trimmed.slice(eqIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    // Only set if not already set (explicit env vars win)
    if (!(key in process.env)) {
      process.env[key] = value
    }
  }
}

// Capture explicit env, then load .env.local (doesn't override explicit),
// then load .env (only fills gaps)
const explicitKeys = new Set(Object.keys(process.env))
loadEnvFile(resolve(rootDir, '.env.local'))
loadEnvFile(resolve(rootDir, '.env'))
// Restore explicit env overrides
for (const key of explicitKeys) {
  const val = process.env[key]
  if (val !== undefined) {
    process.env[key] = val
  }
}
