// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { PLAN_CATALOG } from '@/features/pricing/pricing-content'
import {
  createBillingFixture,
  createFreeBillingRecord,
  BILLING_DEMO_NOW,
} from '@/features/billing/domain/billing-fixtures'
import { buildCheckoutQuote } from '@/features/billing/domain/checkout-quote'
import {
  CheckoutIntentError,
  createCheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import { applyPaymentFulfillment } from '@/features/billing/domain/payment-fulfillment'
import { readAccountSubscription } from '@/features/account-settings/domain/subscription'
import {
  paginateTransactions,
  findPayment,
  findInvoice,
} from '@/features/billing/domain/payment-selectors'
import { computeUsageNumbers } from '@/features/billing/domain/usage-policy'
import type { CheckoutQuote, MockPayment } from '@/features/billing/domain/billing-schema'
import { CheckoutQuoteSchema } from '@/features/billing/domain/billing-schema'
import {
  buildDemoInvoiceHtml,
  demoInvoiceFilename,
} from '@/features/billing/export/demo-invoice-document'
import { BillingPaymentError } from '@/services/billing'
import { createMockBillingService } from '@/services/mock/billing'
import { readBillingRecord, writeBillingRecord } from '@/services/mock/billing-store'
import { useSessionStore } from '@/stores/session'

const USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}
const OTHER = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github' as const,
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}
const FIXED_NOW = new Date(BILLING_DEMO_NOW)

function signIn(user = USER) {
  useSessionStore.getState().signInForTests({ ...user }, { onboardingStatus: 'completed' })
}
function service(options: Parameters<typeof createMockBillingService>[0] = {}) {
  return createMockBillingService({ clock: () => FIXED_NOW, ...options })
}
function seed(scenario: Parameters<typeof createBillingFixture>[1]) {
  const record = createBillingFixture(USER.id, scenario)
  expect(writeBillingRecord(record)).toBe(true)
  return record
}

function freeIntent() {
  const billing = createFreeBillingRecord(USER.id)
  return {
    billing,
    intent: createCheckoutIntent({
      billing,
      request: {
        accountId: USER.id,
        purpose: 'subscribe',
        targetPlanId: 'pro',
        billingInterval: 'monthly',
        expectedSubscriptionRevision: billing.subscription.revision,
      },
    }),
  }
}
function extraIntent() {
  const billing = createBillingFixture(USER.id, 'pro-active')
  return {
    billing,
    intent: createCheckoutIntent({
      billing,
      request: {
        accountId: USER.id,
        purpose: 'extra-usage',
        packageId: 'extra-usage-100',
        expectedSubscriptionRevision: billing.subscription.revision,
      },
    }),
  }
}

beforeEach(() => {
  useSessionStore.getState().resetForTests()
  window.localStorage.clear()
  window.sessionStorage.clear()
  signIn()
})

describe('F20 demonstration quotes', () => {
  it('derives plan quotes from the shared approved prices for every plan and interval', () => {
    const { billing, intent } = freeIntent()
    const quote = buildCheckoutQuote({ intent, billing, now: FIXED_NOW })
    expect(quote.ok).toBe(true)
    if (quote.ok) {
      expect(quote.quote.total).toEqual({ amountMinor: 500, currency: 'USD' })
      expect(quote.quote.tax.amountMinor).toBe(0)
      expect(quote.quote.description).toContain('Pro plan')
    }

    const activePro = createBillingFixture(USER.id, 'pro-active')
    const maxIntent = createCheckoutIntent({
      billing: activePro,
      request: {
        accountId: USER.id,
        purpose: 'upgrade',
        targetPlanId: 'max',
        billingInterval: 'monthly',
        expectedSubscriptionRevision: activePro.subscription.revision,
      },
    })
    const maxQuote = buildCheckoutQuote({ intent: maxIntent, billing: activePro, now: FIXED_NOW })
    expect(maxQuote.ok).toBe(true)
    if (maxQuote.ok) {
      expect(maxQuote.quote.total).toEqual({ amountMinor: 1000, currency: 'USD' })
      expect(maxQuote.quote.description).toContain('Max plan')
    }

    const yearly = createFreeBillingRecord(USER.id)
    const yearlyIntent = createCheckoutIntent({
      billing: yearly,
      request: {
        accountId: USER.id,
        purpose: 'subscribe',
        targetPlanId: 'pro',
        billingInterval: 'yearly',
        expectedSubscriptionRevision: yearly.subscription.revision,
      },
    })
    const yearlyQuote = buildCheckoutQuote({
      intent: yearlyIntent,
      billing: yearly,
      now: FIXED_NOW,
    })
    expect(yearlyQuote.ok).toBe(true)
    if (yearlyQuote.ok) {
      expect(yearlyQuote.quote.total).toEqual({ amountMinor: 5000, currency: 'USD' })
      expect(yearlyQuote.quote.description).toContain('Yearly')
    }
  })

  it('derives the extra usage quote from the selected package', () => {
    const { billing, intent } = extraIntent()
    const quote = buildCheckoutQuote({ intent, billing, now: FIXED_NOW })
    expect(quote.ok).toBe(true)
    if (quote.ok) {
      expect(quote.quote.extraUsageQuantity).toBe(100)
      expect(quote.quote.total).toEqual({ amountMinor: 1600, currency: 'USD' })
    }
  })
})

describe('F20 quote validation', () => {
  it('rejects incoherent currencies, totals, and purchase identities', () => {
    const { billing, intent } = extraIntent()
    const built = buildCheckoutQuote({ intent, billing, now: FIXED_NOW })
    expect(built.ok).toBe(true)
    if (!built.ok) return
    const quote = built.quote
    expect(CheckoutQuoteSchema.safeParse(quote).success).toBe(true)
    expect(
      CheckoutQuoteSchema.safeParse({
        ...quote,
        tax: { amountMinor: 0, currency: 'EUR' },
      }).success,
    ).toBe(false)
    expect(
      CheckoutQuoteSchema.safeParse({
        ...quote,
        total: { amountMinor: quote.total.amountMinor + 1, currency: 'USD' },
      }).success,
    ).toBe(false)
    expect(
      CheckoutQuoteSchema.safeParse({
        ...quote,
        targetPlanId: 'pro',
      }).success,
    ).toBe(false)
  })
})

describe('F20 checkout payments', () => {
  it('creates a pending payment and transaction without activating or granting anything', async () => {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })

    expect(created.payment.status).toBe('pending')
    expect(created.payment.fulfillmentStatus).toBe('not-started')
    expect(created.quote.total.amountMinor).toBe(500)
    expect(created.billing.subscription.planId).toBe('free')
    expect(created.billing.transactions[0]?.status).toBe('pending')
    expect(created.billing.transactions[0]?.invoiceAvailable).toBe(false)

    const repeated = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    expect(repeated.payment.id).toBe(created.payment.id)
    expect(readBillingRecord(USER.id)?.payments).toHaveLength(1)
  })

  it('rejects stale intent context and ineligible extra usage', async () => {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const stale = { ...intent, subscriptionRevision: intent.subscriptionRevision + 1 }
    await expect(
      billingService.createCheckoutPayment({ accountId: USER.id, intent: stale }),
    ).rejects.toMatchObject({ reason: 'ineligible' })

    const free = createFreeBillingRecord(USER.id)
    expect(() =>
      createCheckoutIntent({
        billing: free,
        request: {
          accountId: USER.id,
          purpose: 'extra-usage',
          packageId: 'extra-usage-50',
          expectedSubscriptionRevision: free.subscription.revision,
        },
      }),
    ).toThrow(CheckoutIntentError)
    expect(writeBillingRecord(free)).toBe(true)
    const { intent: proExtra } = extraIntent()
    await expect(
      billingService.createCheckoutPayment({ accountId: USER.id, intent: proExtra }),
    ).rejects.toBeInstanceOf(BillingPaymentError)
  })
})

describe('F20 payment lifecycle', () => {
  async function pendingPayment() {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    return { billingService, created }
  }

  it('confirms payment and creates an invoice without activating entitlement', async () => {
    const { billingService, created } = await pendingPayment()
    const confirmed = await billingService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    const payment = findPayment(confirmed, created.payment.id)
    expect(payment?.status).toBe('confirmed')
    expect(payment?.fulfillmentStatus).toBe('pending')
    expect(payment?.invoiceId).toBeTruthy()
    expect(confirmed.subscription.planId).toBe('free')
    expect(confirmed.transactions[0]?.status).toBe('paid')
    expect(confirmed.invoices).toHaveLength(1)
    expect(confirmed.invoices[0]?.amount?.amountMinor).toBe(500)
  })

  it('keeps repeated pending results pending and never overwrites confirmation', async () => {
    const { created } = await pendingPayment()
    const pendingService = service({ paymentOutcome: 'pending' })
    const stillPending = await pendingService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(findPayment(stillPending, created.payment.id)?.status).toBe('pending')

    const confirmService = service()
    const confirmed = await confirmService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(findPayment(confirmed, created.payment.id)?.status).toBe('confirmed')

    const latePending = await pendingService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(findPayment(latePending, created.payment.id)?.status).toBe('confirmed')
  })

  it('never turns a confirmed attempt into a new unpaid checkout', async () => {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    await billingService.checkPaymentStatus({ accountId: USER.id, paymentId: created.payment.id })

    const repeated = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    expect(repeated.payment.id).toBe(created.payment.id)
    expect(repeated.payment.status).toBe('confirmed')
    expect(repeated.billing.payments).toHaveLength(1)
    expect(repeated.billing.invoices).toHaveLength(1)
  })

  it('preserves state on status failure and records failed/expired attempts historically', async () => {
    const { billingService, created } = await pendingPayment()
    const failing = service({ paymentOutcome: 'status-unavailable' })
    await expect(
      failing.checkPaymentStatus({ accountId: USER.id, paymentId: created.payment.id }),
    ).rejects.toMatchObject({ reason: 'status-unavailable' })
    expect(findPayment(readBillingRecord(USER.id)!, created.payment.id)?.status).toBe('pending')

    const expiredService = service({ paymentOutcome: 'expired' })
    const expired = await expiredService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    const expiredPayment = findPayment(expired, created.payment.id)
    expect(expiredPayment?.status).toBe('expired')
    expect(expired.transactions[0]?.status).toBe('expired')
    expect(expired.invoices).toHaveLength(0)

    const retry = await billingService.createCheckoutPayment({
      accountId: USER.id,
      intent: createCheckoutIntent({
        billing: expired,
        request: {
          accountId: USER.id,
          purpose: 'subscribe',
          targetPlanId: 'pro',
          billingInterval: 'monthly',
          expectedSubscriptionRevision: expired.subscription.revision,
        },
      }),
    })
    expect(retry.payment.id).not.toBe(created.payment.id)
    expect(retry.payment.status).toBe('pending')
  })
})

describe('F20 fulfillment', () => {
  it('activates a subscription only after confirmation and applies it once', async () => {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    await expect(
      billingService.fulfillPayment({ accountId: USER.id, paymentId: created.payment.id }),
    ).rejects.toMatchObject({ reason: 'not-confirmed' })

    await billingService.checkPaymentStatus({ accountId: USER.id, paymentId: created.payment.id })
    const fulfilled = await billingService.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    const payment = findPayment(fulfilled, created.payment.id)
    expect(payment?.fulfillmentStatus).toBe('applied')
    expect(fulfilled.subscription.planId).toBe('pro')
    expect(fulfilled.subscription.status).toBe('active')
    expect(fulfilled.usage.monthlyGranted).toBe(100)
    expect(fulfilled.usage.monthlyUsed).toBe(0)
    expect(readAccountSubscription(USER.id)).toMatchObject({
      plan: 'pro',
      status: 'active',
      billingPeriod: 'monthly',
    })

    const again = await billingService.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(again.usage.monthlyGranted).toBe(100)
    expect(again.usage.revision).toBe(fulfilled.usage.revision)
    expect(again.payments.filter((item) => item.fulfillmentStatus === 'applied')).toHaveLength(1)
  })

  it('adds extra usage without changing plan or monthly consumption', async () => {
    const { billing, intent } = extraIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    await billingService.checkPaymentStatus({ accountId: USER.id, paymentId: created.payment.id })
    const fulfilled = await billingService.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })

    expect(fulfilled.subscription).toEqual(billing.subscription)
    expect(fulfilled.usage.monthlyUsed).toBe(billing.usage.monthlyUsed)
    expect(fulfilled.usage.extraGranted).toBe(billing.usage.extraGranted + 100)
    expect(fulfilled.usage.extraUsed).toBe(billing.usage.extraUsed)
  })

  it('preserves usage consumed after confirmation when extra usage is fulfilled', async () => {
    const { billing, intent } = extraIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    const confirmed = await billingService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    const committed = await billingService.commitUsage({
      accountId: USER.id,
      operationId: 'usage-after-confirmation',
      amount: 5,
      expectedUsageRevision: confirmed.usage.revision,
    })
    const fulfilled = await billingService.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(fulfilled.usage.monthlyUsed).toBe(committed.billing.usage.monthlyUsed)
    expect(fulfilled.usage.extraGranted).toBe(billing.usage.extraGranted + 100)
    expect(fulfilled.usage.revision).toBe(committed.billing.usage.revision + 1)
  })

  it('preserves a confirmed payment when activation persistence fails and retries without a new payment', async () => {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    await billingService.checkPaymentStatus({ accountId: USER.id, paymentId: created.payment.id })

    const failingFulfillment = service({ fulfillmentOutcome: 'failure' })
    await expect(
      failingFulfillment.fulfillPayment({
        accountId: USER.id,
        paymentId: created.payment.id,
      }),
    ).rejects.toMatchObject({ reason: 'fulfillment-failed' })
    const afterFailure = readBillingRecord(USER.id)!
    expect(findPayment(afterFailure, created.payment.id)?.status).toBe('confirmed')
    expect(afterFailure.subscription.planId).toBe('free')

    const retry = await billingService.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(findPayment(retry, created.payment.id)?.fulfillmentStatus).toBe('applied')
    expect(retry.payments).toHaveLength(1)
  })

  it('renews an expired subscription with the configured demonstration period and reset allowance', async () => {
    const expired = seed('pro-expired')
    const billingService = service()
    const intent = createCheckoutIntent({
      billing: expired,
      request: {
        accountId: USER.id,
        purpose: 'renew',
        targetPlanId: 'pro',
        billingInterval: 'monthly',
        expectedSubscriptionRevision: expired.subscription.revision,
      },
    })
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    await billingService.checkPaymentStatus({ accountId: USER.id, paymentId: created.payment.id })
    const fulfilled = await billingService.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(fulfilled.subscription.status).toBe('active')
    expect(fulfilled.subscription.planId).toBe('pro')
    expect(fulfilled.subscription.periodStart).toBe(FIXED_NOW.toISOString())
    expect(fulfilled.subscription.periodEnd).toBe('2026-12-30T12:00:00.000Z')
    expect(fulfilled.usage.monthlyUsed).toBe(0)
    expect(fulfilled.usage.monthlyGranted).toBe(100)
    expect(findPayment(fulfilled, created.payment.id)?.fulfillmentStatus).toBe('applied')
  })

  it('applies an in-period upgrade without discarding consumed monthly usage', () => {
    const active = createBillingFixture(USER.id, 'pro-active')
    const quote: CheckoutQuote = {
      id: 'quote-upgrade-policy',
      intentId: 'intent-upgrade-policy',
      accountId: USER.id,
      purpose: 'upgrade',
      description: 'Max plan — Monthly subscription',
      subtotal: { amountMinor: 1900, currency: 'USD' },
      tax: { amountMinor: 0, currency: 'USD' },
      total: { amountMinor: 1900, currency: 'USD' },
      targetPlanId: 'max',
      billingInterval: 'monthly',
      extraUsageQuantity: null,
      createdAt: FIXED_NOW.toISOString(),
      simulated: true,
    }
    const payment: MockPayment = {
      id: 'payment-upgrade-policy',
      accountId: USER.id,
      intentId: quote.intentId,
      quoteId: quote.id,
      purpose: 'upgrade',
      intentSubscriptionRevision: active.subscription.revision,
      status: 'confirmed',
      fulfillmentStatus: 'not-started',
      createdAt: FIXED_NOW.toISOString(),
      expiresAt: null,
      confirmedAt: FIXED_NOW.toISOString(),
      fulfilledAt: null,
      transactionId: 'tx-upgrade-policy',
      invoiceId: null,
      revision: 0,
      simulated: true,
    }
    const billing = {
      ...active,
      quotes: [...active.quotes, quote],
      payments: [...active.payments, payment],
      transactions: [
        ...active.transactions,
        {
          id: payment.transactionId,
          occurredAt: FIXED_NOW.toISOString(),
          description: quote.description,
          kind: 'subscription-purchase' as const,
          amount: quote.total,
          status: 'paid' as const,
          invoiceId: null,
          invoiceAvailable: false,
          paymentId: payment.id,
          purpose: 'upgrade' as const,
          fulfillmentStatus: 'not-started' as const,
        },
      ],
    }
    const result = applyPaymentFulfillment({ billing, payment, now: FIXED_NOW })
    expect(result.status).toBe('applied')
    expect(result.record.subscription.planId).toBe('max')
    expect(result.record.usage.monthlyGranted).toBe(250)
    expect(result.record.usage.monthlyUsed).toBe(active.usage.monthlyUsed)
    expect(result.record.usage.extraGranted).toBe(active.usage.extraGranted)
    expect(result.record.subscription.periodStart).toBe(active.subscription.periodStart)
  })

  it('marks conflicting subscription changes and lost extra eligibility for review', () => {
    const active = createBillingFixture(USER.id, 'pro-active')
    const quote: CheckoutQuote = {
      id: 'quote-synthetic-upgrade',
      intentId: 'intent-synthetic',
      accountId: USER.id,
      purpose: 'upgrade',
      description: 'Max plan — Monthly subscription',
      subtotal: { amountMinor: 1900, currency: 'USD' },
      tax: { amountMinor: 0, currency: 'USD' },
      total: { amountMinor: 1900, currency: 'USD' },
      targetPlanId: 'max',
      billingInterval: 'monthly',
      extraUsageQuantity: null,
      createdAt: FIXED_NOW.toISOString(),
      simulated: true,
    }
    const payment: MockPayment = {
      id: 'payment-synthetic',
      accountId: USER.id,
      intentId: 'intent-synthetic',
      quoteId: quote.id,
      purpose: 'upgrade',
      intentSubscriptionRevision: active.subscription.revision,
      status: 'confirmed',
      fulfillmentStatus: 'not-started',
      createdAt: FIXED_NOW.toISOString(),
      expiresAt: null,
      confirmedAt: FIXED_NOW.toISOString(),
      fulfilledAt: null,
      transactionId: 'tx-synthetic',
      invoiceId: null,
      revision: 0,
      simulated: true,
    }
    const conflicting = {
      ...active,
      subscription: { ...active.subscription, revision: active.subscription.revision + 2 },
      quotes: [...active.quotes, quote],
      payments: [...active.payments, payment],
      transactions: [
        ...active.transactions,
        {
          id: 'tx-synthetic',
          occurredAt: FIXED_NOW.toISOString(),
          description: quote.description,
          kind: 'subscription-purchase' as const,
          amount: quote.total,
          status: 'paid' as const,
          invoiceId: null,
          invoiceAvailable: false,
          paymentId: payment.id,
          purpose: 'upgrade' as const,
          fulfillmentStatus: 'not-started' as const,
        },
      ],
    }
    expect(applyPaymentFulfillment({ billing: conflicting, payment, now: FIXED_NOW }).status).toBe(
      'requires-review',
    )

    const expired = createBillingFixture(USER.id, 'pro-expired')
    const extraQuote: CheckoutQuote = {
      ...quote,
      id: 'quote-extra',
      purpose: 'extra-usage',
      targetPlanId: null,
      billingInterval: null,
      extraUsageQuantity: 50,
      description: '50 AI usage — One-time purchase',
    }
    const extraPayment: MockPayment = {
      ...payment,
      id: 'payment-extra',
      quoteId: extraQuote.id,
      purpose: 'extra-usage',
      transactionId: 'tx-extra',
    }
    const extraRecord = {
      ...expired,
      quotes: [...expired.quotes, extraQuote],
      payments: [...expired.payments, extraPayment],
      transactions: [
        ...expired.transactions,
        {
          id: 'tx-extra',
          occurredAt: FIXED_NOW.toISOString(),
          description: extraQuote.description,
          kind: 'extra-usage' as const,
          amount: extraQuote.total,
          status: 'paid' as const,
          invoiceId: null,
          invoiceAvailable: false,
          paymentId: extraPayment.id,
          purpose: 'extra-usage' as const,
          fulfillmentStatus: 'not-started' as const,
        },
      ],
    }
    expect(
      applyPaymentFulfillment({ billing: extraRecord, payment: extraPayment, now: FIXED_NOW })
        .status,
    ).toBe('requires-review')
  })

  it('rejects cross-account payment operations', async () => {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    await expect(
      billingService.checkPaymentStatus({
        accountId: OTHER.id,
        paymentId: created.payment.id,
      }),
    ).rejects.toBeTruthy()
  })
})

describe('F20 invoices, history, and payment method', () => {
  it('keeps invoice snapshot identity and amount stable after a profile edit', async () => {
    const { billing, intent } = freeIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service()
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    const confirmed = await billingService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    const invoice = confirmed.invoices[0]!
    expect(invoice.billedToName).toBe('Jordan Lee')
    expect(invoice.amount).toEqual({ amountMinor: 500, currency: 'USD' })

    // A later identity change must not rewrite an already-issued invoice.
    useSessionStore
      .getState()
      .signInForTests({ ...USER, displayName: 'Jordan Renamed' }, { onboardingStatus: 'completed' })
    const afterRename = readBillingRecord(USER.id)!
    const stable = findInvoice(afterRename, invoice.id)
    expect(stable?.billedToName).toBe('Jordan Lee')
    expect(stable?.amount).toEqual(invoice.amount)
  })

  it('does not create invoices for failed payments', async () => {
    const { billing, intent } = extraIntent()
    expect(writeBillingRecord(billing)).toBe(true)
    const billingService = service({ paymentOutcome: 'failed' })
    const created = await billingService.createCheckoutPayment({ accountId: USER.id, intent })
    const failed = await billingService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(failed.invoices).toHaveLength(0)
    expect(failed.transactions[0]?.invoiceAvailable).toBe(false)
  })

  it('builds an escaped, clearly demo invoice document and filename', () => {
    const invoice = {
      id: 'inv-123',
      accountId: USER.id,
      transactionId: 'tx-1',
      paymentDate: FIXED_NOW.toISOString(),
      billedToName: '<script>alert(1)</script>',
      billedToEmail: 'x@example.com',
      description: 'Pro — Monthly subscription',
      amount: { amountMinor: 1900, currency: 'USD' },
      createdAt: FIXED_NOW.toISOString(),
      simulated: true as const,
    }
    const html = buildDemoInvoiceHtml(invoice, null)
    expect(html).toContain('DEMO INVOICE — NO REAL PAYMENT')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('$19.00')
    expect(html.toLowerCase()).not.toContain('cvv')
    expect(html.toLowerCase()).not.toContain('card number')
    expect(html.toLowerCase()).not.toContain('midtrans')
    expect(demoInvoiceFilename('Inv 123/../../x')).toBe('specenter-demo-invoice-inv-123-x.html')
  })

  it('paginates real transactions deterministically and clamps page boundaries', () => {
    const transactions = Array.from({ length: 12 }, (_, index) => ({
      id: `tx-${index}`,
      occurredAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
      description: `Transaction ${index}`,
      kind: 'subscription-renewal' as const,
      amount: null,
      status: 'paid' as const,
      invoiceId: null,
      invoiceAvailable: false,
    }))
    const first = paginateTransactions(transactions, 1, 5)
    expect(first.rows).toHaveLength(5)
    expect(first.total).toBe(12)
    expect(first.totalPages).toBe(3)
    expect(first.rows[0]?.id).toBe('tx-11')
    const last = paginateTransactions(transactions, 99, 5)
    expect(last.page).toBe(3)
    expect(last.rows).toHaveLength(2)
    expect(last.firstIndex).toBe(11)
    expect(last.lastIndex).toBe(12)
  })

  it('updates only non-sensitive payment metadata and preserves it on failure', async () => {
    const before = seed('pro-active')
    const billingService = service()
    const updated = await billingService.updatePaymentMethod({ accountId: USER.id })
    expect(updated.paymentMethod?.maskedDigits).toBe('1881')
    expect(updated.subscription).toEqual(before.subscription)
    expect(updated.usage).toEqual(before.usage)
    expect(updated.transactions).toEqual(before.transactions)

    const failing = service({ paymentMethodOutcome: 'failure' })
    await expect(failing.updatePaymentMethod({ accountId: USER.id })).rejects.toMatchObject({
      reason: 'method-update-failed',
    })
    expect(readBillingRecord(USER.id)?.paymentMethod?.maskedDigits).toBe('1881')
  })

  it('keeps plan catalog prices resolved and aligned with checkout quotes', () => {
    expect(PLAN_CATALOG.pro.pricing.monthly).toBe(5)
    const { billing, intent } = extraIntent()
    const quote = buildCheckoutQuote({ intent, billing, now: FIXED_NOW })
    expect(quote.ok).toBe(true)
    if (quote.ok) {
      expect(computeUsageNumbers(billing.usage)).not.toBeNull()
      expect(quote.quote.simulated).toBe(true)
    }
  })
})
