import '@tanstack/react-start/server-only'
import { z } from 'zod'

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.string().url().optional(),
  DATABASE_URL: z.string().min(1).optional(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.string().url().optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GITHUB_CLIENT_ID: z.string().min(1).optional(),
  GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
  NINE_ROUTER_BASE_URL: z.string().url().optional(),
  NINE_ROUTER_API_KEY: z.string().min(1).optional(),
  NINE_ROUTER_MODEL: z.string().min(1).optional(),
  MIDTRANS_SERVER_KEY: z.string().min(1).optional(),
  MIDTRANS_CLIENT_KEY: z.string().min(1).optional(),
  MIDTRANS_IS_PRODUCTION: z.enum(['true', 'false']).optional(),
  SENTRY_DSN: z.string().min(1).optional(),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

/**
 * Parses server environment variables on demand without requiring backend secrets
 * when running the frontend prototype.
 */
export function getServerEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  const normalized: Record<string, string | undefined> = {}

  for (const [key, value] of Object.entries(source)) {
    normalized[key] =
      typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
  }

  return serverEnvSchema.parse(normalized)
}

/**
 * Validates that required variables for a specific deferred server capability exist
 * when that capability is eventually enabled.
 */
export function requireServerEnvKeys<K extends keyof ServerEnv>(
  keys: readonly K[],
  source: Record<string, string | undefined> = process.env,
): { [P in K]: NonNullable<ServerEnv[P]> } {
  const env = getServerEnv(source)
  const missing: string[] = []

  for (const key of keys) {
    if (!env[key]) {
      missing.push(String(key))
    }
  }

  if (missing.length > 0) {
    throw new Error(`Missing required server environment variables: ${missing.join(', ')}`)
  }

  return env as { [P in K]: NonNullable<ServerEnv[P]> }
}
