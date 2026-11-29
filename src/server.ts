import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'
import handler, { createServerEntry, type ServerEntry } from '@tanstack/react-start/server-entry'
import { initServerSentryIfConfigured, isServerSentryConfigured } from '@/server/monitoring/sentry'

initServerSentryIfConfigured()

const requestHandler: ServerEntry = isServerSentryConfigured()
  ? wrapFetchWithSentry({
      fetch(request, opts) {
        return handler.fetch(request, opts)
      },
    })
  : {
      fetch(request, opts) {
        return handler.fetch(request, opts)
      },
    }

export default createServerEntry(requestHandler)
