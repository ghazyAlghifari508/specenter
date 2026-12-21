import '@tanstack/react-start/server-only'
import { and, eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  BillingIntervalSchema,
  BillingPlanIdSchema,
  CreateCheckoutInputSchema,
  type CheckoutOrderResult,
  type CheckoutOrderView,
  type CreateCheckoutInput,
} from '@/schemas/billing'
import { createServerLogger } from '@/server/logger'
import {
  MidtransProviderError,
  createSnapTransaction,
  fetchProviderTransactionStatus,
  loadMidtransSettings,
  type MidtransSettings,
  type ProviderTransactionStatus,
  type SnapTransactionInput,
} from '@/server/payment/midtrans'
import { resolveEffectiveSubscriptionFromDb } from './entitlements'
import {
  loadBillingPricingCatalog,
  type BillingPricingCatalog,
  type CheckoutPrice,
} from './pricing-catalog'

const log = createServerLogger({ name: 'billing-checkout' })

export type PaymentOrderRow = typeof schema.paymentOrders.$inferSelect

const PLAN_RANK: Record<string, number> = { free: 0, starter: 1, pro: 2, max: 3 }
const CHECKOUT_EXPIRY_HOURS = 24

export interface CheckoutDependencies {
  catalog?: BillingPricingCatalog
  midtrans?: MidtransSettings | null
  now?: () => Date
  createSnap?: (
    input: SnapTransactionInput,
    settings: MidtransSettings,
  ) => Promise<{ token: string; redirectUrl: string }>
  statusLookup?: (
    orderId: string,
    settings: MidtransSettings,
  ) => Promise<ProviderTransactionStatus | null>
}

export function toCheckoutOrderView(order: PaymentOrderRow): CheckoutOrderView {
  const planId = BillingPlanIdSchema.safeParse(order.planId)
  const interval = BillingIntervalSchema.safeParse(order.billingInterval)
  if (!planId.success || !interval.success) {
    throw new Error('Persisted payment order contains an invalid plan identity')
  }
  return {
    orderId: order.id,
    providerOrderId: order.providerOrderId,
    planId: planId.data,
    billingInterval: interval.data,
    amount: order.amount,
    currency: order.currency,
    status: order.status,
    snapToken: order.snapToken,
    redirectUrl: order.snapRedirectUrl,
    expiresAt: order.expiresAt ? order.expiresAt.toISOString() : null,
  }
}

function generateProviderOrderId(): string {
  // Stable, unique and within Midtrans' 50-character alphanumeric id limit.
  return `spc-${globalThis.crypto.randomUUID().replaceAll('-', '')}`
}

/**
 * Creates (or idempotently reuses) a payment order and its Snap transaction.
 *
 * Only the intended purchase (plan, interval, idempotency key) comes from the
 * client. Account ownership, price, currency, eligibility and purpose are all
 * resolved server-side from canonical state and configuration.
 */
export async function createCheckoutOrderForAccount(
  accountId: string,
  rawInput: CreateCheckoutInput,
  deps: CheckoutDependencies = {},
): Promise<CheckoutOrderResult> {
  const parsed = CreateCheckoutInputSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }
  const input = parsed.data
  const now = deps.now?.() ?? new Date()
  const catalog = deps.catalog ?? loadBillingPricingCatalog()

  const plan = catalog.plans[input.planId]
  if (input.planId === 'free') {
    return { ok: false, reason: 'free-plan' }
  }
  const price: CheckoutPrice | null =
    input.billingInterval === 'yearly' ? plan.checkout.yearly : plan.checkout.monthly
  if (!price) {
    return { ok: false, reason: 'unconfigured-pricing' }
  }
  if (price.currency !== catalog.currency) {
    return { ok: false, reason: 'unsupported-currency' }
  }

  const db = getDatabase()
  const subscription = await resolveEffectiveSubscriptionFromDb(db, accountId, now)

  const currentRank = PLAN_RANK[subscription.effectivePlanId] ?? 0
  const targetRank = PLAN_RANK[input.planId] ?? 0
  const isRenewal = subscription.paidEntitlementActive && subscription.planId === input.planId
  if (subscription.paidEntitlementActive && subscription.scheduledPlanId !== null) {
    return { ok: false, reason: 'invalid-transition' }
  }
  if (subscription.paidEntitlementActive && !isRenewal && targetRank < currentRank) {
    return { ok: false, reason: 'invalid-transition' }
  }

  const purpose: 'subscribe' | 'upgrade' | 'renew' = isRenewal
    ? 'renew'
    : subscription.paidEntitlementActive
      ? 'upgrade'
      : 'subscribe'

  const [existing] = await db
    .select()
    .from(schema.paymentOrders)
    .where(
      and(
        eq(schema.paymentOrders.accountId, accountId),
        eq(schema.paymentOrders.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1)

  const midtrans = deps.midtrans !== undefined ? deps.midtrans : loadMidtransSettings()

  if (existing) {
    if (existing.planId !== input.planId || existing.billingInterval !== input.billingInterval) {
      return { ok: false, reason: 'conflict' }
    }
    return {
      ok: true,
      order: toCheckoutOrderView(existing),
      snap:
        existing.snapToken && midtrans
          ? { clientKey: midtrans.clientKey, isProduction: midtrans.isProduction }
          : null,
    }
  }

  const orderId = globalThis.crypto.randomUUID()
  const providerOrderId = generateProviderOrderId()
  const purchaseSnapshot = {
    planId: input.planId,
    billingInterval: input.billingInterval,
    amount: price.amount,
    currency: price.currency,
    pricingConfigurationVersion: catalog.configurationVersion,
    projectLimit: plan.projectLimit,
    renewalPolicy: 'manual',
  }

  const [created] = await db
    .insert(schema.paymentOrders)
    .values({
      id: orderId,
      accountId,
      planId: input.planId,
      billingInterval: input.billingInterval,
      purpose,
      amount: price.amount,
      currency: price.currency,
      provider: 'midtrans',
      providerOrderId,
      status: 'created',
      idempotencyKey: input.idempotencyKey,
      purchaseSnapshot,
      expiresAt: new Date(now.getTime() + CHECKOUT_EXPIRY_HOURS * 60 * 60 * 1000),
    })
    .onConflictDoNothing({
      target: [schema.paymentOrders.accountId, schema.paymentOrders.idempotencyKey],
    })
    .returning()

  if (!created) {
    // Concurrent duplicate: return the winner's order, never a second payable one.
    const [winner] = await db
      .select()
      .from(schema.paymentOrders)
      .where(
        and(
          eq(schema.paymentOrders.accountId, accountId),
          eq(schema.paymentOrders.idempotencyKey, input.idempotencyKey),
        ),
      )
      .limit(1)
    if (!winner) return { ok: false, reason: 'unavailable' }
    if (winner.planId !== input.planId || winner.billingInterval !== input.billingInterval) {
      return { ok: false, reason: 'conflict' }
    }
    return {
      ok: true,
      order: toCheckoutOrderView(winner),
      snap: winner.snapToken
        ? {
            clientKey: midtrans?.clientKey ?? '',
            isProduction: midtrans?.isProduction ?? false,
          }
        : null,
    }
  }

  if (!midtrans) {
    log.warn({ orderId }, 'Checkout created without payment provider configuration')
    return { ok: false, reason: 'provider-unavailable' }
  }

  // Provider call happens outside any database transaction (bounded wait).
  try {
    const createSnap = deps.createSnap ?? createSnapTransaction
    const snap = await createSnap(
      {
        orderId: providerOrderId,
        grossAmount: price.amount,
        currency: price.currency,
        planName: plan.displayName,
      },
      midtrans,
    )
    const [updated] = await db
      .update(schema.paymentOrders)
      .set({
        snapToken: snap.token,
        snapRedirectUrl: snap.redirectUrl,
        status: 'pending',
        checkoutError: null,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.paymentOrders.id, orderId), eq(schema.paymentOrders.status, 'created')))
      .returning()
    if (!updated) {
      return { ok: false, reason: 'unavailable' }
    }
    return {
      ok: true,
      order: toCheckoutOrderView(updated),
      snap: { clientKey: midtrans.clientKey, isProduction: midtrans.isProduction },
    }
  } catch (error) {
    const reason: 'provider-unavailable' | 'ambiguous-provider-outcome' =
      error instanceof MidtransProviderError && error.reason === 'ambiguous'
        ? 'ambiguous-provider-outcome'
        : 'provider-unavailable'
    await db
      .update(schema.paymentOrders)
      .set({ checkoutError: reason, updatedAt: new Date() })
      .where(eq(schema.paymentOrders.id, orderId))
      .catch(() => undefined)
    log.error(
      { orderId, providerOrderId, reason },
      'Snap transaction creation failed; order preserved for reconciliation',
    )
    return { ok: false, reason }
  }
}

/**
 * Resumes an existing order without creating a second payable transaction.
 * Provider status is the authority; a missing token is never replaced with a
 * fabricated one.
 */
export async function resumeCheckoutOrder(
  accountId: string,
  orderId: string,
  deps: CheckoutDependencies = {},
): Promise<CheckoutOrderResult> {
  const db = getDatabase()
  const [order] = await db
    .select()
    .from(schema.paymentOrders)
    .where(and(eq(schema.paymentOrders.id, orderId), eq(schema.paymentOrders.accountId, accountId)))
    .limit(1)
  if (!order) return { ok: false, reason: 'not-found' }
  if (order.snapToken) {
    const midtrans = deps.midtrans !== undefined ? deps.midtrans : loadMidtransSettings()
    return {
      ok: true,
      order: toCheckoutOrderView(order),
      snap: midtrans
        ? { clientKey: midtrans.clientKey, isProduction: midtrans.isProduction }
        : null,
    }
  }

  const midtrans = deps.midtrans !== undefined ? deps.midtrans : loadMidtransSettings()
  if (!midtrans) return { ok: false, reason: 'provider-unavailable' }
  const lookup = deps.statusLookup ?? fetchProviderTransactionStatus
  try {
    const providerStatus = await lookup(order.providerOrderId, midtrans)
    if (providerStatus) {
      // A provider transaction exists but its Snap token cannot be recovered
      // through supported behavior. Report the pending condition honestly.
      return { ok: true, order: toCheckoutOrderView(order), snap: null }
    }
  } catch (error) {
    if (error instanceof MidtransProviderError && error.reason !== 'rejected') {
      return { ok: false, reason: 'provider-unavailable' }
    }
  }

  try {
    const snap = await (deps.createSnap ?? createSnapTransaction)(
      {
        orderId: order.providerOrderId,
        grossAmount: order.amount,
        currency: order.currency,
        planName: order.planId,
      },
      midtrans,
    )
    const [updated] = await db
      .update(schema.paymentOrders)
      .set({
        snapToken: snap.token,
        snapRedirectUrl: snap.redirectUrl,
        status: 'pending',
        checkoutError: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.paymentOrders.id, order.id))
      .returning()
    if (!updated) return { ok: false, reason: 'unavailable' }
    return {
      ok: true,
      order: toCheckoutOrderView(updated),
      snap: { clientKey: midtrans.clientKey, isProduction: midtrans.isProduction },
    }
  } catch (error) {
    const reason =
      error instanceof MidtransProviderError && error.reason === 'ambiguous'
        ? 'ambiguous-provider-outcome'
        : 'provider-unavailable'
    return { ok: false, reason }
  }
}
