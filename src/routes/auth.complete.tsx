import { createFileRoute } from '@tanstack/react-router'
import { redirectAfterOAuthCallback } from '@/server/auth/post-auth'

/**
 * OAuth completion redirect. Better Auth sends the browser here after it has
 * validated the provider callback and set the session cookie; this route
 * resolves the canonical onboarding state server-side and redirects straight
 * to the intended destination without rendering the sign-in form.
 */
export const Route = createFileRoute('/auth/complete')({
  server: {
    handlers: {
      GET: ({ request }) => redirectAfterOAuthCallback(request),
    },
  },
})
