// @vitest-environment node
/**
 * Bounded REAL Midtrans sandbox verification.
 *
 * Opt-in only: runs when RUN_MIDTRANS_SANDBOX_TESTS=1 and sandbox credentials
 * plus DATABASE_URL are configured. It creates one disposable sandbox Snap
 * transaction, persists the order through the real checkout path and retrieves
 * the provider status. It never prints the Server Key, Snap token or raw
 * provider payload.
 *
 * A created Snap token proves checkout creation only, NOT payment settlement.
 * Interactive settlement and external webhook delivery stay in the P14 manual
 * verification backlog.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { createCheckoutOrderForAccount } from '@/server/billing/checkout'
import { loadBillingPricingCatalog } from '@/server/billing/pricing-catalog'
import { fetchProviderTransactionStatus, loadMidtransSettings } from '@/server/payment/midtrans'
import { cleanupP12Actors, createP12Actor } from './p12-fixtures'
import type { ProjectIntegrationActor } from './project-integration-helpers'

const HAS_DATABASE = !!process.env.DATABASE_URL
const SANDBOX_TEST_AMOUNT = process.env.MIDTRANS_SANDBOX_TEST_AMOUNT_IDR ?? '1000'

function sandboxSettings() {
  const settings = loadMidtransSettings()
  if (!settings) return null
  if (settings.isProduction) return null
  return settings
}

const settings = sandboxSettings()
const RUN = process.env.RUN_MIDTRANS_SANDBOX_TESTS === '1' && HAS_DATABASE && !!settings
const createdActors: ProjectIntegrationActor[] = []

describe.runIf(RUN)('P12 real Midtrans sandbox verification', () => {
  it('creates a disposable Snap transaction and retrieves its provider status', async () => {
    if (!settings) throw new Error('sandbox settings missing')
    const actor = await createP12Actor('midtrans-sandbox')
    createdActors.push(actor)

    const catalog = loadBillingPricingCatalog({
      MIDTRANS_PRICE_PRO_MONTHLY_IDR: SANDBOX_TEST_AMOUNT,
    })
    const result = await createCheckoutOrderForAccount(
      actor.accountId,
      {
        planId: 'pro',
        billingInterval: 'monthly',
        idempotencyKey: `sandbox-${globalThis.crypto.randomUUID()}`,
      },
      { catalog, midtrans: settings },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.order.amount).toBe(Number.parseInt(SANDBOX_TEST_AMOUNT, 10))
    expect(result.order.currency).toBe('IDR')
    expect(result.order.snapToken?.length ?? 0).toBeGreaterThan(0)
    expect(result.snap?.isProduction).toBe(false)

    const stored = await getDatabase()
      .select()
      .from(schema.paymentOrders)
      .where(eq(schema.paymentOrders.id, result.order.orderId))
    expect(stored[0]?.status).toBe('pending')
    expect(stored[0]?.purchaseSnapshot).toMatchObject({
      amount: Number.parseInt(SANDBOX_TEST_AMOUNT, 10),
      currency: 'IDR',
    })

    const providerStatus = await fetchProviderTransactionStatus(result.order.providerOrderId, {
      settings,
    })
    // A Snap token is only a checkout session: no charge exists until the
    // customer pays. The official status API confirms this honestly (404 is
    // mapped to null); a network/credential failure would have thrown.
    expect(providerStatus).toBeNull()

    // Safe evidence only: no token, no key, no raw payload.
    console.info(
      `[P12 sandbox] Snap checkout created; provider reports no transaction yet: providerOrderId=${result.order.providerOrderId} amount=${result.order.amount} ${result.order.currency}`,
    )
  }, 60_000)
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP12Actors(createdActors)
  }
})
