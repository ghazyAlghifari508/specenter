import { defineConfig } from 'drizzle-kit'

/**
 * Drizzle Kit configuration for future PostgreSQL schema management.
 * `./src/db/schema/index.ts` is intentionally deferred until the backend phase
 * (no speculative business tables are created during F01).
 */
export default defineConfig({
  dialect: 'postgresql',
  out: './drizzle',
  schema: './src/db/schema/index.ts',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
})
