import { defineConfig } from 'drizzle-kit'

/**
 * Drizzle Kit configuration for PostgreSQL schema management.
 *
 * Environment variables:
 * - DATABASE_URL (required): PostgreSQL connection string.
 * - When running via `pnpm db:*` commands, the `--env-file .env.local`
 *   Node.js flag is used automatically so the local development
 *   environment is loaded.
 * - Drizzle Kit also loads `.env` (but not `.env.local`) automatically
 *   via its bundled dotenv. The package scripts below ensure
 *   `.env.local` is loaded first via `node --env-file`.
 *
 * See: docs/backend/database.md for the complete workflow.
 */
export default defineConfig({
  dialect: 'postgresql',
  out: './drizzle',
  schema: './src/db/schema/index.ts',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
})
