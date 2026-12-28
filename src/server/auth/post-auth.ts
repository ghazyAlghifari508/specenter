import '@tanstack/react-start/server-only'
import { resolvePostAuthDestination } from '@/schemas/auth-onboarding'
import { getSessionFromRequest } from '@/server/auth'
import { ensureApplicationAccount } from '@/server/auth/account'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'auth-callback' })

/**
 * Resolves the post-callback destination from the validated Better Auth
 * session. The OAuth callback has already established the session cookie, so
 * this reads the canonical account onboarding state once on the server instead
 * of bouncing through the sign-in page and re-hydrating the client session.
 */
export async function resolveOAuthCompletionRedirect(
  request: Request,
  redirectParam: string | null,
): Promise<string> {
  try {
    const session = await getSessionFromRequest(request)
    if (!session) {
      return '/login?error=1'
    }
    const account = await ensureApplicationAccount({
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
    })
    return resolvePostAuthDestination(account.onboardingStatus, redirectParam)
  } catch (error) {
    log.error({ err: error }, 'Could not resolve post-authentication destination')
    return '/login?error=1'
  }
}

/** Server-side OAuth completion redirect; never renders the sign-in form. */
export async function redirectAfterOAuthCallback(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const destination = await resolveOAuthCompletionRedirect(
    request,
    url.searchParams.get('redirect'),
  )
  return new Response(null, {
    status: 302,
    headers: {
      Location: destination,
      'Cache-Control': 'no-store',
    },
  })
}
