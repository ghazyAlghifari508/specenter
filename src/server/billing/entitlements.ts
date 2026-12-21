import '@tanstack/react-start/server-only'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { BillingPlanId } from '@/schemas/billing'
import { createServerLogger } from '@/server/logger'
import { isCommercialEnforcementEnabled, ACTIVE_COMMERCIAL_USAGE_POLICY } from './commercial-policy'
import { loadBillingPricingCatalog, type BillingPricingCatalog } from './pricing-catalog'

const log = createServerLogger({ name: 'billing-entitlements' })

/** Minimal database surface shared by the root client and transactions. */
export type BillingExecutor = Pick<SpecenterDatabase, 'select' | 'insert' | 'update' | 'execute'>

export type SubscriptionRow = typeof schema.subscriptions.$inferSelect

export interface EffectiveSubscriptionState {
  planId: BillingPlanId
  effectivePlanId: BillingPlanId
  status: 'free' | 'active' | 'ending' | 'expired'
  billingInterval: 'monthly' | 'yearly' | null
  periodStart: Date | null
  periodEnd: Date | null
  cancelAtPeriodEnd: boolean
  scheduledPlanId: BillingPlanId | null
  revision: number
  paidEntitlementActive: boolean
  sourcePaymentOrderId: string | null
}

export interface AccountEntitlements {
  subscription: EffectiveSubscriptionState
  /** Plan governing limits right now (Free after expiry). */
  planId: BillingPlanId
  projectLimit: number | null
  features: {
    aiRevisions: boolean
    previewChanges: boolean
    versionHistory: boolean
    implementationAgent: boolean
    extraUsageEligible: boolean
  }
  projectCountingPolicyVersion: string
  commercialPolicy: 'configured' | 'unconfigured'
}

function toPlanId(value: string): BillingPlanId {
  if (value === 'free' || value === 'starter' || value === 'pro' || value === 'max') {
    return value
  }
  // A persisted plan outside the catalog is treated as Free, never as a paid
  // entitlement, and is reported for operational follow-up.
  log.error({ planId: value }, 'Unknown persisted subscription plan resolved as Free')
  return 'free'
}

/**
 * Idempotent Free initialization. The unique account constraint arbitrates
 * concurrent inserts, so repeated login, OAuth retries, onboarding completion
 * and concurrent reads can never create a duplicate subscription.
 */
export async function ensureSubscriptionRow(
  db: BillingExecutor,
  accountId: string,
): Promise<SubscriptionRow> {
  await db
    .insert(schema.subscriptions)
    .values({ accountId, planId: 'free', status: 'free' })
    .onConflictDoNothing({ target: schema.subscriptions.accountId })

  const [row] = await db
    .select()
    .from(schema.subscriptions)
    .where(eq(schema.subscriptions.accountId, accountId))
    .limit(1)
  if (!row) {
    throw new Error('Subscription initialization failed: no row after conflict')
  }
  return row
}

/**
 * Resolves the effective subscription from canonical data and server time.
 * A stored `active` status whose period already ended is NOT entitled: the
 * stored field is never trusted over the clock.
 */
export function resolveEffectiveSubscription(input: {
  row: SubscriptionRow
  now: Date
}): EffectiveSubscriptionState {
  const { row, now } = input
  const planId = toPlanId(row.planId)
  const periodEnded = row.periodEnd !== null && row.periodEnd.getTime() <= now.getTime()
  const storedPaid = row.status === 'active' || row.status === 'ending'

  if (storedPaid && periodEnded) {
    return {
      planId,
      effectivePlanId: 'free',
      status: 'expired',
      billingInterval: row.billingInterval,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      cancelAtPeriodEnd: false,
      scheduledPlanId: null,
      revision: row.revision,
      paidEntitlementActive: false,
      sourcePaymentOrderId: row.sourcePaymentOrderId,
    }
  }

  const paid = storedPaid
  return {
    planId,
    effectivePlanId: paid ? planId : 'free',
    status: row.status,
    billingInterval: row.billingInterval,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    scheduledPlanId: row.scheduledPlanId ? toPlanId(row.scheduledPlanId) : null,
    revision: row.revision,
    paidEntitlementActive: paid,
    sourcePaymentOrderId: row.sourcePaymentOrderId,
  }
}

export async function resolveEffectiveSubscriptionFromDb(
  db: BillingExecutor,
  accountId: string,
  now: Date = new Date(),
): Promise<EffectiveSubscriptionState> {
  const row = await ensureSubscriptionRow(db, accountId)
  return resolveEffectiveSubscription({ row, now })
}

/** Client-safe projection with ISO timestamps. */
export function toEffectiveSubscriptionDto(
  state: EffectiveSubscriptionState,
): import('@/schemas/billing').EffectiveSubscription {
  return {
    planId: state.planId,
    effectivePlanId: state.effectivePlanId,
    status: state.status,
    billingInterval: state.billingInterval,
    periodStart: state.periodStart ? state.periodStart.toISOString() : null,
    periodEnd: state.periodEnd ? state.periodEnd.toISOString() : null,
    cancelAtPeriodEnd: state.cancelAtPeriodEnd,
    scheduledPlanId: state.scheduledPlanId,
    revision: state.revision,
    paidEntitlementActive: state.paidEntitlementActive,
  }
}

/**
 * Materializes an obviously expired paid period so stored state stays
 * coherent. Bounded, idempotent and conditional on the exact period end that
 * was observed; a newer subscription is never overwritten.
 */
export async function materializeExpiredSubscription(
  db: BillingExecutor,
  input: { accountId: string; expectedPeriodEnd: Date; now: Date },
): Promise<void> {
  await db
    .update(schema.subscriptions)
    .set({
      status: 'expired',
      cancelAtPeriodEnd: false,
      scheduledPlanId: null,
      revision: sql`${schema.subscriptions.revision} + 1`,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(schema.subscriptions.accountId, input.accountId),
        sql`${schema.subscriptions.status} in ('active', 'ending')`,
        eq(schema.subscriptions.periodEnd, input.expectedPeriodEnd),
        sql`${schema.subscriptions.periodEnd} <= ${input.now}`,
      ),
    )
}

/**
 * Project counting policy.
 *
 * The public catalog defines plan limits as the maximum projects stored
 * simultaneously. Archived and unfinished draft projects are stored, so the
 * provisional policy counts every non-deleted project. This is a documented
 * configurable policy, not an approved final commercial decision.
 */
export const PROJECT_COUNTING_POLICY = {
  version: 'provisional-all-nondeleted-v1',
  countsArchivedProjects: true,
  countsUnfinishedDrafts: true,
} as const

export async function countCountedProjects(
  db: BillingExecutor,
  accountId: string,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, accountId), isNull(schema.projects.deletedAt)))
  return row?.count ?? 0
}

/** Raised when a project-creating mutation would exceed the plan limit. */
export class ProjectLimitError extends Error {
  readonly projectLimit: number

  constructor(projectLimit: number) {
    super('Project limit reached for the current plan')
    this.name = 'ProjectLimitError'
    this.projectLimit = projectLimit
  }
}

/**
 * Account-scoped serialization for project-count mutations. A transaction
 * advisory lock is released automatically on commit/rollback, so concurrent
 * creations for one account cannot both observe the same count.
 */
export async function lockAccountBillingScope(
  db: BillingExecutor,
  accountId: string,
): Promise<void> {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${accountId}))`)
}

/**
 * Enforces the effective plan's project limit inside the caller's transaction.
 * Must run after `lockAccountBillingScope` for the same account.
 */
export async function assertProjectCreationWithinLimit(
  db: BillingExecutor,
  accountId: string,
  now: Date = new Date(),
): Promise<void> {
  const catalog = loadBillingPricingCatalog()
  const subscription = await resolveEffectiveSubscriptionFromDb(db, accountId, now)
  const limit = catalog.plans[subscription.effectivePlanId].projectLimit
  if (limit === null) return
  const count = await countCountedProjects(db, accountId)
  if (count >= limit) {
    throw new ProjectLimitError(limit)
  }
}

export async function resolveAccountEntitlementsFromDb(
  db: BillingExecutor,
  accountId: string,
  options: {
    now?: Date
    catalog?: BillingPricingCatalog
  } = {},
): Promise<AccountEntitlements> {
  const now = options.now ?? new Date()
  const catalog = options.catalog ?? loadBillingPricingCatalog()
  const subscription = await resolveEffectiveSubscriptionFromDb(db, accountId, now)
  const plan = catalog.plans[subscription.effectivePlanId]

  return {
    subscription,
    planId: subscription.effectivePlanId,
    projectLimit: plan.projectLimit,
    features: plan.features,
    projectCountingPolicyVersion: PROJECT_COUNTING_POLICY.version,
    commercialPolicy: isCommercialEnforcementEnabled(ACTIVE_COMMERCIAL_USAGE_POLICY)
      ? 'configured'
      : 'unconfigured',
  }
}

export async function resolveAccountEntitlements(
  accountId: string,
  options: { now?: Date; catalog?: BillingPricingCatalog } = {},
): Promise<AccountEntitlements> {
  return resolveAccountEntitlementsFromDb(getDatabase(), accountId, options)
}
