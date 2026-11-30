import type { CheckoutIntent } from '@/features/billing/domain/checkout-intent'
import type { CheckoutQuote, MockPayment } from '@/features/billing/domain/billing-schema'

export type MockPaymentOutcome = 'confirm' | 'pending' | 'failed' | 'expired' | 'status-unavailable'

export interface MockPaymentProvider {
  createPayment: (input: {
    accountId: string
    intent: CheckoutIntent
    quote: CheckoutQuote
    transactionId: string
    now: Date
  }) => MockPayment
  checkPaymentStatus: (input: {
    payment: MockPayment
    outcome: MockPaymentOutcome
    now: Date
  }) => MockPayment | null
}

let paymentSequence = 0

/**
 * Deterministic local provider. It never opens a network connection, creates
 * payment tokens, or collects credentials.
 */
export function createMockPaymentProvider(): MockPaymentProvider {
  return {
    createPayment({ accountId, intent, quote, transactionId, now }) {
      paymentSequence += 1
      return {
        id: `payment-${intent.id}-${Date.now().toString(36)}-${paymentSequence}`,
        accountId,
        intentId: intent.id,
        quoteId: quote.id,
        purpose: intent.purpose,
        intentSubscriptionRevision: intent.subscriptionRevision,
        status: 'pending',
        fulfillmentStatus: 'not-started',
        createdAt: now.toISOString(),
        expiresAt: null,
        confirmedAt: null,
        fulfilledAt: null,
        transactionId,
        invoiceId: null,
        revision: 0,
        simulated: true,
      }
    },

    checkPaymentStatus({ payment, outcome, now }) {
      if (outcome === 'status-unavailable') {
        return null
      }
      if (payment.status !== 'pending') {
        return payment
      }
      if (outcome === 'pending') {
        return payment
      }
      if (outcome === 'failed') {
        return { ...payment, status: 'failed', revision: payment.revision + 1 }
      }
      if (outcome === 'expired') {
        return { ...payment, status: 'expired', revision: payment.revision + 1 }
      }
      return {
        ...payment,
        status: 'confirmed',
        confirmedAt: now.toISOString(),
        revision: payment.revision + 1,
      }
    },
  }
}

export const mockPaymentProvider = createMockPaymentProvider()
