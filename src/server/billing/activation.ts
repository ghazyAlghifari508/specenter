import '@tanstack/react-start/server-only'
import { eq, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { BillingPlanId } from '@/schemas/billing'
import { createServerLogger } from '@/server/logger'
import { addUtcMonths } from '@/features/billing/domain/usage-policy'
import {
  ensureSubscriptionRow,
  resolveEffectiveSubscription,
  type BillingExecutor,
} from './entitlements'

const log = createServerLogger({ name: 'billing-activation' })

export type PaymentOrderRow = typeof schema.paymentOrders.$inferSelect

export type ActivationOutcome =
  | { status: 'not-paid' }
  | { status: 'already-applied'; orderId: string }
  | { status: 'applied'; orderId: string; planId: BillingPlanId; periodEnd: Date }
  | {
      status: 'requires-review'
      orderId: string
      note: string
    }

interface PurchaseSnapshot {
  planId: BillingPlanId
  billingInterval: 'monthly' | 'yearly'
  amount: number
  currency: string
}

function parsePurchaseSnapshot(snapshot: Record<string, unknown>): PurchaseSnapshot | null {
  const planId = snapshot.planId
  const billingInterval = snapshot.billingInterval
  const amount = snapshot.amount
  const currency = snapshot.currency
  if (planId !== 'starter' && planId !== 'pro' && planId !== 'max') return null
  if (billingInterval !== 'monthly' && billingInterval !== 'yearly') return null
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) return null
  if (typeof currency !== 'string' || currency.length < 3) return null
  return { planId, billingInterval, amount, currency }
}

function addBillingInterval(start: Date, interval: 'monthly' | 'yearly'): Date {
  return new Date(addUtcMonths(start.toISOString(), interval === 'yearly' ? 12 : 1))
}

/**
 * Applies a verified paid order to the account subscription atomically.
 *
 * Lock order is documented and enforced: subscriptions first, payment order
 * second. Activation is idempotent per order (`activation_status`), so
 * duplicate notifications or concurrent workers can never extend a period or
 * grant allowance twice.
 *
 * Unresolved commercial transitions (changing plan while paid time remains)
 * are never decided silently: the verified payment is preserved and the order
 * is marked `requires-review`.
 */
export async function activateSubscriptionFromVerifiedPayment(
  tx: BillingExecutor,
  input: { order: PaymentOrderRow; now: Date },
): Promise<ActivationOutcome> {
  const { order, now } = input

  await ensureSubscriptionRow(tx, order.accountId)
  const [subscription] = await tx
    .select()
    .from(schema.subscriptions)
    .where(eq(schema.subscriptions.accountId, order.accountId))
    .limit(1)
    .for('update')
  if (!subscription) {
    throw new Error('Subscription activation failed: missing locked subscription')
  }

  const [lockedOrder] = await tx
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.id, order.id))
    .limit(1)
    .for('update')
  if (!lockedOrder) {
    throw new Error('Subscription activation failed: missing locked payment order')
  }

  if (lockedOrder.status !== 'paid') {
    return { status: 'not-paid' }
  }
  if (lockedOrder.activationStatus === 'applied') {
    return { status: 'already-applied', orderId: lockedOrder.id }
  }

  const snapshot = parsePurchaseSnapshot(lockedOrder.purchaseSnapshot)
  if (!snapshot) {
    await markRequiresReview(tx, lockedOrder.id, 'invalid-purchase-snapshot', now)
    return { status: 'requires-review', orderId: lockedOrder.id, note: 'invalid-purchase-snapshot' }
  }

  const effective = resolveEffectiveSubscription({ row: subscription, now })

  // A paid subscription with remaining time cannot be replaced by a different
  // plan without an approved proration/credit policy.
  if (effective.paidEntitlementActive && effective.planId !== snapshot.planId) {
    await markRequiresReview(tx, lockedOrder.id, 'plan-transition-policy-unresolved', now)
    log.warn(
      {
        orderId: lockedOrder.id,
        accountId: order.accountId,
        currentPlan: effective.planId,
        purchasedPlan: snapshot.planId,
      },
      'Verified payment cannot be applied automatically: plan transition policy unresolved',
    )
    return {
      status: 'requires-review',
      orderId: lockedOrder.id,
      note: 'plan-transition-policy-unresolved',
    }
  }

  if (effective.paidEntitlementActive && effective.scheduledPlanId !== null) {
    await markRequiresReview(tx, lockedOrder.id, 'scheduled-plan-change-conflict', now)
    return {
      status: 'requires-review',
      orderId: lockedOrder.id,
      note: 'scheduled-plan-change-conflict',
    }
  }

  const update = planActivationUpdate({
    effective,
    snapshot,
    orderId: lockedOrder.id,
    now,
  })

  await tx
    .update(schema.subscriptions)
    .set({
      ...update,
      revision: sql`${schema.subscriptions.revision} + 1`,
      updatedAt: now,
    })
    .where(eq(schema.subscriptions.accountId, order.accountId))

  await tx
    .update(schema.paymentOrders)
    .set({
      activationStatus: 'applied',
      activationNote: null,
      updatedAt: now,
    })
    .where(eq(schema.paymentOrders.id, lockedOrder.id))

  log.info(
    {
      orderId: lockedOrder.id,
      accountId: order.accountId,
      planId: snapshot.planId,
      interval: snapshot.billingInterval,
      periodEnd: update.periodEnd.toISOString(),
    },
    'Subscription activated from verified payment',
  )

  return {
    status: 'applied',
    orderId: lockedOrder.id,
    planId: snapshot.planId,
    periodEnd: update.periodEnd,
  }
}

interface ActivationUpdate {
  planId?: BillingPlanId
  status: 'active'
  billingInterval: 'monthly' | 'yearly'
  periodStart?: Date
  periodEnd: Date
  cancelAtPeriodEnd: boolean
  scheduledPlanId?: null
  sourcePaymentOrderId: string
}

function planActivationUpdate(input: {
  effective: ReturnType<typeof resolveEffectiveSubscription>
  snapshot: PurchaseSnapshot
  orderId: string
  now: Date
}): ActivationUpdate {
  const { effective, snapshot, orderId, now } = input
  if (!effective.paidEntitlementActive) {
    // Fresh start or renewal after expiry: the purchased period begins now.
    return {
      planId: snapshot.planId,
      status: 'active',
      billingInterval: snapshot.billingInterval,
      periodStart: now,
      periodEnd: addBillingInterval(now, snapshot.billingInterval),
      cancelAtPeriodEnd: false,
      scheduledPlanId: null,
      sourcePaymentOrderId: orderId,
    }
  }
  // Same plan while active: extension never loses remaining paid time.
  const base =
    effective.periodEnd && effective.periodEnd.getTime() > now.getTime() ? effective.periodEnd : now
  return {
    status: 'active',
    billingInterval: snapshot.billingInterval,
    periodEnd: addBillingInterval(base, snapshot.billingInterval),
    cancelAtPeriodEnd: false,
    sourcePaymentOrderId: orderId,
  }
}

async function markRequiresReview(
  tx: BillingExecutor,
  orderId: string,
  note: string,
  now: Date,
): Promise<void> {
  await tx
    .update(schema.paymentOrders)
    .set({ activationStatus: 'requires-review', activationNote: note, updatedAt: now })
    .where(eq(schema.paymentOrders.id, orderId))
}

/**
 * Bounded retry for a single verified paid order whose activation did not
 * commit. Reuses the exact activation transaction semantics of the recovery
 * reconciliation without scanning or touching other orders.
 */
export async function reconcilePaymentActivationForOrder(
  orderId: string,
): Promise<'applied' | 'requires-review' | 'skipped'> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(schema.paymentOrders)
      .where(eq(schema.paymentOrders.id, orderId))
      .limit(1)
    if (!order || order.status !== 'paid' || order.activationStatus !== 'pending') {
      return 'skipped'
    }
    const outcome = await activateSubscriptionFromVerifiedPayment(tx, { order, now: new Date() })
    return outcome.status === 'applied' ? 'applied' : 'requires-review'
  })
}

/**
 * Bounded retry for verified paid orders whose activation did not commit
 * (process exit between the payment-state commit and activation). Runs in the
 * existing recovery cycle.
 */
export async function reconcilePendingPaymentActivations(
  limit = 10,
): Promise<{ scanned: number; applied: number; requiresReview: number; errors: number }> {
  const db = getDatabase()
  const rows = await db
    .select({ id: schema.paymentOrders.id })
    .from(schema.paymentOrders)
    .where(
      sql`${schema.paymentOrders.status} = 'paid' and ${schema.paymentOrders.activationStatus} = 'pending'`,
    )
    .limit(limit)
  let applied = 0
  let requiresReview = 0
  let errors = 0
  for (const row of rows) {
    try {
      const result = await db.transaction(async (tx) => {
        const [order] = await tx
          .select()
          .from(schema.paymentOrders)
          .where(eq(schema.paymentOrders.id, row.id))
          .limit(1)
        if (!order) return null
        return activateSubscriptionFromVerifiedPayment(tx, { order, now: new Date() })
      })
      if (result?.status === 'applied') applied += 1
      if (result?.status === 'requires-review') requiresReview += 1
    } catch (error) {
      errors += 1
      log.error(
        { orderId: row.id, errorType: error instanceof Error ? error.name : 'unknown' },
        'Payment activation reconciliation failed',
      )
    }
  }
  return { scanned: rows.length, applied, requiresReview, errors }
}
