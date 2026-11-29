import { z } from 'zod'

const publicEnvSchema = z.object({
  VITE_APP_URL: z.string().url().optional(),
  VITE_SENTRY_DSN: z.string().min(1).optional(),
})

export type PublicEnv = z.infer<typeof publicEnvSchema>

/**
 * Parses public client-safe environment variables without requiring optional values
 * during the frontend prototype phase.
 */
export function getPublicEnv(source: Record<string, unknown> = import.meta.env): PublicEnv {
  const normalized: Record<string, unknown> = {}

  for (const key of ['VITE_APP_URL', 'VITE_SENTRY_DSN'] as const) {
    const value = source[key]
    if (typeof value === 'string' && value.trim().length > 0) {
      normalized[key] = value.trim()
    }
  }

  return publicEnvSchema.parse(normalized)
}
