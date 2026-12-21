import '@tanstack/react-start/server-only'
import { and, eq } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { AccountRestrictionKind } from '@/db/schema/admin'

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
