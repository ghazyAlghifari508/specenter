import '@tanstack/react-start/server-only'
import { getRequest } from '@tanstack/react-start/server'
import { and, eq } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { AccountRestrictionKind } from '@/db/schema/admin'
import { getSessionFromRequest } from '@/server/auth'
import { ensureApplicationAccount } from '@/server/auth/account'

/**
 * Central account-restriction resolver.
 *
 * Restriction effectiveness is decided from persisted rows and server time, so
 * every application boundary reaches the same answer. An expired temporary
 * suspension stops affecting access without a background job.
 */
export interface EffectiveAccountRestriction {
  id: string
  accountId: string
  kind: AccountRestrictionKind
  reason: string
  startsAt: Date
  endsAt: Date | null
}

export interface RestrictionValidityInput {
  status: string
  endsAt: Date | null
}

/** A restriction is effective only while active and not past its end. */
export function isRestrictionEffective(
  row: RestrictionValidityInput,
  now: Date = new Date(),
): boolean {
  if (row.status !== 'active') return false
  return row.endsAt === null || row.endsAt.getTime() > now.getTime()
}

/**
 * Current effective restriction for an account, or null.
 *
 * Reads the single active row (enforced by a partial unique index). Expired
 * rows are treated as inactive without being rewritten by ordinary reads.
 */
export async function resolveEffectiveAccountRestriction(
  accountId: string,
  options: { db?: SpecenterDatabase; now?: Date } = {},
): Promise<EffectiveAccountRestriction | null> {
  const db = options.db ?? getDatabase()
  const [row] = await db
    .select({
      id: schema.accountRestrictions.id,
      accountId: schema.accountRestrictions.accountId,
      kind: schema.accountRestrictions.kind,
      status: schema.accountRestrictions.status,
      reason: schema.accountRestrictions.reason,
      startsAt: schema.accountRestrictions.startsAt,
      endsAt: schema.accountRestrictions.endsAt,
    })
    .from(schema.accountRestrictions)
    .where(
      and(
        eq(schema.accountRestrictions.accountId, accountId),
        eq(schema.accountRestrictions.status, 'active'),
      ),
    )
    .limit(1)

  if (!row || !isRestrictionEffective(row, options.now ?? new Date())) {
    return null
  }

  return {
    id: row.id,
    accountId: row.accountId,
    kind: row.kind,
    reason: row.reason,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
  }
}

/** Client-safe restriction state for the signed-in account itself. */
export interface AccountRestrictionStatus {
  kind: AccountRestrictionKind
  reason: string
  endsAt: string | null
}

/**
 * Effective restriction for the account behind the current session, used by
 * the user-application gate. Returns null when unauthenticated, ineligible or
 * unrestricted. Target identity always comes from the session.
 */
export async function readAccountRestrictionForRequest(
  request?: Request,
): Promise<AccountRestrictionStatus | null> {
  const activeRequest = request ?? getRequest()
  const session = await getSessionFromRequest(activeRequest)
  if (!session) return null
  const account = await ensureApplicationAccount({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  })
  if (account.deletedAt) return null
  const restriction = await resolveEffectiveAccountRestriction(account.id)
  if (!restriction) return null
  return {
    kind: restriction.kind,
    reason: restriction.reason,
    endsAt: restriction.endsAt ? restriction.endsAt.toISOString() : null,
  }
}
