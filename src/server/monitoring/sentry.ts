import '@tanstack/react-start/server-only'
import * as Sentry from '@sentry/tanstackstart-react'
import { getServerEnv } from '@/server/env'

let serverSentryInitialized = false

export function isServerSentryConfigured(): boolean {
  return Boolean(getServerEnv().SENTRY_DSN)
}

/**
 * Initializes server-side Sentry only when SENTRY_DSN is explicitly configured.
 * Remains dormant with zero telemetry during local development and F01.
 */
export function initServerSentryIfConfigured(): boolean {
  if (serverSentryInitialized) {
    return true
  }

  const { SENTRY_DSN } = getServerEnv()
  if (!SENTRY_DSN) {
    return false
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    enabled: true,
    tracesSampleRate: 0.1,
  })

  serverSentryInitialized = true
  return true
}
