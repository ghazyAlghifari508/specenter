import '@tanstack/react-start/server-only'
import * as Sentry from '@sentry/tanstackstart-react'
import { getServerEnv } from '@/server/env'

let serverSentryInitialized = false

function dsn(): string | undefined {
  const configured = getServerEnv().SENTRY_DSN
  if (configured) return configured
  // Fallback: Nitro may expose env vars via import.meta.env
  const val = import.meta.env.SENTRY_DSN
  return typeof val === 'string' && val.length > 0 ? val : undefined
}

export function isServerSentryConfigured(): boolean {
  return Boolean(dsn())
}

/**
 * Initializes server-side Sentry only when SENTRY_DSN is explicitly configured.
 * Remains dormant with zero telemetry during local development and F01.
 */
export function initServerSentryIfConfigured(): boolean {
  if (serverSentryInitialized) {
    return true
  }

  const SENTRY_DSN = dsn()
  if (!SENTRY_DSN) {
    return false
  }

  const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV

  Sentry.init({
    dsn: SENTRY_DSN,
    enabled: true,
    environment: process.env.SENTRY_ENVIRONMENT ?? (isDev ? 'development' : 'production'),
    tracesSampleRate: isDev ? 1.0 : 0.1,
  })

  serverSentryInitialized = true
  return true
}
