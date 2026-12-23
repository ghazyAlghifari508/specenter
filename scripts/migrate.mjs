#!/usr/bin/env node
/**
 * Production migration entry point.
 *
 * Applies the committed drizzle migration chain through drizzle-orm's
 * migrator (no drizzle-kit required at runtime). Idempotent: re-running
 * applies nothing when the journal is already recorded.
 *
 * Usage:
 *   node scripts/migrate.mjs
 *
 * Environment: DATABASE_URL (explicit process env > .env.local > .env).
 */

import { resolve } from 'node:path'
import { loadProjectEnv } from './lib/load-env.mjs'

const rootDir = resolve(import.meta.dirname, '..')
loadProjectEnv(rootDir)

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Configure it in .env.local or the environment.')
  process.exit(1)
}

const { default: pg } = await import('pg')
const { drizzle } = await import('drizzle-orm/node-postgres')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')

const client = new pg.Client({ connectionString: databaseUrl })
await client.connect()

try {
  const db = drizzle({ client })
  await migrate(db, { migrationsFolder: resolve(rootDir, 'drizzle') })
  console.log('Migration chain applied (idempotent).')
} finally {
  await client.end()
}
