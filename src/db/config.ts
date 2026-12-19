import '@tanstack/react-start/server-only'
import { createServerLogger } from '@/server/logger'
import { requireServerEnvKeys } from '@/server/env'

const log = createServerLogger({ name: 'db-config' })

/**
 * Database configuration loaded from server environment variables.
 *
 * DATABASE_URL is the canonical connection string for PostgreSQL.
 * No other database-level variables are required during P02.
 *
 * Missing or invalid configuration produces a clear error message
 * without exposing the credential value.
 */
export interface DatabaseConfig {
  /** PostgreSQL connection string */
  readonly url: string
}

/**
 * Validates and returns the database configuration from server environment.
 *
 * The error message includes the variable name but never the credential value,
 * connection string, or partial credential content.
 */
export function loadDatabaseConfig(): DatabaseConfig {
  const env = requireServerEnvKeys(['DATABASE_URL'])
  log.info('Database configuration loaded')
  return { url: env.DATABASE_URL }
}

/**
 * Validates database configuration, returning a descriptive error
 * string on failure rather than throwing.
 *
 * Returns null when configuration is valid.
 */
export function validateDatabaseConfig(): string | null {
  try {
    loadDatabaseConfig()
    return null
  } catch (error) {
    if (error instanceof Error) {
      const message = error.message
      // Sanitise: replace any DATABASE_URL value that might leak
      if (message.includes('DATABASE_URL')) {
        return 'Missing DATABASE_URL environment variable. Set it in .env.local or the deployment environment.'
      }
      return message
    }
    return 'Unknown database configuration error'
  }
}
