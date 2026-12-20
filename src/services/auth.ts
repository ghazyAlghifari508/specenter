import type { AuthOutcome, AuthProvider } from '@/schemas/auth-onboarding'

/**
 * Authentication service contract.
 *
 * `signInWithProvider` starts a real OAuth authorization. Success means the
 * browser was handed to the provider; it never fabricates a session. The
 * session itself only exists after the provider callback completes and the
 * server sets a validated cookie.
 */
export interface SignInWithProviderRequest {
  provider: AuthProvider
  /** Internal destination to return to after onboarding, already sanitized. */
  redirectTo?: string | null
}

export type SignInWithProviderResult =
  | { ok: true }
  | { ok: false; outcome: Exclude<AuthOutcome, 'success'>; message: string }

export interface AuthService {
  signInWithProvider: (request: SignInWithProviderRequest) => Promise<SignInWithProviderResult>
}

export const AUTH_ERROR_MESSAGES: Record<Exclude<AuthOutcome, 'success'>, string> = {
  'authentication-error': "Couldn't sign in. Please try again.",
  'network-error': "Couldn't connect. Check your connection and try again.",
  'account-conflict': 'An account already exists',
}

/**
 * Maps a Better Auth error code from the OAuth callback to the existing UI
 * error states. Unknown codes are authentication errors, never successes.
 */
export function resolveAuthErrorOutcome(
  code: string | null | undefined,
): Exclude<AuthOutcome, 'success'> {
  if (!code) {
    return 'authentication-error'
  }
  const normalized = code.toLowerCase().replace(/[\s_]+/g, '-')
  if (normalized === 'account-not-linked') {
    return 'account-conflict'
  }
  return 'authentication-error'
}
