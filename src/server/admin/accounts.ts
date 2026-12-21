import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { BillingPlanId } from '@/schemas/billing'
import {
  resolveEffectiveSubscription,
  type EffectiveSubscriptionState,
  type SubscriptionRow,
} from '@/server/billing/entitlements'
import { isRestrictionEffective } from '@/server/restrictions'

/**
 * Shared canonical projections for administrative read models.
 *
 * Everything here reads existing canonical persistence; nothing is duplicated
 * into an administrative copy and no prototype fixture is consulted.
 */

export const ADMIN_MAX_PAGE_SIZE = 100
export const ADMIN_DEFAULT_PAGE_SIZE = 25
export const ADMIN_MAX_SEARCH_LENGTH = 80

export function normalizePageSize(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) return ADMIN_DEFAULT_PAGE_SIZE
  return Math.min(parsed, ADMIN_MAX_PAGE_SIZE)
}

export function normalizePage(value: unknown): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1
}

export function normalizeSearch(value: string): string {
  return value.trim().slice(0, ADMIN_MAX_SEARCH_LENGTH)
}

/** Escape LIKE wildcards so user search text is matched literally. */
export function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`
}

export interface AccountDirectoryEntry {
  accountId: string
  userId: string
  fullName: string
  email: string
  /** Auth provider of the account's single linked OAuth identity. */
  provider: 'google' | 'github' | null
  registeredAt: string
  isAdmin: boolean
}

/** Display identity for the given application accounts, keyed by account id. */
export async function loadAccountDirectory(
  accountIds: readonly string[],
): Promise<Map<string, AccountDirectoryEntry>> {
  const directory = new Map<string, AccountDirectoryEntry>()
  if (accountIds.length === 0) return directory
  const db = getDatabase()
  const rows = await db
    .select({
      accountId: schema.accounts.id,
      userId: schema.accounts.userId,
      fullName: schema.accounts.fullName,
      email: schema.user.email,
      registeredAt: schema.accounts.createdAt,
      isAdmin: schema.accounts.isAdmin,
    })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(inArray(schema.accounts.id, [...accountIds]))

  const userIds = rows.map((row) => row.userId)
  const providerRows =
    userIds.length > 0
      ? await db
          .select({
            userId: schema.account.userId,
            providerId: schema.account.providerId,
            createdAt: schema.account.createdAt,
          })
          .from(schema.account)
          .where(inArray(schema.account.userId, userIds))
          .orderBy(asc(schema.account.createdAt), asc(schema.account.id))
      : []
  const providerByUser = new Map<string, 'google' | 'github'>()
  for (const row of providerRows) {
    if (providerByUser.has(row.userId)) continue
    if (row.providerId === 'google' || row.providerId === 'github') {
      providerByUser.set(row.userId, row.providerId)
    }
  }

  for (const row of rows) {
    directory.set(row.accountId, {
      accountId: row.accountId,
      userId: row.userId,
      fullName: row.fullName.trim().length > 0 ? row.fullName : row.email,
      email: row.email,
      provider: providerByUser.get(row.userId) ?? null,
      registeredAt: row.registeredAt.toISOString(),
      isAdmin: row.isAdmin,
    })
  }
  return directory
}

export interface EffectiveRestrictionSummary {
  id: string
  accountId: string
  kind: 'suspended' | 'banned'
  reason: string
  startsAt: string
  endsAt: string | null
}

/** Effective (active and unexpired) restrictions for the given accounts. */
export async function loadEffectiveRestrictions(
  accountIds: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, EffectiveRestrictionSummary>> {
  const restrictions = new Map<string, EffectiveRestrictionSummary>()
  if (accountIds.length === 0) return restrictions
  const rows = await getDatabase()
    .select()
    .from(schema.accountRestrictions)
    .where(
      and(
        inArray(schema.accountRestrictions.accountId, [...accountIds]),
        eq(schema.accountRestrictions.status, 'active'),
      ),
    )
  for (const row of rows) {
    if (!isRestrictionEffective(row, now)) continue
    restrictions.set(row.accountId, {
      id: row.id,
      accountId: row.accountId,
      kind: row.kind,
      reason: row.reason,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    })
  }
  return restrictions
}

function freeSubscriptionRow(accountId: string): SubscriptionRow {
  const now = new Date()
  return {
    id: `free-${accountId}`,
    accountId,
    planId: 'free',
    status: 'free',
    billingInterval: null,
    periodStart: null,
    periodEnd: null,
    cancelAtPeriodEnd: false,
    scheduledPlanId: null,
    sourcePaymentOrderId: null,
    revision: 0,
    createdAt: now,
    updatedAt: now,
  }
}

/**
 * Effective subscription per account without initializing rows. An account
 * with no subscription row is the Free default, never a paid entitlement.
 */
export interface AdminSubscriptionProjection extends EffectiveSubscriptionState {
  rowExists: boolean
  rowId: string | null
  updatedAt: Date | null
}

export async function loadEffectiveSubscriptions(
  accountIds: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, AdminSubscriptionProjection>> {
  const result = new Map<string, AdminSubscriptionProjection>()
  if (accountIds.length === 0) return result
  const rows = await getDatabase()
    .select()
    .from(schema.subscriptions)
    .where(inArray(schema.subscriptions.accountId, [...accountIds]))
  const byAccount = new Map(rows.map((row) => [row.accountId, row]))
  for (const accountId of accountIds) {
    const row = byAccount.get(accountId) ?? freeSubscriptionRow(accountId)
    result.set(accountId, {
      ...resolveEffectiveSubscription({ row, now }),
      rowExists: byAccount.has(accountId),
      rowId: byAccount.get(accountId)?.id ?? null,
      updatedAt: byAccount.get(accountId)?.updatedAt ?? null,
    })
  }
  return result
}

export interface CommercialUsageEntry {
  periodId: string
  periodStart: string
  periodEnd: string
  allowance: number | null
  consumed: number
  reserved: number
  policyVersion: string
}

/** Latest commercial usage period per account (no writes, no invented allowance). */
export async function loadCommercialUsage(
  accountIds: readonly string[],
): Promise<Map<string, CommercialUsageEntry>> {
  const usage = new Map<string, CommercialUsageEntry>()
  if (accountIds.length === 0) return usage
  const rows = await getDatabase()
    .select()
    .from(schema.usagePeriods)
    .where(inArray(schema.usagePeriods.accountId, [...accountIds]))
    .orderBy(desc(schema.usagePeriods.periodStart))
  for (const row of rows) {
    if (usage.has(row.accountId)) continue
    usage.set(row.accountId, {
      periodId: row.id,
      periodStart: row.periodStart.toISOString(),
      periodEnd: row.periodEnd.toISOString(),
      allowance: row.allowance,
      consumed: row.consumed,
      reserved: row.reserved,
      policyVersion: row.policyVersion,
    })
  }
  return usage
}

/** Percentage of a configured allowance consumed; null when unconfigured. */
export function commercialUsagePercent(entry: CommercialUsageEntry | undefined): number | null {
  if (!entry || entry.allowance === null || entry.allowance <= 0) return null
  return Math.min(100, Math.max(0, Math.round((entry.consumed / entry.allowance) * 100)))
}

export function planIdOf(value: string): BillingPlanId {
  return value === 'starter' || value === 'pro' || value === 'max' ? value : 'free'
}

/** Count of non-deleted application accounts. */
export async function countAccounts(): Promise<number> {
  const [row] = await getDatabase()
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.accounts)
    .where(isNull(schema.accounts.deletedAt))
  return row?.count ?? 0
}

/** Count of subscriptions with paid time still effective at `now`. */
export async function countActivePaidSubscriptions(now: Date = new Date()): Promise<number> {
  const [row] = await getDatabase()
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.subscriptions)
    .where(
      and(
        sql`${schema.subscriptions.status} in ('active', 'ending')`,
        gt(schema.subscriptions.periodEnd, now),
      ),
    )
  return row?.count ?? 0
}
