// @vitest-environment node
/**
 * P12 payment notification verification, idempotency and atomic subscription
 * activation against real PostgreSQL. Signature verification uses the real
 * implementation with an isolated test Server Key.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { listPaymentHistoryForAccount } from '@/server/billing/billing-service'
import { createCheckoutOrderForAccount } from '@/server/billing/checkout'
import { processMidtransNotification } from '@/server/billing/notifications'
import { loadBillingPricingCatalog } from '@/server/billing/pricing-catalog'
import type { MidtransSettings, ProviderTransactionStatus } from '@/server/payment/midtrans'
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

const SERVER_KEY = 'p12-notification-server-key'
const SETTINGS: MidtransSettings = {
  serverKey: SERVER_KEY,
  clientKey: 'p12-test-client-key',
  isProduction: false,
}
const CATALOG = loadBillingPricingCatalog({ MIDTRANS_PRICE_PRO_MONTHLY_IDR: '20000' })

async function newActor(label: string): Promise<ProjectIntegrationActor> {
  const actor = await createP12Actor(label)
  createdActors.push(actor)
  return actor
}

let transactionSequence = 0

function notification(input: {
  providerOrderId: string
  grossAmount?: string
  transactionStatus: string
  statusCode?: string
  fraudStatus?: string
  transactionId?: string
  serverKey?: string
}) {
  const statusCode = input.statusCode ?? '200'
  const grossAmount = input.grossAmount ?? '20000.00'
  transactionSequence += 1
  const transactionId = input.transactionId ?? `txn-${transactionSequence}`
  const signature = createHash('sha512')
    .update(`${input.providerOrderId}${statusCode}${grossAmount}${input.serverKey ?? SERVER_KEY}`)
    .digest('hex')
  return {
    order_id: input.providerOrderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: signature,
    transaction_status: input.transactionStatus,
    transaction_id: transactionId,
    payment_type: 'qris',
    ...(input.fraudStatus ? { fraud_status: input.fraudStatus } : {}),
  }
}

function providerFrom(payload: {
  order_id: string
  status_code: string
  gross_amount: string
  transaction_status: string
  transaction_id?: string
  fraud_status?: string
}): ProviderTransactionStatus {
  return {
    order_id: payload.order_id,
    status_code: payload.status_code,
    gross_amount: payload.gross_amount,
    transaction_status: payload.transaction_status,
    transaction_id: payload.transaction_id,
    payment_type: 'qris',
    ...(payload.fraud_status ? { fraud_status: payload.fraud_status } : {}),
  }
}

async function createOrder(actor: ProjectIntegrationActor) {
  const result = await createCheckoutOrderForAccount(
    actor.accountId,
    {
      planId: 'pro',
      billingInterval: 'monthly',
      idempotencyKey: `notify-${globalThis.crypto.randomUUID()}`,
    },
    {
      catalog: CATALOG,
      midtrans: SETTINGS,
      createSnap: async () => ({ token: 'snap-token', redirectUrl: 'https://example.test' }),
    },
  )
  if (!result.ok) throw new Error('expected order')
  return result.order
}

async function readOrder(orderId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.id, orderId))
    .limit(1)
  return row ?? null
}

describe.runIf(HAS_DATABASE)('P12 payment notifications and activation', () => {
  it('rejects malformed payloads and invalid signatures', async () => {
    const malformed = await processMidtransNotification(
      { order_id: 'x' },
      { serverKey: SERVER_KEY, statusLookup: async () => null },
    )
    expect(malformed).toEqual({ httpStatus: 400, outcome: 'invalid-payload' })

    const invalid = await processMidtransNotification(
      notification({ providerOrderId: 'spc-unknown', transactionStatus: 'settlement' }),
      { serverKey: 'a-different-key', statusLookup: async () => null },
    )
    expect(invalid).toEqual({ httpStatus: 401, outcome: 'invalid-signature' })
  })

  it('acknowledges an unknown order without activating anything', async () => {
    const payload = notification({
      providerOrderId: 'spc-does-not-exist',
      transactionStatus: 'settlement',
    })
    const result = await processMidtransNotification(payload, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(payload),
    })
    expect(result).toEqual({ httpStatus: 200, outcome: 'unknown-order' })
  })

  it('quarantines an amount mismatch even with a valid signature', async () => {
    const actor = await newActor('notify-mismatch')
    const order = await createOrder(actor)
    const payload = notification({
      providerOrderId: order.providerOrderId,
      grossAmount: '100.00',
      transactionStatus: 'settlement',
    })
    const result = await processMidtransNotification(payload, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(payload),
    })
    expect(result.outcome).toBe('rejected-mismatch')
    expect((await readOrder(order.orderId))?.status).toBe('pending')
    expect((await readSubscription(actor.accountId))?.planId).toBe('free')
  })

  it('does not activate a subscription for a pending payment', async () => {
    const actor = await newActor('notify-pending')
    const order = await createOrder(actor)
    const payload = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'pending',
    })
    const result = await processMidtransNotification(payload, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(payload),
    })
    expect(result.outcome).toBe('ignored')
    expect((await readOrder(order.orderId))?.status).toBe('pending')
    expect((await readSubscription(actor.accountId))?.planId).toBe('free')
  })

  it('activates the intended subscription exactly once for duplicates and concurrent delivery', async () => {
    const actor = await newActor('notify-activate')
    const order = await createOrder(actor)
    const payload = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'settlement',
      transactionId: 'txn-single-settlement',
    })
    const deps = {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(payload),
    }

    const results = await Promise.all(
      Array.from({ length: 4 }, () => processMidtransNotification(payload, deps)),
    )
    const outcomes = results.map((result) => result.outcome)
    expect(outcomes.filter((outcome) => outcome === 'processed')).toHaveLength(1)
    expect(outcomes.filter((outcome) => outcome === 'duplicate')).toHaveLength(3)

    const stored = await readOrder(order.orderId)
    expect(stored?.status).toBe('paid')
    expect(stored?.activationStatus).toBe('applied')
    const subscription = await readSubscription(actor.accountId)
    expect(subscription?.planId).toBe('pro')
    const firstPeriodEnd = subscription?.periodEnd?.getTime()

    // A later duplicate with different provider metadata must not extend again.
    const repeated = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'settlement',
      transactionId: 'txn-single-settlement-2',
    })
    const repeatResult = await processMidtransNotification(repeated, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(repeated),
    })
    expect(repeatResult.outcome).toBe('ignored')
    expect((await readSubscription(actor.accountId))?.periodEnd?.getTime()).toBe(firstPeriodEnd)
    expect((await readSubscription(actor.accountId))?.revision).toBe(subscription?.revision)
  })

  it('ignores an out-of-order pending notification after settlement', async () => {
    const actor = await newActor('notify-out-of-order')
    const order = await createOrder(actor)
    const settled = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'settlement',
    })
    await processMidtransNotification(settled, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(settled),
    })

    const latePending = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'pending',
    })
    const result = await processMidtransNotification(latePending, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(latePending),
    })
    expect(result.outcome).toBe('ignored')
    expect((await readOrder(order.orderId))?.status).toBe('paid')
    expect((await readSubscription(actor.accountId))?.planId).toBe('pro')
  })

  it('does not deactivate an existing paid subscription on a failed payment', async () => {
    const actor = await newActor('notify-failed-preserves')
    const order = await createOrder(actor)
    const period = activePeriod()
    await seedSubscription({
      accountId: actor.accountId,
      planId: 'pro',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    const before = await readSubscription(actor.accountId)

    const payload = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'deny',
    })
    const result = await processMidtransNotification(payload, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(payload),
    })
    // The order state change is applied; the subscription must be untouched.
    expect(result.outcome).toBe('processed')
    expect((await readOrder(order.orderId))?.status).toBe('failed')
    const after = await readSubscription(actor.accountId)
    expect(after?.planId).toBe('pro')
    expect(after?.status).toBe('active')
    expect(after?.revision).toBe(before?.revision)
  })

  it('records a verified refund without inventing a revocation policy', async () => {
    const actor = await newActor('notify-refund')
    const order = await createOrder(actor)
    const settled = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'settlement',
    })
    await processMidtransNotification(settled, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(settled),
    })
    const activated = await readSubscription(actor.accountId)

    const refund = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'refund',
    })
    const result = await processMidtransNotification(refund, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(refund),
    })
    expect(result.outcome).toBe('requires-review')
    expect((await readOrder(order.orderId))?.status).toBe('refunded')
    // Subscription handling of a refund is an unresolved commercial policy.
    expect((await readSubscription(actor.accountId))?.revision).toBe(activated?.revision)
    expect((await readSubscription(actor.accountId))?.planId).toBe('pro')
  })

  it('does not extend the subscription twice for two settlements of one order', async () => {
    const actor = await newActor('notify-double-extend')
    const order = await createOrder(actor)
    const first = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'settlement',
      transactionId: 'txn-extend-1',
    })
    await processMidtransNotification(first, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(first),
    })
    const afterFirst = await readSubscription(actor.accountId)
    const second = notification({
      providerOrderId: order.providerOrderId,
      transactionStatus: 'settlement',
      transactionId: 'txn-extend-2',
    })
    await processMidtransNotification(second, {
      serverKey: SERVER_KEY,
      statusLookup: async () => providerFrom(second),
    })
    expect((await readSubscription(actor.accountId))?.periodEnd?.getTime()).toBe(
      afterFirst?.periodEnd?.getTime(),
    )
  })

  it('keeps canonical payment history account-scoped', async () => {
    const owner = await newActor('notify-history-owner')
    const other = await newActor('notify-history-other')
    await createOrder(owner)
    const ownerHistory = await listPaymentHistoryForAccount(owner.accountId)
    const otherHistory = await listPaymentHistoryForAccount(other.accountId)
    expect(ownerHistory.length).toBeGreaterThan(0)
    expect(otherHistory).toHaveLength(0)
    expect(ownerHistory[0]?.providerOrderId).toBeTruthy()
    expect(ownerHistory[0]).not.toHaveProperty('snapToken')
  })
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP12Actors(createdActors)
  }
})
