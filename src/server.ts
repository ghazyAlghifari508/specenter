import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'
import handler, { createServerEntry, type ServerEntry } from '@tanstack/react-start/server-entry'
import { evaluateRuntimeConfiguration } from '@/server/config/production'
import { checkDatabaseConnection, evaluateHealthRequest } from '@/server/health/endpoints'
import { initServerSentryIfConfigured, isServerSentryConfigured } from '@/server/monitoring/sentry'
import { applySecurityHeaders } from '@/server/security/headers'

initServerSentryIfConfigured()

/**
 * Application server entry.
 *
 * Adds two cross-cutting responsibilities before the TanStack Start handler:
 * - minimal public liveness/readiness endpoints (no internal details),
 * - baseline security headers (HSTS only over HTTPS).
 */
const handleRequest: ServerEntry = {
  async fetch(request, opts) {
    const url = new URL(request.url)

    const health = await evaluateHealthRequest(
      { method: request.method, pathname: url.pathname },
      {
        checkDatabase: checkDatabaseConnection,
        evaluateConfiguration: () => evaluateRuntimeConfiguration(),
      },
    )
    if (health) {
      return applySecurityHeaders(
        new Response(JSON.stringify(health.body), {
          status: health.status,
          headers: {
            'content-type': 'application/json',
            'cache-control': 'no-store',
          },
        }),
        request,
      )
    }

    const response = await handler.fetch(request, opts)
    return applySecurityHeaders(response, request)
  },
}

const requestHandler: ServerEntry = isServerSentryConfigured()
  ? wrapFetchWithSentry({
      fetch(request, opts) {
        return handleRequest.fetch(request, opts)
      },
    })
  : handleRequest

export default createServerEntry(requestHandler)
