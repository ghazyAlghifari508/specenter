import '@tanstack/react-start/server-only'
import { getRequest } from '@tanstack/react-start/server'
import { ensureApplicationAccount } from '@/server/auth/account'
import { getSessionFromRequest } from '@/server/auth'
import { createServerLogger } from '@/server/logger'
import { resolveEffectiveAccountRestriction } from '@/server/restrictions'
import { applyAdminBootstrapForUser } from './bootstrap'

const log = createServerLogger({ name: 'admin-authorization' })

export type AdminAuthorizationFailure = 'unauthenticated' | 'forbidden' | 'restricted'

/**
 * Raised when an administrative operation has no authorized administrator for
 * the current request. The reason is safe to map to a stable transport code.
 */
export class AdminAuthorizationError extends Error {
  readonly reason: AdminAuthorizationFailure

  constructor(reason: AdminAuthorizationFailure, message: string) {
    super(message)
    this.name = 'AdminAuthorizationError'
    this.reason = reason
  }
}

export interface AdminActor {
  /** Canonical application account identity (`accounts.id`). */
  accountId: string
  /** Better Auth user identity behind the application account. */
  userId: string
  email: string
}

/**
 * Server-authoritative administrator authorization boundary.
 *
 * Every administrative server function resolves the administrator here:
 * session first, then the canonical application account, then the current
 * persisted `is_admin` flag, then the effective account restriction. Nothing
 * supplied by the browser (including `adminAccountId`) is consulted, and a
 * privilege or restriction change applies to the next request because the
 * decision is re-read from PostgreSQL each time.
 */
export async function requireAdminActor(request?: Request): Promise<AdminActor> {
  const activeRequest = request ?? getRequest()
  const session = await getSessionFromRequest(activeRequest)
  if (!session) {
    log.warn({ reason: 'unauthenticated' }, 'Administrative authorization failed')
    throw new AdminAuthorizationError('unauthenticated', 'Not authenticated')
  }

  let account = await ensureApplicationAccount({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  })

  if (!account.deletedAt && !account.isAdmin) {
    // Configured bootstrap: an exact verified email listed in ADMIN_EMAILS is
    // promoted through the canonical provisioning path. Any other account is
    // unaffected and falls through to the denial below.
    const bootstrap = await applyAdminBootstrapForUser({
      userId: session.user.id,
      email: session.user.email,
    })
    if (bootstrap?.status === 'granted' || bootstrap?.status === 'already-administrator') {
      account = await ensureApplicationAccount({
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      })
    }
  }

  if (account.deletedAt || !account.isAdmin) {
    log.warn({ reason: 'forbidden', accountId: account.id }, 'Administrative authorization failed')
    throw new AdminAuthorizationError('forbidden', 'Administrative access denied')
  }

  const restriction = await resolveEffectiveAccountRestriction(account.id)
  if (restriction) {
    log.warn(
      { reason: 'restricted', accountId: account.id, restrictionId: restriction.id },
      'Administrative authorization failed',
    )
    throw new AdminAuthorizationError('restricted', 'Account is restricted')
  }

  return { accountId: account.id, userId: session.user.id, email: session.user.email }
}

/**
 * Client-safe administrative access state for the current request.
 * Used only to decide what the UI renders; it grants nothing.
 */
export async function loadAdministrativeAccess(): Promise<
  'unauthenticated' | 'denied' | 'allowed'
> {
  try {
    await requireAdminActor()
    return 'allowed'
  } catch (error) {
    if (error instanceof AdminAuthorizationError) {
      return error.reason === 'unauthenticated' ? 'unauthenticated' : 'denied'
    }
    log.error({ err: error }, 'Administrative access check failed')
    return 'denied'
  }
}
