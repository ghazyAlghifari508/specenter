import '@tanstack/react-start/server-only'
import { getSessionFromRequest } from '@/server/auth'
import { ensureApplicationAccount } from '@/server/auth/account'
import { resolveEffectiveAccountRestriction } from '@/server/restrictions'
/**
 * Agent API authentication.
 *
 * The CLI authenticates through Better Auth's device authorization flow. The
 * issued `access_token` is a Better Auth session token; sending it as
 * `Authorization: Bearer <token>` is resolved to the session by the bearer
 * plugin already enabled on the auth instance, and then to the canonical
 * application account here.
 *
 * Security invariants:
 * - The token identifies one account; it is never a browser-supplied id.
 * - The token is a session, so it is revocable (sign-out / device revoke) and
 *   expires with the session TTL.
 * - Administrator privileges are never inherited: this boundary resolves only
 *   the ordinary account identity and checks restrictions.
 */

export type AgentAuthFailure = 'authentication_required' | 'access_denied'

export class AgentAuthError extends Error {
  readonly code: AgentAuthFailure

  constructor(code: AgentAuthFailure, message: string) {
    super(message)
    this.name = 'AgentAuthError'
    this.code = code
  }
}

export interface AgentActor {
  accountId: string
  userId: string
  email: string
  displayName: string
  tokenExpiresAt: string | null
}

/**
 * Resolves the authenticated agent actor from the request's bearer token.
 *
 * `getSessionFromRequest` uses the Better Auth session resolution path, which
 * accepts the bearer token (via the bearer plugin) as well as a cookie.
 */
export async function requireAgentActor(request: Request): Promise<AgentActor> {
  const session = await getSessionFromRequest(request)
  if (!session) {
    throw new AgentAuthError('authentication_required', 'Sign in with `specenter login` first.')
  }

  const account = await ensureApplicationAccount({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  })
  if (account.deletedAt) {
    throw new AgentAuthError('access_denied', 'This account is not eligible for project access.')
  }
  const restriction = await resolveEffectiveAccountRestriction(account.id)
  if (restriction) {
    throw new AgentAuthError('access_denied', 'This account is restricted.')
  }

  return {
    accountId: account.id,
    userId: session.user.id,
    email: session.user.email,
    displayName: account.fullName.trim() || session.user.name,
    tokenExpiresAt: session.session.expiresAt
      ? new Date(session.session.expiresAt).toISOString()
      : null,
  }
}
