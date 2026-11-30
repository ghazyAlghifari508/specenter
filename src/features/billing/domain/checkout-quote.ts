import { BILLING_DEMO_PRO_PRICE, formatMoney, getExtraUsagePackage } from './billing-catalog'
import type { AccountBillingRecord, CheckoutQuote, Money } from './billing-schema'
import type { CheckoutIntent } from './checkout-intent'

export type CheckoutQuoteFailure = 'invalid-intent' | 'quote-unavailable'

export type CheckoutQuoteResult =
  | { ok: true; quote: CheckoutQuote }
  | { ok: false; reason: CheckoutQuoteFailure }

let quoteSequence = 0

function zeroLike(money: Money): Money {
  return { amountMinor: 0, currency: money.currency }
}

export function buildCheckoutQuote(input: {
  intent: CheckoutIntent
  billing: AccountBillingRecord
  now?: Date
}): CheckoutQuoteResult {
  const { intent, billing } = input
  const createdAt = (input.now ?? new Date()).toISOString()
  if (intent.accountId !== billing.accountId) {
    return { ok: false, reason: 'invalid-intent' }
  }

  if (intent.purpose === 'extra-usage') {
    const extraPackage = intent.extraUsagePackageId
      ? getExtraUsagePackage(intent.extraUsagePackageId)
      : null
    if (!extraPackage) {
      return { ok: false, reason: 'invalid-intent' }
    }
    return {
      ok: true,
      quote: {
        id: `quote-${intent.id}-${Date.now().toString(36)}-${++quoteSequence}`,
        intentId: intent.id,
        accountId: intent.accountId,
        purpose: intent.purpose,
        description: `${extraPackage.quantity} AI usage — One-time purchase`,
        subtotal: extraPackage.price,
        tax: zeroLike(extraPackage.price),
        total: extraPackage.price,
        targetPlanId: null,
        billingInterval: null,
        extraUsageQuantity: extraPackage.quantity,
        createdAt,
        simulated: true,
      },
    }
  }

  if (intent.targetPlanId !== 'pro' || intent.billingInterval !== 'monthly') {
    // Max and yearly demonstration prices are unresolved; do not invent one.
    return { ok: false, reason: 'quote-unavailable' }
  }

  return {
    ok: true,
    quote: {
      id: `quote-${intent.id}-${Date.now().toString(36)}-${++quoteSequence}`,
      intentId: intent.id,
      accountId: intent.accountId,
      purpose: intent.purpose,
      description: 'Pro plan — Monthly subscription',
      subtotal: BILLING_DEMO_PRO_PRICE,
      tax: zeroLike(BILLING_DEMO_PRO_PRICE),
      total: BILLING_DEMO_PRO_PRICE,
      targetPlanId: 'pro',
      billingInterval: 'monthly',
      extraUsageQuantity: null,
      createdAt,
      simulated: true,
    },
  }
}

export function quoteTotalLabel(quote: CheckoutQuote): string {
  return formatMoney(quote.total)
}
