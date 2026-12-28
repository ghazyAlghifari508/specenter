import { createFileRoute } from '@tanstack/react-router'
import { handleDiscoveryStreamRequest } from '@/server/ai/discovery-stream'

/**
 * Streaming Discovery AI transport. Emits validated follow-up questions and
 * bulk recommendations incrementally over the shared SSE protocol.
 */
export const Route = createFileRoute('/api/discovery/stream')({
  server: {
    handlers: {
      POST: ({ request }) => handleDiscoveryStreamRequest(request),
    },
  },
})
