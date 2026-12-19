#!/usr/bin/env node
/**
 * Database CLI helper.
 *
 * Loads environment from .env.local (which takes precedence) and .env,
 * then executes the given drizzle-kit command with the loaded env.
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
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..')

// ── Load .env.local ────────────────────────────────────
function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return
  const content = readFileSync(filePath, 'utf-8')
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue
    const eqIndex = trimmed.indexOf('=')
    const key = trimmed.slice(0, eqIndex).trim()
    let value = trimmed.slice(eqIndex + 1).trim()
    // Strip optional surrounding quotes
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
}

// Load .env first (lower priority), then .env.local (higher priority)
loadEnvFile(resolve(rootDir, '.env'))
loadEnvFile(resolve(rootDir, '.env.local'))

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
