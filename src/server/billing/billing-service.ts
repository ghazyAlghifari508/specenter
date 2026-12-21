import '@tanstack/react-start/server-only'
import { and, desc, eq, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  BillingPlanIdSchema,
  type BillingFailureReason,
  type BillingRecordResult,
  type BillingSummary,
  type CheckoutAvailability,
  type PaymentHistoryItem,
  type BillingPlanId,
} from '@/schemas/billing'
import { summarizeAccountUsage } from '@/server/ai/operations-store'
import { loadMidtransSettings, type MidtransSettings } from '@/server/payment/midtrans'
import { ACTIVE_COMMERCIAL_USAGE_POLICY } from './commercial-policy'
import {
  ensureSubscriptionRow,
  materializeExpiredSubscription,
  resolveEffectiveSubscription,
  type BillingExecutor,
} from './entitlements'
import { loadBillingPricingCatalog, type BillingPricingCatalog } from './pricing-catalog'
import { getCommercialUsageSummary } from './usage-accounting'

const PAYMENT_HISTORY_LIMIT = 50

export interface BillingServiceDependencies {
  catalog?: BillingPricingCatalog
  midtrans?: MidtransSettings | null
  now?: () => Date
}

export function toPaymentHistoryItem(
  order: typeof schema.paymentOrders.$inferSelect,
): PaymentHistoryItem {
  const planId = BillingPlanIdSchema.safeParse(order.planId)
  if (!planId.success) {
    throw new Error('Persisted payment order contains an invalid plan identity')
  }
  return {
    id: order.id,
    planId: planId.data,
    billingInterval: order.billingInterval,
    purpose: order.purpose === 'upgrade' || order.purpose === 'renew' ? order.purpose : 'subscribe',
    amount: order.amount,
    currency: order.currency,
    status: order.status,
    activationStatus: order.activationStatus,
    providerOrderId: order.providerOrderId,
    createdAt: order.createdAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
  }
}

export async function listPaymentHistoryForAccount(
  accountId: string,
  limit = PAYMENT_HISTORY_LIMIT,
): Promise<PaymentHistoryItem[]> {
  const rows = await getDatabase()
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.accountId, accountId))
    .orderBy(desc(schema.paymentOrders.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100))
  return rows.map(toPaymentHistoryItem)
}

function resolveCheckoutAvailability(input: {
  catalog: BillingPricingCatalog
  midtrans: MidtransSettings | null
}): CheckoutAvailability {
  const { catalog, midtrans } = input
  const plans = {} as CheckoutAvailability['plans']
  for (const planId of ['free', 'starter', 'pro', 'max'] as const) {
    plans[planId] = {
      monthly: catalog.plans[planId].checkout.monthly !== null,
      yearly: catalog.plans[planId].checkout.yearly !== null,
    }
  }
  const anyPaidConfigured = (['starter', 'pro', 'max'] as const).some(
    (planId) => plans[planId].monthly || plans[planId].yearly,
  )
  return {
    available: midtrans !== null && anyPaidConfigured,
    currency: catalog.currency,
    // The Snap client key is public checkout configuration, never a secret.
    clientKey: midtrans ? midtrans.clientKey : null,
    isProduction: midtrans ? midtrans.isProduction : false,
    plans,
  }
}

/**
 * Canonical billing dashboard read. Every value is account-scoped and
 * server-authoritative; browser-local prototype billing is never consulted.
 */
export async function getBillingSummaryForAccount(
  accountId: string,
  deps: BillingServiceDependencies = {},
): Promise<BillingSummary> {
  const now = deps.now?.() ?? new Date()
  const catalog = deps.catalog ?? loadBillingPricingCatalog()
  const midtrans = deps.midtrans !== undefined ? deps.midtrans : loadMidtransSettings()
  const db = getDatabase()

  const storedRow = await db.transaction(async (tx) => {
    const row = await ensureSubscriptionRow(tx, accountId)
    const effective = resolveEffectiveSubscription({ row, now })
    if (
      effective.status === 'expired' &&
      (row.status === 'active' || row.status === 'ending') &&
      row.periodEnd
    ) {
      await materializeExpiredSubscription(tx, {
        accountId,
        expectedPeriodEnd: row.periodEnd,
        now,
      })
    }
    return row
  })

  const effective = resolveEffectiveSubscription({ row: storedRow, now })
  const providerUsage = await summarizeAccountUsage(accountId)
  const [usage, paymentHistory] = await Promise.all([
    getCommercialUsageSummary({ accountId, subscription: effective, now }),
    listPaymentHistoryForAccount(accountId),
  ])

  return {
    subscription: {
      planId: effective.planId,
      effectivePlanId: effective.effectivePlanId,
      status: effective.status,
      billingInterval: effective.billingInterval,
      periodStart: effective.periodStart ? effective.periodStart.toISOString() : null,
      periodEnd: effective.periodEnd ? effective.periodEnd.toISOString() : null,
      cancelAtPeriodEnd: effective.cancelAtPeriodEnd,
      scheduledPlanId: effective.scheduledPlanId,
      revision: effective.revision,
      paidEntitlementActive: effective.paidEntitlementActive,
    },
    usage,
    providerUsage,
    paymentHistory,
    checkout: resolveCheckoutAvailability({ catalog, midtrans }),
    commercialPolicy: ACTIVE_COMMERCIAL_USAGE_POLICY.enabled ? 'configured' : 'unconfigured',
    // Only manual renewal through a verified checkout is supported.
    renewalPolicy: 'manual',
    generatedAt: now.toISOString(),
  }
}

function mutationFailure(reason: BillingFailureReason): BillingRecordResult {
  return { ok: false, reason }
}

async function withLockedSubscription(
  accountId: string,
  expectedRevision: number,
  mutate: (tx: BillingExecutor, row: typeof schema.subscriptions.$inferSelect) => Promise<
    | { ok: true }
    | { ok: false; reason: BillingFailureReason }
    | 'no-change'
  >,
): Promise<BillingRecordResult> {
  const db = getDatabase()
  const result = await db.transaction(async (tx) => {
    await ensureSubscriptionRow(tx, accountId)
    const [row] = await tx
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.accountId, accountId))
      .limit(1)
      .for('update')
    if (!row) return { ok: false as const, reason: 'not-found' as const }
    if (row.revision !== expectedRevision) return { ok: false as const, reason: 'stale' as const }
    return mutate(tx, row)
  })
  if (result === 'no-change') return mutationFailure('invalid')
  if (!result.ok) return mutationFailure(result.reason)
  // Read the canonical summary only after the transaction committed.
  return readSummaryAfterMutation(accountId)
}

async function readSummaryAfterMutation(accountId: string): Promise<BillingRecordResult> {
  const summary = await getBillingSummaryForAccount(accountId)
  return { ok: true, summary }
}

export async function cancelSubscriptionForAccount(
  accountId: string,
  expectedRevision: number,
): Promise<BillingRecordResult> {
  const now = new Date()
  const result = await withLockedSubscription(accountId, expectedRevision, async (tx, row) => {
    const effective = resolveEffectiveSubscription({ row, now })
    if (!effective.paidEntitlementActive || effective.status === 'ending') return 'no-change'
    const [updated] = await tx
      .update(schema.subscriptions)
      .set({
        status: 'ending',
        cancelAtPeriodEnd: true,
        scheduledPlanId: null,
        revision: sql`${schema.subscriptions.revision} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.subscriptions.accountId, accountId),
          eq(schema.subscriptions.revision, expectedRevision),
        ),
      )
      .returning({ id: schema.subscriptions.id })
    if (!updated) return { ok: false as const, reason: 'stale' as const }
    return { ok: true as const }
  })
  return result
}

export async function resumeSubscriptionForAccount(
  accountId: string,
  expectedRevision: number,
): Promise<BillingRecordResult> {
  const now = new Date()
  return withLockedSubscription(accountId, expectedRevision, async (tx, row) => {
    const effective = resolveEffectiveSubscription({ row, now })
    if (effective.status !== 'ending' || !effective.periodEnd) return 'no-change'
    if (effective.periodEnd.getTime() <= now.getTime()) return 'no-change'
    const [updated] = await tx
      .update(schema.subscriptions)
      .set({
        status: 'active',
        cancelAtPeriodEnd: false,
        revision: sql`${schema.subscriptions.revision} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.subscriptions.accountId, accountId),
          eq(schema.subscriptions.revision, expectedRevision),
        ),
      )
      .returning({ id: schema.subscriptions.id })
    if (!updated) return { ok: false as const, reason: 'stale' as const }
    return { ok: true as const }
  })
}

const PLAN_RANK: Record<BillingPlanId, number> = { free: 0, starter: 1, pro: 2, max: 3 }

/**
 * Schedules a downgrade for the next paid period. Executing the scheduled
 * change requires the unresolved renewal policy (UD09); it is displayed and
 * preserved, never applied as an automatic renewal.
 */
export async function schedulePlanChangeForAccount(
  accountId: string,
  targetPlanId: BillingPlanId,
  expectedRevision: number,
): Promise<BillingRecordResult> {
  const now = new Date()
  return withLockedSubscription(accountId, expectedRevision, async (tx, row) => {
    const effective = resolveEffectiveSubscription({ row, now })
    if (
      !effective.paidEntitlementActive ||
      effective.status !== 'active' ||
      effective.scheduledPlanId !== null ||
      PLAN_RANK[targetPlanId] >= PLAN_RANK[effective.planId]
    ) {
      return 'no-change'
    }
    const [updated] = await tx
      .update(schema.subscriptions)
      .set({
        scheduledPlanId: targetPlanId,
        cancelAtPeriodEnd: false,
        revision: sql`${schema.subscriptions.revision} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.subscriptions.accountId, accountId),
          eq(schema.subscriptions.revision, expectedRevision),
        ),
      )
      .returning({ id: schema.subscriptions.id })
    if (!updated) return { ok: false as const, reason: 'stale' as const }
    return { ok: true as const }
  })
}
