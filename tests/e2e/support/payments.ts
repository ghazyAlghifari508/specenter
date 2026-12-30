import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { E2eAccount } from './accounts'
import { E2E_PRO_MONTHLY_IDR, E2E_PROVIDERS_URL } from './environment'

/** Decides what the payment provider reports for an order from now on. */
export async function reportPayment(
  providerOrderId: string,
  status: 'pending' | 'settlement',
): Promise<void> {
  const response = await fetch(`${E2E_PROVIDERS_URL}/control/payments/${providerOrderId}`, {
    method: 'PUT',
    body: JSON.stringify({ amount: E2E_PRO_MONTHLY_IDR, status }),
  })
  expect(response.ok).toBe(true)
}

/** An order that was started earlier and is still waiting for its payment. */
export async function createPendingOrder(account: E2eAccount) {
  const providerOrderId = `spc-${randomUUID().replaceAll('-', '')}`
  const [order] = await getDatabase()
    .insert(schema.paymentOrders)
    .values({
      accountId: account.accountId,
      planId: 'pro',
      billingInterval: 'monthly',
      purpose: 'subscribe',
      amount: E2E_PRO_MONTHLY_IDR,
      currency: 'IDR',
      providerOrderId,
      status: 'pending',
      idempotencyKey: randomUUID(),
      purchaseSnapshot: {
        planId: 'pro',
        billingInterval: 'monthly',
        amount: E2E_PRO_MONTHLY_IDR,
        currency: 'IDR',
      },
    })
    .returning()
  if (!order) throw new Error('The payment order was not created')
  await reportPayment(providerOrderId, 'pending')
  return order
}

/** Replaces the hosted payment window: the buyer finishes it immediately. */
export async function completePaymentWindow(page: Page): Promise<void> {
  await page.route('https://app.sandbox.midtrans.com/snap/snap.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'window.snap = { pay: (token, callbacks) => callbacks.onPending({}) }',
    }),
  )
}
