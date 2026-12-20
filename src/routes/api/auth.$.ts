import { createFileRoute } from '@tanstack/react-router'
import { getAuthHandler } from '@/server/auth'

/**
 * Better Auth catch-all API route.
 *
 * Handles all Better Auth endpoints under /api/auth/*
 * (OAuth initiation, callbacks, session retrieval, sign-out).
 *
 * This is an API route with no component. The `server.handlers` option
 * registers method handlers that TanStack Start dispatches before
 * attempting SSR of the route.
 */
export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      ANY: ({ request }) => {
        const handler = getAuthHandler()
        return handler(request)
      },
    },
  },
})
