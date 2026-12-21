import '@tanstack/react-start/server-only'
import type { PaymentOrderStatus } from '@/db/schema/billing'
import type { ProviderTransactionStatus } from '@/server/payment/midtrans'

/**
 * Internal payment state machine.
 *
 * Provider statuses are mapped to a small internal set. A `paid` state is only
 * reachable from verified provider evidence (the notification signature plus
 * the official status API), never from a browser callback.
 *
 * Out-of-order notifications never regress a paid order. A late settlement for
 * an order previously marked expired/failed is accepted only when the provider
 * status was re-verified in this request, because the provider is the
 * authority on whether money moved.
 */

export type PaymentEventOutcome = 'applied' | 'ignored' | 'requires-review'

export interface PaymentTransition {
  status: PaymentOrderStatus
  outcome: PaymentEventOutcome
  /** True when verified payment evidence should activate/update a subscription. */
  activationRequired: boolean
  reason: string
}

const PAID_STATES: ReadonlyArray<PaymentOrderStatus> = [
  'paid',
  'refunded',
  'partially_refunded',
  'disputed',
]

export function isPaidPaymentStatus(status: PaymentOrderStatus): boolean {
  return status === 'paid'
}

export function isTerminalPaymentStatus(status: PaymentOrderStatus): boolean {
  return PAID_STATES.includes(status) || status === 'failed' || status === 'expired'
}

function mapProviderStatus(provider: ProviderTransactionStatus): {
  status: PaymentOrderStatus | 'unknown'
  requiresReview: boolean
  activation: boolean
  reason: string
} {
  switch (provider.transaction_status) {
    case 'capture':
      if (provider.fraud_status === 'challenge') {
        return {
          status: 'pending',
          requiresReview: true,
          activation: false,
          reason: 'fraud-challenge',
        }
      }
      if (provider.fraud_status === 'deny') {
        return { status: 'failed', requiresReview: false, activation: false, reason: 'fraud-deny' }
      }
      return { status: 'paid', requiresReview: false, activation: true, reason: 'capture' }
    case 'settlement':
      return { status: 'paid', requiresReview: false, activation: true, reason: 'settlement' }
    case 'pending':
    case 'authorize':
      return { status: 'pending', requiresReview: false, activation: false, reason: 'pending' }
    case 'deny':
      return { status: 'failed', requiresReview: false, activation: false, reason: 'deny' }
    case 'cancel':
      return { status: 'failed', requiresReview: false, activation: false, reason: 'cancel' }
    case 'expire':
      return { status: 'expired', requiresReview: false, activation: false, reason: 'expire' }
    case 'failure':
      return { status: 'failed', requiresReview: false, activation: false, reason: 'failure' }
    case 'refund':
      return { status: 'refunded', requiresReview: true, activation: false, reason: 'refund' }
    case 'partial_refund':
      return {
        status: 'partially_refunded',
        requiresReview: true,
        activation: false,
        reason: 'partial-refund',
      }
    case 'chargeback':
    case 'partial_chargeback':
      return { status: 'disputed', requiresReview: true, activation: false, reason: 'chargeback' }
    default:
      return { status: 'unknown', requiresReview: false, activation: false, reason: 'unsupported' }
  }
}

export function decidePaymentTransition(input: {
  current: PaymentOrderStatus
  provider: ProviderTransactionStatus
  /** True when the provider status came from the official status API now. */
  providerVerified: boolean
}): PaymentTransition {
  const mapped = mapProviderStatus(input.provider)
  const { current } = input

  if (mapped.status === 'unknown') {
    return {
      status: current,
      outcome: 'ignored',
      activationRequired: false,
      reason: 'unsupported-provider-status',
    }
  }

  // Never regress a paid order.
  if (PAID_STATES.includes(current)) {
    if (mapped.status === current) {
      return {
        status: current,
        outcome: 'ignored',
        activationRequired: false,
        reason: 'duplicate',
      }
    }
    const allowedFromPaid: ReadonlyArray<PaymentOrderStatus> = [
      'refunded',
      'partially_refunded',
      'disputed',
    ]
    if (current === 'paid' && allowedFromPaid.includes(mapped.status)) {
      return {
        status: mapped.status,
        outcome: 'requires-review',
        activationRequired: false,
        reason: mapped.reason,
      }
    }
    return {
      status: current,
      outcome: 'ignored',
      activationRequired: false,
      reason: 'no-regression',
    }
  }

  // A later verified settlement may correct an expired/failed local guess.
  const isLateSettlement =
    mapped.status === 'paid' && (current === 'expired' || current === 'failed')
  if (isLateSettlement && !input.providerVerified) {
    return {
      status: current,
      outcome: 'ignored',
      activationRequired: false,
      reason: 'unverified-late-settlement',
    }
  }

  if (mapped.requiresReview) {
    return {
      status: mapped.status,
      outcome: 'requires-review',
      activationRequired: false,
      reason: mapped.reason,
    }
  }

  return {
    status: mapped.status,
    outcome: mapped.status === current ? 'ignored' : 'applied',
    activationRequired: mapped.activation,
    reason: mapped.reason,
  }
}
