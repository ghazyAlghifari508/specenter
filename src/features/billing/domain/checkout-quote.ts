import { PLAN_CATALOG } from '@/features/pricing/pricing-content'
import { formatMoney, getExtraUsagePackage, getPlanSubscriptionPrice } from './billing-catalog'
import type { AccountBillingRecord, CheckoutQuote, Money } from './billing-schema'
import type { CheckoutIntent } from './checkout-intent'

export type CheckoutQuoteFailure = 'invalid-intent'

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

  const targetPlanId = intent.targetPlanId
  if (!targetPlanId) {
    return { ok: false, reason: 'invalid-intent' }
  }
  const billingInterval = intent.billingInterval ?? 'monthly'
  const price = getPlanSubscriptionPrice(targetPlanId, billingInterval)
  const planLabel = PLAN_CATALOG[targetPlanId].name
  const intervalLabel = billingInterval === 'yearly' ? 'Yearly' : 'Monthly'

  return {
    ok: true,
    quote: {
      id: `quote-${intent.id}-${Date.now().toString(36)}-${++quoteSequence}`,
      intentId: intent.id,
      accountId: intent.accountId,
      purpose: intent.purpose,
      description: `${planLabel} plan — ${intervalLabel} subscription`,
      subtotal: price,
      tax: zeroLike(price),
      total: price,
      targetPlanId,
      billingInterval,
      extraUsageQuantity: null,
      createdAt,
      simulated: true,
    },
  }
}

export function quoteTotalLabel(quote: CheckoutQuote): string {
  return formatMoney(quote.total)
}
