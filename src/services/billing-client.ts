import type {
  AccountBillingRecord,
  BillingInterval,
  BillingPlanId,
  BillingTransaction,
  CheckoutQuote,
  MockPayment,
} from '@/features/billing/domain/billing-schema'
import type {
  BillingFailureReason,
  BillingSummary,
  CheckoutOrderResult,
  PaymentHistoryItem,
  PaymentStatusResult,
} from '@/schemas/billing'
import {
  BillingHistoryError,
  BillingMutationError,
  BillingPaymentError,
  BillingReadError,
  BillingUsageError,
  type BillingService,
  type CheckPaymentStatusRequest,
  type CommitUsageRequest,
  type CommitUsageResult,
  type CreateCheckoutPaymentRequest,
  type CreateCheckoutPaymentResult,
  type FulfillPaymentRequest,
  type GetBillingRequest,
  type ListBillingTransactionsRequest,
  type ResumeSubscriptionRequest,
  type SchedulePlanChangeRequest,
  type CancelSubscriptionRequest,
  type UpdatePaymentMethodRequest,
} from '@/services/billing'
import {
  cancelSubscriptionFn,
  createCheckoutOrderFn,
  getBillingSummaryFn,
  getPaymentStatusFn,
  resumeSubscriptionFn,
  schedulePlanChangeFn,
  syncPaymentStatusFn,
} from '@/services/billing-functions'
import { PLAN_CATALOG } from '@/features/pricing/pricing-content'

/**
 * Canonical billing service backed by authenticated server functions.
 *
 * The browser never supplies account identity, prices, payment status or
 * entitlements. The legacy prototype view model is derived from canonical
 * server data so existing presentation components keep their layout.
 */

function planName(planId: BillingPlanId): string {
  return PLAN_CATALOG[planId].name
}

function transactionStatusFromOrder(
  status: PaymentHistoryItem['status'],
): BillingTransaction['status'] {
  switch (status) {
    case 'paid':
      return 'paid'
    case 'refunded':
    case 'partially_refunded':
      return 'refunded'
    case 'failed':
    case 'disputed':
      return 'failed'
    case 'expired':
      return 'expired'
    default:
      return 'pending'
  }
}

function transactionKindFromOrder(item: PaymentHistoryItem): BillingTransaction['kind'] {
  if (item.status === 'failed' || item.status === 'disputed') return 'payment-failure'
  if (item.purpose === 'renew') return 'subscription-renewal'
  return 'subscription-purchase'
}

function paymentStatusFromOrder(status: PaymentHistoryItem['status']): MockPayment['status'] {
  switch (status) {
    case 'paid':
    case 'refunded':
    case 'partially_refunded':
    case 'disputed':
      return 'confirmed'
    case 'failed':
      return 'failed'
    case 'expired':
      return 'expired'
    default:
      return 'pending'
  }
}

function fulfillmentFromOrder(item: PaymentHistoryItem): MockPayment['fulfillmentStatus'] {
  if (item.activationStatus === 'applied') return 'applied'
  if (item.activationStatus === 'requires-review') return 'requires-review'
  if (item.status === 'paid') return 'pending'
  return 'not-started'
}

function toTransaction(item: PaymentHistoryItem): BillingTransaction {
  return {
    id: item.id,
    occurredAt: item.paidAt ?? item.createdAt,
    description: `${planName(item.planId)} plan`,
    kind: transactionKindFromOrder(item),
    amount: { amountMinor: item.amount, currency: item.currency },
    status: transactionStatusFromOrder(item.status),
    invoiceId: null,
    invoiceAvailable: false,
    paymentId: item.id,
    purpose:
      item.purpose === 'renew' ? 'renew' : item.purpose === 'upgrade' ? 'upgrade' : 'subscribe',
    fulfillmentStatus: fulfillmentFromOrder(item),
  }
}

function toPayment(item: PaymentHistoryItem, accountId: string): MockPayment {
  return {
    id: item.id,
    accountId,
    intentId: item.id,
    quoteId: item.id,
    purpose:
      item.purpose === 'renew' ? 'renew' : item.purpose === 'upgrade' ? 'upgrade' : 'subscribe',
    intentSubscriptionRevision: 0,
    status: paymentStatusFromOrder(item.status),
    fulfillmentStatus: fulfillmentFromOrder(item),
    createdAt: item.createdAt,
    expiresAt: null,
    confirmedAt: item.paidAt,
    fulfilledAt: item.activationStatus === 'applied' ? item.paidAt : null,
    transactionId: item.id,
    invoiceId: null,
    revision: 0,
    simulated: false,
  }
}

function toQuote(item: PaymentHistoryItem, accountId: string): CheckoutQuote {
  return {
    id: item.id,
    intentId: item.id,
    accountId,
    purpose:
      item.purpose === 'renew' ? 'renew' : item.purpose === 'upgrade' ? 'upgrade' : 'subscribe',
    description: `${planName(item.planId)} plan — ${item.billingInterval === 'yearly' ? 'Yearly' : 'Monthly'} subscription`,
    subtotal: { amountMinor: item.amount, currency: item.currency },
    tax: { amountMinor: 0, currency: item.currency },
    total: { amountMinor: item.amount, currency: item.currency },
    targetPlanId: item.planId === 'free' ? null : item.planId,
    billingInterval: item.billingInterval,
    extraUsageQuantity: null,
    createdAt: item.createdAt,
    simulated: false,
  }
}

/** Projects canonical server billing into the existing presentation model. */
export function toAccountBillingRecord(
  summary: BillingSummary,
  accountId: string,
): AccountBillingRecord {
  const subscription = summary.subscription
  const usage = summary.usage
  const history = summary.paymentHistory

  return {
    version: 1,
    accountId,
    subscription: {
      planId: subscription.planId,
      status: subscription.status,
      billingInterval: subscription.billingInterval,
      periodStart: subscription.periodStart,
      periodEnd: subscription.periodEnd,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      scheduledPlanId: subscription.scheduledPlanId,
      revision: subscription.revision,
    },
    usage: {
      status:
        usage.status === 'available'
          ? 'available'
          : usage.status === 'unconfigured'
            ? 'unconfigured'
            : 'inactive',
      monthlyGranted: usage.allowance ?? 0,
      monthlyUsed: usage.consumed,
      monthlyResetAt: usage.periodEnd,
      extraGranted: 0,
      extraUsed: 0,
      periodId: usage.periodStart ?? 'unconfigured',
      revision: 0,
      consumedOperationIds: [],
    },
    paymentMethod: null,
    // Extra-usage (top-up) purchasing is not an approved P12 capability.
    extraUsagePurchasing: 'unavailable',
    checkoutAvailability: {
      available: summary.checkout.available,
      plans: summary.checkout.plans,
    },
    transactions: history.map(toTransaction),
    quotes: history.map((item) => toQuote(item, accountId)),
    payments: history.map((item) => toPayment(item, accountId)),
    invoices: [],
    updatedAt: summary.generatedAt,
  }
}

function readFailure(_reason: BillingFailureReason): BillingReadError {
  // Canonical transport never exposes whether a session was missing; the UI
  // shows one honest retrieval failure state.
  return new BillingReadError('unavailable')
}

function mutationFailure(reason: BillingFailureReason): BillingMutationError {
  if (reason === 'stale' || reason === 'conflict') {
    return new BillingMutationError('stale-subscription')
  }
  if (reason === 'invalid' || reason === 'invalid-transition' || reason === 'not-found') {
    return new BillingMutationError('invalid-state')
  }
  if (reason === 'unavailable' || reason === 'session') {
    return new BillingMutationError('storage')
  }
  return new BillingMutationError('invalid-state')
}

function checkoutFailure(reason: BillingFailureReason): BillingPaymentError {
  if (reason === 'unconfigured-pricing' || reason === 'unsupported-currency') {
    return new BillingPaymentError('unconfigured-pricing')
  }
  if (reason === 'provider-unavailable') {
    return new BillingPaymentError('provider-unavailable')
  }
  if (reason === 'ambiguous-provider-outcome') {
    return new BillingPaymentError('ambiguous')
  }
  if (reason === 'conflict') {
    return new BillingPaymentError('conflict')
  }
  if (reason === 'invalid-transition' || reason === 'free-plan' || reason === 'ineligible') {
    return new BillingPaymentError('ineligible')
  }
  if (reason === 'not-found') {
    return new BillingPaymentError('not-found')
  }
  return new BillingPaymentError('storage')
}

async function loadRecord(accountId: string): Promise<AccountBillingRecord> {
  const result = await getBillingSummaryFn()
  if (!result.ok) {
    throw readFailure(result.reason)
  }
  return toAccountBillingRecord(result.summary, accountId)
}

function requireSummary(
  result: { ok: true; summary: BillingSummary } | { ok: false; reason: BillingFailureReason },
): BillingSummary {
  if (!result.ok) {
    throw mutationFailure(result.reason)
  }
  return result.summary
}

function requirePaymentStatus(
  result: PaymentStatusResult,
): Extract<PaymentStatusResult, { ok: true }> {
  if (!result.ok) {
    throw new BillingPaymentError(
      result.reason === 'not-found' ? 'not-found' : 'status-unavailable',
    )
  }
  return result
}

export const serverBillingService: BillingService = {
  async getBilling(request: GetBillingRequest) {
    return loadRecord(request.accountId)
  },

  async listTransactions(_request: ListBillingTransactionsRequest) {
    const result = await getBillingSummaryFn()
    if (!result.ok) {
      throw new BillingHistoryError()
    }
    return result.summary.paymentHistory.map(toTransaction)
  },

  async cancelSubscription(request: CancelSubscriptionRequest) {
    const result = await cancelSubscriptionFn({
      data: { expectedRevision: request.expectedRevision },
    })
    const summary = requireSummary(result)
    return toAccountBillingRecord(summary, request.accountId)
  },

  async resumeSubscription(request: ResumeSubscriptionRequest) {
    const result = await resumeSubscriptionFn({
      data: { expectedRevision: request.expectedRevision },
    })
    const summary = requireSummary(result)
    return toAccountBillingRecord(summary, request.accountId)
  },

  async schedulePlanChange(request: SchedulePlanChangeRequest) {
    const result = await schedulePlanChangeFn({
      data: {
        targetPlanId: request.targetPlanId,
        expectedRevision: request.expectedRevision,
      },
    })
    const summary = requireSummary(result)
    return toAccountBillingRecord(summary, request.accountId)
  },

  async commitUsage(request: CommitUsageRequest): Promise<CommitUsageResult> {
    // Commercial usage is reserved and settled server-side around real AI
    // operations; the browser can never commit usage.
    throw new BillingUsageError(request.amount > 0 ? 'usage-unavailable' : 'invalid-amount')
  },

  async createCheckoutPayment(
    request: CreateCheckoutPaymentRequest,
  ): Promise<CreateCheckoutPaymentResult> {
    const intent = request.intent
    if (intent.purpose === 'extra-usage') {
      // Top-up purchasing is not an approved P12 capability.
      throw new BillingPaymentError('ineligible')
    }
    if (!intent.targetPlanId) {
      throw new BillingPaymentError('ineligible')
    }
    const interval: BillingInterval = intent.billingInterval ?? 'monthly'
    const result: CheckoutOrderResult = await createCheckoutOrderFn({
      data: {
        planId: intent.targetPlanId,
        billingInterval: interval,
        idempotencyKey: intent.id,
      },
    })
    if (!result.ok) {
      throw checkoutFailure(result.reason)
    }
    const billing = await loadRecord(request.accountId)
    const historyItem: PaymentHistoryItem = {
      id: result.order.orderId,
      planId: result.order.planId,
      billingInterval: result.order.billingInterval,
      purpose:
        intent.purpose === 'renew'
          ? 'renew'
          : intent.purpose === 'upgrade'
            ? 'upgrade'
            : 'subscribe',
      amount: result.order.amount,
      currency: result.order.currency,
      status: result.order.status,
      activationStatus: 'pending',
      providerOrderId: result.order.providerOrderId,
      createdAt: billing.updatedAt,
      paidAt: null,
    }
    return {
      billing,
      payment: toPayment(historyItem, request.accountId),
      quote: toQuote(historyItem, request.accountId),
      snap: result.snap
        ? {
            token: result.order.snapToken ?? '',
            redirectUrl: result.order.redirectUrl,
            clientKey: result.snap.clientKey,
            isProduction: result.snap.isProduction,
          }
        : null,
    }
  },

  async checkPaymentStatus(request: CheckPaymentStatusRequest) {
    await requirePaymentStatus(await syncPaymentStatusFn({ data: { orderId: request.paymentId } }))
    return loadRecord(request.accountId)
  },

  async fulfillPayment(request: FulfillPaymentRequest) {
    // Activation is atomic on the server after verified payment evidence; this
    // only refreshes the canonical record.
    requirePaymentStatus(await getPaymentStatusFn({ data: { orderId: request.paymentId } }))
    return loadRecord(request.accountId)
  },

  async updatePaymentMethod(_request: UpdatePaymentMethodRequest) {
    // Midtrans Snap collects payment details; there is no stored card to update.
    throw new BillingPaymentError('method-update-failed')
  },
}
