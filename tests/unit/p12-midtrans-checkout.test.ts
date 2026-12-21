// @vitest-environment node
/**
 * P12 Midtrans checkout creation against real PostgreSQL with deterministic
 * provider doubles. Every amount used here is an isolated sandbox fixture, not
 * approved production pricing.
 */
import { afterAll, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { createCheckoutOrderForAccount, resumeCheckoutOrder } from '@/server/billing/checkout'
import { loadBillingPricingCatalog } from '@/server/billing/pricing-catalog'
import {
  MidtransProviderError,
  type MidtransSettings,
  type ProviderTransactionStatus,
} from '@/server/payment/midtrans'
import {
  getPaymentStatusForAccount,
  syncPaymentOrderFromProvider,
} from '@/server/billing/payment-status'
import {
  activePeriod,
  cleanupP12Actors,
  createP12Actor,
  readSubscription,
  seedSubscription,
} from './p12-fixtures'
import type { ProjectIntegrationActor } from './project-integration-helpers'
const HAS_DATABASE = !!process.env.DATABASE_URL
const createdActors: ProjectIntegrationActor[] = []

const SETTINGS: MidtransSettings = {
  serverKey: 'p12-test-server-key',
  clientKey: 'p12-test-client-key',
  isProduction: false,
}

const CATALOG = loadBillingPricingCatalog({
  MIDTRANS_PRICE_STARTER_MONTHLY_IDR: '5000',
  MIDTRANS_PRICE_PRO_MONTHLY_IDR: '20000',
  MIDTRANS_PRICE_PRO_YEARLY_IDR: '200000',
})

async function newActor(label: string): Promise<ProjectIntegrationActor> {
  const actor = await createP12Actor(label)
  createdActors.push(actor)
  return actor
}

function snapDouble(token = 'snap-token-test') {
  return vi.fn(async () => ({ token, redirectUrl: 'https://example.test/snap' }))
}

async function readOrder(orderId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.id, orderId))
    .limit(1)
  return row ?? null
}

function settlement(orderId: string, grossAmount = '20000.00'): ProviderTransactionStatus {
  return {
    order_id: orderId,
    status_code: '200',
    gross_amount: grossAmount,
    transaction_status: 'settlement',
    transaction_id: `tx-${orderId}`,
    payment_type: 'qris',
  }
}

describe.runIf(HAS_DATABASE)('P12 Midtrans checkout', () => {
  it('creates an owned order with the authoritative server amount and immutable snapshot', async () => {
    const actor = await newActor('checkout-create')
    const createSnap = snapDouble()
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-1' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.order.amount).toBe(20000)
    expect(result.order.currency).toBe('IDR')
    expect(result.snap).toEqual({ clientKey: SETTINGS.clientKey, isProduction: false })

    const order = await readOrder(result.order.orderId)
    expect(order?.accountId).toBe(actor.accountId)
    expect(order?.status).toBe('pending')
    expect(order?.purchaseSnapshot).toMatchObject({
      planId: 'pro',
      billingInterval: 'monthly',
      amount: 20000,
      currency: 'IDR',
    })

    // A later catalog change never rewrites the existing order snapshot.
    const changed = loadBillingPricingCatalog({
      MIDTRANS_PRICE_PRO_MONTHLY_IDR: '99999',
    })
    expect(changed.plans.pro.checkout.monthly?.amount).toBe(99999)
    expect((await readOrder(result.order.orderId))?.amount).toBe(20000)
  })

  it('is idempotent for the same idempotency key', async () => {
    const actor = await newActor('checkout-idempotent')
    const createSnap = snapDouble()
    const first = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-2' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap },
    )
    const second = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-2' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap },
    )
    expect(first.ok && second.ok).toBe(true)
    if (first.ok && second.ok) {
      expect(second.order.orderId).toBe(first.order.orderId)
    }
    expect(createSnap).toHaveBeenCalledTimes(1)

    const conflicting = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'starter', billingInterval: 'monthly', idempotencyKey: 'checkout-key-2' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap },
    )
    expect(conflicting).toEqual({ ok: false, reason: 'conflict' })
  })

  it('handles concurrent duplicate checkout requests without a second payable order', async () => {
    const actor = await newActor('checkout-concurrent')
    const createSnap = snapDouble()
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        createCheckoutOrderForAccount(
          actor.accountId,
          { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-3' },
          { catalog: CATALOG, midtrans: SETTINGS, createSnap },
        ),
      ),
    )
    const orderIds = new Set(results.flatMap((result) => (result.ok ? [result.order.orderId] : [])))
    expect(orderIds.size).toBe(1)
    expect(createSnap).toHaveBeenCalledTimes(1)

    const orders = await getDatabase()
      .select()
      .from(schema.paymentOrders)
      .where(eq(schema.paymentOrders.accountId, actor.accountId))
    expect(orders).toHaveLength(1)
  })

  it('rejects forged client amounts and invalid plans', async () => {
    const actor = await newActor('checkout-forged')
    const forged = await createCheckoutOrderForAccount(
      actor.accountId,
      {
        planId: 'pro',
        billingInterval: 'monthly',
        idempotencyKey: 'checkout-key-4',
        amount: 1,
      } as unknown as { planId: 'pro'; billingInterval: 'monthly'; idempotencyKey: string },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    expect(forged).toEqual({ ok: false, reason: 'invalid' })

    const invalidPlan = await createCheckoutOrderForAccount(
      actor.accountId,
      {
        planId: 'enterprise' as 'pro',
        billingInterval: 'monthly',
        idempotencyKey: 'checkout-key-5',
      },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    expect(invalidPlan).toEqual({ ok: false, reason: 'invalid' })
  })

  it('rejects unconfigured prices, free checkout, and unsupported currency configuration', async () => {
    const actor = await newActor('checkout-unconfigured')
    const emptyCatalog = loadBillingPricingCatalog({})
    const unconfigured = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-6' },
      { catalog: emptyCatalog, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    expect(unconfigured).toEqual({ ok: false, reason: 'unconfigured-pricing' })

    const free = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'free', billingInterval: 'monthly', idempotencyKey: 'checkout-key-7' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    expect(free).toEqual({ ok: false, reason: 'free-plan' })

    expect(() =>
      loadBillingPricingCatalog({
        MIDTRANS_CURRENCY: 'EUR',
        MIDTRANS_PRICE_PRO_MONTHLY_IDR: '20000',
      }),
    ).toThrow(/Unsupported checkout currency/)
  })

  it('rejects a downgrade while paid time remains', async () => {
    const actor = await newActor('checkout-downgrade')
    const period = activePeriod()
    await seedSubscription({
      accountId: actor.accountId,
      planId: 'pro',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'starter', billingInterval: 'monthly', idempotencyKey: 'checkout-key-8' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    expect(result).toEqual({ ok: false, reason: 'invalid-transition' })
  })

  it('never activates a subscription from checkout alone', async () => {
    const actor = await newActor('checkout-no-activation')
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-9' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    expect(result.ok).toBe(true)
    const subscription = await readSubscription(actor.accountId)
    expect(subscription?.planId).toBe('free')
    expect(subscription?.status).toBe('free')
  })

  it('keeps the order after a provider failure and reports it honestly', async () => {
    const actor = await newActor('checkout-provider-failure')
    const createSnap = vi.fn(async () => {
      throw new MidtransProviderError('unavailable', 'down')
    })
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-10' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap },
    )
    expect(result).toEqual({ ok: false, reason: 'provider-unavailable' })
    const [order] = await getDatabase()
      .select()
      .from(schema.paymentOrders)
      .where(eq(schema.paymentOrders.accountId, actor.accountId))
    expect(order?.status).toBe('created')
    expect(order?.checkoutError).toBe('provider-unavailable')
  })

  it('distinguishes an ambiguous provider outcome', async () => {
    const actor = await newActor('checkout-ambiguous')
    const createSnap = vi.fn(async () => {
      throw new MidtransProviderError('ambiguous', 'timeout')
    })
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-11' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap },
    )
    expect(result).toEqual({ ok: false, reason: 'ambiguous-provider-outcome' })
  })

  it('scopes payment reads to the owning account', async () => {
    const owner = await newActor('checkout-owner')
    const other = await newActor('checkout-other')
    const result = await createCheckoutOrderForAccount(
      owner.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-12' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    if (!result.ok) throw new Error('expected order')
    expect(await getPaymentStatusForAccount(other.accountId, result.order.orderId)).toEqual({
      ok: false,
      reason: 'not-found',
    })
    expect(await getPaymentStatusForAccount(owner.accountId, result.order.orderId)).toMatchObject({
      ok: true,
      order: { orderId: result.order.orderId },
    })
  })

  it('keeps a pending provider status pending and activates on verified settlement', async () => {
    const actor = await newActor('checkout-status-sync')
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-13' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap: snapDouble() },
    )
    if (!result.ok) throw new Error('expected order')

    const pending = await syncPaymentOrderFromProvider(actor.accountId, result.order.orderId, {
      midtrans: SETTINGS,
      statusLookup: async (orderId) => ({
        order_id: orderId,
        status_code: '201',
        gross_amount: '20000.00',
        transaction_status: 'pending',
        transaction_id: `tx-${orderId}`,
      }),
    })
    expect(pending.ok && pending.order.status).toBe('pending')
    expect((await readSubscription(actor.accountId))?.planId).toBe('free')

    // Rate limit: an immediate retry does not call the provider again.
    const lookup = vi.fn(async (orderId: string) => settlement(orderId))
    await syncPaymentOrderFromProvider(actor.accountId, result.order.orderId, {
      midtrans: SETTINGS,
      statusLookup: lookup,
    })
    expect(lookup).not.toHaveBeenCalled()

    const later = new Date(Date.now() + 30_000)
    const settled = await syncPaymentOrderFromProvider(actor.accountId, result.order.orderId, {
      midtrans: SETTINGS,
      statusLookup: lookup,
      now: () => later,
    })
    expect(settled.ok && settled.order.status).toBe('paid')
    expect(settled.ok && settled.subscription.planId).toBe('pro')
    const subscription = await readSubscription(actor.accountId)
    expect(subscription?.status).toBe('active')
    expect(subscription?.periodEnd?.getTime()).toBeGreaterThan(Date.now())
  })

  it('resumes an existing order without creating a second payable transaction', async () => {
    const actor = await newActor('checkout-resume')
    const createSnap = snapDouble()
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: 'checkout-key-14' },
      { catalog: CATALOG, midtrans: SETTINGS, createSnap },
    )
    if (!result.ok) throw new Error('expected order')
    const resumed = await resumeCheckoutOrder(actor.accountId, result.order.orderId, {
      midtrans: SETTINGS,
      createSnap,
    })
    expect(resumed.ok).toBe(true)
    if (resumed.ok) {
      expect(resumed.order.orderId).toBe(result.order.orderId)
      expect(resumed.snap?.clientKey).toBe(SETTINGS.clientKey)
    }
    expect(createSnap).toHaveBeenCalledTimes(1)
  })
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP12Actors(createdActors)
  }
})
