import type { AnyRouter } from '@tanstack/react-router'
import { getPublicEnv } from '@/lib/env'

let clientSentryInitialized = false

/**
 * Initializes browser-side Sentry only when VITE_SENTRY_DSN is explicitly configured.
 * Dynamically imports the SDK so dormant environments incur zero Sentry bundle weight.
 */
export function initClientSentryIfConfigured(router: AnyRouter): boolean {
  if (clientSentryInitialized) {
    return true
  }

  const { VITE_SENTRY_DSN } = getPublicEnv()
  if (!VITE_SENTRY_DSN) {
    return false
  }

  clientSentryInitialized = true
  void import('@sentry/tanstackstart-react').then((Sentry) => {
    Sentry.init({
      dsn: VITE_SENTRY_DSN,
      enabled: true,
      integrations: [Sentry.tanstackRouterBrowserTracingIntegration(router)],
      tracesSampleRate: 0.1,
    })
  })

  return true
}
