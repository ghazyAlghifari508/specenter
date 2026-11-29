import '@tanstack/react-start/server-only'
import { drizzle } from 'drizzle-orm/node-postgres'
import type { Pool } from 'pg'

/**
 * Database boundary reserved for the backend implementation phase.
 * Specenter uses Drizzle ORM over node-postgres (`pg`).
 * No connection pool or business schema is initialized during F01.
 */
export type SpecenterDatabase = ReturnType<typeof drizzle>

export function createDatabaseBoundary(pool: Pool): SpecenterDatabase {
  return drizzle({ client: pool })
}
