import '@tanstack/react-start/server-only'
import { getRequest } from '@tanstack/react-start/server'
import { ensureApplicationAccount } from '@/server/auth/account'
import { getSessionFromRequest } from '@/server/auth'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'request-account' })

/**
 * Raised when a server operation has no eligible authenticated application
 * account for the current request.
 */
export class AuthenticatedAccountError extends Error {
  readonly reason: 'unauthenticated' | 'ineligible'

  constructor(reason: 'unauthenticated' | 'ineligible', message: string) {
    super(message)
    this.name = 'AuthenticatedAccountError'
    this.reason = reason
  }
}

export interface AuthenticatedAccount {
  /** Canonical Specenter application account identity (`accounts.id`). */
  accountId: string
  /** Better Auth user id owning the application account. */
  userId: string
}

/**
 * Resolves the trusted application account for a server operation.
 *
 * Reads the current request (or an explicit request supplied by tests), validates
 * the Better Auth session cookie, resolves the corresponding application account
 * idempotently, and verifies the account is not soft-deleted. Browser-supplied
 * ownership values are never consulted.
 *
 * The optional explicit request keeps integration tests on the real session and
 * database path without needing a TanStack Start request context.
 */
export async function requireAuthenticatedAccount(
  request?: Request,
): Promise<AuthenticatedAccount> {
  const activeRequest = request ?? getRequest()
  const session = await getSessionFromRequest(activeRequest)
  if (!session) {
    throw new AuthenticatedAccountError('unauthenticated', 'Not authenticated')
  }

  const account = await ensureApplicationAccount({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  })

  if (account.deletedAt) {
    log.warn({ accountId: account.id }, 'Rejected project operation for deleted account')
    throw new AuthenticatedAccountError('ineligible', 'Account is not eligible for this operation')
  }

  return { accountId: account.id, userId: session.user.id }
}
