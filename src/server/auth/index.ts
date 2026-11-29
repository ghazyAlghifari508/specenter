import '@tanstack/react-start/server-only'

/**
 * Authentication boundary reserved for the backend implementation phase.
 * Verified integration entry points:
 * - Core: `better-auth`
 * - Drizzle adapter: `better-auth/adapters/drizzle`
 * - TanStack Start cookie plugin (must be last in plugins array):
 *   `import { tanstackStartCookies } from 'better-auth/tanstack-start'`
 *
 * Do not implement auth tables, OAuth providers, or session handlers during F01.
 */
export const AUTH_BOUNDARY_STATUS = 'deferred' as const
