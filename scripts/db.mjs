#!/usr/bin/env node
/**
 * Database CLI helper.
 *
 * Loads environment with the documented precedence (explicit process env >
 * .env.local > .env), then executes the given drizzle-kit command.
 *
 * Usage:
 *   node scripts/db.mjs <drizzle-command> [args...]
 *
 * Examples:
 *   node scripts/db.mjs generate
 *   node scripts/db.mjs migrate
 *   node scripts/db.mjs check
 *   node scripts/db.mjs drop
 */

import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadProjectEnv } from './lib/load-env.mjs'

const rootDir = resolve(import.meta.dirname, '..')

// Explicit process env > .env.local > .env
loadProjectEnv(rootDir)

// ── Run drizzle-kit ────────────────────────────────────
const args = process.argv.slice(2)
if (args.length === 0) {
  console.error('Usage: node scripts/db.mjs <drizzle-command> [args...]')
  process.exit(1)
}

const drizzleKitPath = resolve(rootDir, 'node_modules', 'drizzle-kit', 'bin.cjs')
if (!existsSync(drizzleKitPath)) {
  console.error('drizzle-kit not found. Run pnpm install first.')
  process.exit(1)
}

const command = `node "${drizzleKitPath}" ${args.map((a) => `"${a}"`).join(' ')}`
console.log(`[db] Running: drizzle-kit ${args.join(' ')}`)
console.log()

try {
  execSync(command, {
    cwd: rootDir,
    stdio: 'inherit',
    env: process.env,
  })
} catch (error) {
  // execSync already printed stderr
  process.exit(error.status ?? 1)
}
