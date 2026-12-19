import '@tanstack/react-start/server-only'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import type { Pool } from 'pg'
import * as schema from '@/db/schema'
import { getPool, closePool } from '@/db/pool'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'db' })

/**
 * Application-wide Drizzle ORM database instance type.
 * Inferred from the schema registry so future domain tables
 * are automatically included in the type.
 */
export type SpecenterDatabase = NodePgDatabase<typeof schema>

/**
 * Creates a Drizzle ORM instance bound to the given PostgreSQL pool.
 *
 * This function exists primarily for testing scenarios where a specific
 * pool must be used. In production code, prefer `getDatabase()`.
 */
export function createDatabaseBoundary(pool: Pool): SpecenterDatabase {
  return drizzle({ client: pool, schema })
}

// ── Singleton ──────────────────────────────────────────

let _db: SpecenterDatabase | null = null

/**
 * Returns the application-wide Drizzle ORM database instance.
 *
 * Lazily initialised from the shared connection pool on first call.
 * The returned instance is cached in the module scope. During Vite
 * HMR, the `globalThis` guard in `getPool()` prevents pool
 * duplication.
 */
export function getDatabase(): SpecenterDatabase {
  if (_db) return _db

  const pool = getPool()
  _db = createDatabaseBoundary(pool)
  log.info('Drizzle database instance created')

  return _db
}

/**
 * Closes the underlying database pool and clears the cached Drizzle
 * instance. Call once during server shutdown.
 */
export async function closeDatabase(): Promise<void> {
  _db = null
  await closePool()
}
