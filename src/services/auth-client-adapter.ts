import { authClient } from '@/lib/auth-client'
import {
  AUTH_ERROR_MESSAGES,
  resolveAuthErrorOutcome,
  type AuthService,
  type SignInWithProviderRequest,
  type SignInWithProviderResult,
} from '@/services/auth'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'

function toSignInCallbackUrl(redirectTo: string | null | undefined): string {
  const safe = sanitizeInternalRedirect(redirectTo)
  return safe ? `/auth/complete?redirect=${encodeURIComponent(safe)}` : '/auth/complete'
}

function toErrorCallbackUrl(): string {
  return '/login?error=1'
}

/**
 * Better Auth backed sign-in.
 *
 * Success only means the browser was handed to the provider's authorization
 * endpoint. Nothing is written to session state here: the session exists only
 * after the provider callback completes and the server issues its cookie.
 */
export const betterAuthService: AuthService = {
  async signInWithProvider(request: SignInWithProviderRequest): Promise<SignInWithProviderResult> {
    try {
      const result = await authClient.signIn.social({
        provider: request.provider,
        callbackURL: toSignInCallbackUrl(request.redirectTo),
        errorCallbackURL: toErrorCallbackUrl(),
        disableRedirect: true,
      })

      if (result.error) {
        const outcome = resolveAuthErrorOutcome(result.error.code)
        return { ok: false, outcome, message: AUTH_ERROR_MESSAGES[outcome] }
      }

      const url = result.data?.url
      if (!url) {
        return {
          ok: false,
          outcome: 'authentication-error',
          message: AUTH_ERROR_MESSAGES['authentication-error'],
        }
      }

      window.location.assign(url)
      return { ok: true }
    } catch {
      return {
        ok: false,
        outcome: 'network-error',
        message: AUTH_ERROR_MESSAGES['network-error'],
      }
    }
  },
}

/**
 * Reads the error code Better Auth appends when an OAuth callback fails and
 * routes it through the shared outcome mapping. Unknown or missing codes are
 * treated as authentication errors.
 */
export function readCallbackErrorOutcome(
  errorParam: unknown,
): Exclude<import('@/schemas/auth-onboarding').AuthOutcome, 'success'> | null {
  if (typeof errorParam !== 'string' || errorParam.length === 0) {
    return null
  }
  return resolveAuthErrorOutcome(errorParam)
}
