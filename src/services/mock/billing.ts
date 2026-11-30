import { getDemoMonthlyAllowance } from '@/features/billing/domain/billing-catalog'
import { buildCheckoutQuote } from '@/features/billing/domain/checkout-quote'
import { createCheckoutIntent } from '@/features/billing/domain/checkout-intent'
import {
  applyPaymentFulfillment,
  createInvoiceForConfirmedPayment,
} from '@/features/billing/domain/payment-fulfillment'
import { createFreeBillingRecord } from '@/features/billing/domain/billing-fixtures'
import {
  hasActivePaidEntitlement,
  type AccountBillingRecord,
} from '@/features/billing/domain/billing-schema'
import {
  cancelSubscriptionAtPeriodEnd,
  expireSubscriptionAtBoundary,
  resumeSubscription,
  scheduleDowngrade,
} from '@/features/billing/domain/subscription-policy'
import {
  allocateUsage,
  applyMonthlyReset,
  canUseExtraUsage,
  computeUsageNumbers,
  resolveUsageDecision,
} from '@/features/billing/domain/usage-policy'
import {
  BillingHistoryError,
  BillingMutationError,
  BillingPaymentError,
  BillingReadError,
  BillingUsageError,
  type BillingService,
  type CancelSubscriptionRequest,
  type CommitUsageRequest,
  type CommitUsageResult,
  type GetBillingRequest,
  type ListBillingTransactionsRequest,
  type ResumeSubscriptionRequest,
  type SchedulePlanChangeRequest,
  type CheckPaymentStatusRequest,
  type CreateCheckoutPaymentRequest,
  type CreateCheckoutPaymentResult,
  type FulfillPaymentRequest,
  type UpdatePaymentMethodRequest,
} from '@/services/billing'
import { mockPaymentProvider, type MockPaymentOutcome } from './mock-payment-provider'
import { loadPersistedSession } from './session-storage'
import { readBillingRecord, writeBillingRecord } from './billing-store'

export interface MockBillingServiceOptions {
  delayMs?: number
  clock?: () => Date
  readOutcome?: 'success' | 'failure'
  historyOutcome?: 'success' | 'failure'
  mutationOutcome?: 'success' | 'failure'
  usageOutcome?: 'success' | 'failure'
  paymentOutcome?: MockPaymentOutcome
  fulfillmentOutcome?: 'success' | 'failure'
  paymentMethodOutcome?: 'success' | 'failure'
  requireSession?: boolean
}

const DEFAULT_DELAY_MS = 0

function wait(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function reconcileLifecycle(
  record: AccountBillingRecord,
  now: Date,
): { record: AccountBillingRecord; changed: boolean } {
  const expired = expireSubscriptionAtBoundary(record.subscription, record.usage, now)
  const subscription = expired.subscription
  const usage = applyMonthlyReset(expired.usage, {
    now,
    planId: subscription.planId,
    allowance: getDemoMonthlyAllowance(subscription.planId),
    entitlementActive: hasActivePaidEntitlement(subscription),
  })
  const changed = subscription !== record.subscription || usage !== record.usage
  if (!changed) {
    return { record, changed }
  }
  return {
    record: { ...record, subscription, usage, updatedAt: now.toISOString() },
    changed,
  }
}

export function createMockBillingService(options: MockBillingServiceOptions = {}): BillingService {
  const clock = options.clock ?? (() => new Date())

  function resolveDelay(requestDelay?: number): number {
    return requestDelay ?? options.delayMs ?? DEFAULT_DELAY_MS
  }

  function hasCurrentAccount(accountId: string): boolean {
    if (options.requireSession === false) {
      return true
    }
    const loaded = loadPersistedSession()
    return loaded.status === 'ok' && loaded.session.user?.id === accountId
  }

  function loadReconciled(accountId: string): AccountBillingRecord {
    const now = clock()
    const existing = readBillingRecord(accountId)
    const base = existing ?? createFreeBillingRecord(accountId, now.toISOString())
    const reconciled = reconcileLifecycle(base, now)
    if (existing && reconciled.changed) {
      writeBillingRecord(reconciled.record)
    }
    return reconciled.record
  }

  return {
    async getBilling(request: GetBillingRequest): Promise<AccountBillingRecord> {
      await wait(resolveDelay(request.delayMs))
      if (options.readOutcome === 'failure' || !hasCurrentAccount(request.accountId)) {
        throw new BillingReadError('unavailable')
      }
      return loadReconciled(request.accountId)
    },

    async listTransactions(
      request: ListBillingTransactionsRequest,
    ): Promise<AccountBillingRecord['transactions']> {
      await wait(resolveDelay(request.delayMs))
      if (options.historyOutcome === 'failure' || !hasCurrentAccount(request.accountId)) {
        throw new BillingHistoryError()
      }
      const record = readBillingRecord(request.accountId)
      return record?.transactions ?? []
    },

    async cancelSubscription(request: CancelSubscriptionRequest): Promise<AccountBillingRecord> {
      await wait(resolveDelay(request.delayMs))
      if (options.mutationOutcome === 'failure') {
        throw new BillingMutationError('storage')
      }
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingMutationError('stale-subscription')
      }
      const current = loadReconciled(request.accountId)
      if (current.subscription.revision !== request.expectedRevision) {
        throw new BillingMutationError('stale-subscription')
      }
      const next = cancelSubscriptionAtPeriodEnd(current.subscription)
      if (!next) {
        throw new BillingMutationError('invalid-state')
      }
      const updated = { ...current, subscription: next, updatedAt: clock().toISOString() }
      if (!writeBillingRecord(updated)) {
        throw new BillingMutationError('storage')
      }
      return updated
    },

    async resumeSubscription(request: ResumeSubscriptionRequest): Promise<AccountBillingRecord> {
      await wait(resolveDelay(request.delayMs))
      if (options.mutationOutcome === 'failure') {
        throw new BillingMutationError('storage')
      }
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingMutationError('stale-subscription')
      }
      const current = loadReconciled(request.accountId)
      if (current.subscription.revision !== request.expectedRevision) {
        throw new BillingMutationError('stale-subscription')
      }
      const next = resumeSubscription(current.subscription, clock())
      if (!next) {
        throw new BillingMutationError('invalid-state')
      }
      const updated = { ...current, subscription: next, updatedAt: clock().toISOString() }
      if (!writeBillingRecord(updated)) {
        throw new BillingMutationError('storage')
      }
      return updated
    },

    async schedulePlanChange(request: SchedulePlanChangeRequest): Promise<AccountBillingRecord> {
      await wait(resolveDelay(request.delayMs))
      if (options.mutationOutcome === 'failure') {
        throw new BillingMutationError('storage')
      }
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingMutationError('stale-subscription')
      }
      const current = loadReconciled(request.accountId)
      if (current.subscription.revision !== request.expectedRevision) {
        throw new BillingMutationError('stale-subscription')
      }
      const next = scheduleDowngrade(current.subscription, request.targetPlanId)
      if (!next) {
        throw new BillingMutationError('invalid-state')
      }
      const updated = { ...current, subscription: next, updatedAt: clock().toISOString() }
      if (!writeBillingRecord(updated)) {
        throw new BillingMutationError('storage')
      }
      return updated
    },

    async commitUsage(request: CommitUsageRequest): Promise<CommitUsageResult> {
      await wait(resolveDelay(request.delayMs))
      if (options.usageOutcome === 'failure') {
        throw new BillingUsageError('storage')
      }
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingUsageError('stale-usage')
      }
      const current = loadReconciled(request.accountId)
      if (current.usage.revision !== request.expectedUsageRevision) {
        throw new BillingUsageError('stale-usage')
      }

      if (current.usage.consumedOperationIds.includes(request.operationId)) {
        const numbers = computeUsageNumbers(current.usage)
        return {
          billing: current,
          duplicate: true,
          allocation: {
            allowed: true,
            monthlyAllocation: 0,
            extraAllocation: 0,
            monthlyRemainingAfter: numbers?.monthlyRemaining ?? 0,
            extraRemainingAfter: numbers?.extraRemaining ?? 0,
          },
        }
      }

      const decision = resolveUsageDecision(current, request.amount)
      if (!decision.allowed) {
        throw new BillingUsageError(decision.reason)
      }
      const numbers = computeUsageNumbers(current.usage)
      if (!numbers) {
        throw new BillingUsageError('usage-unavailable')
      }
      const allocation = allocateUsage({
        requested: request.amount,
        monthlyRemaining: numbers.monthlyRemaining,
        extraRemaining: numbers.extraRemaining,
        extraEligible: canUseExtraUsage(current),
      })
      if (!allocation.allowed) {
        throw new BillingUsageError(
          allocation.reason === 'insufficient-usage' ? 'insufficient-usage' : 'invalid-amount',
        )
      }

      const consumedOperationIds = [
        ...current.usage.consumedOperationIds,
        request.operationId,
      ].slice(-200)
      const updated: AccountBillingRecord = {
        ...current,
        usage: {
          ...current.usage,
          monthlyUsed: current.usage.monthlyUsed + allocation.monthlyAllocation,
          extraUsed: current.usage.extraUsed + allocation.extraAllocation,
          revision: current.usage.revision + 1,
          consumedOperationIds,
        },
        updatedAt: clock().toISOString(),
      }
      if (!writeBillingRecord(updated)) {
        throw new BillingUsageError('storage')
      }
      return { billing: updated, allocation, duplicate: false }
    },

    async createCheckoutPayment(
      request: CreateCheckoutPaymentRequest,
    ): Promise<CreateCheckoutPaymentResult> {
      await wait(resolveDelay(request.delayMs))
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingPaymentError('ineligible')
      }
      const current = loadReconciled(request.accountId)
      const existing = current.payments.find(
        (payment) =>
          payment.intentId === request.intent.id &&
          (payment.status === 'pending' || payment.status === 'confirmed'),
      )
      if (existing) {
        const existingQuote = current.quotes.find((quote) => quote.id === existing.quoteId)
        if (existingQuote) {
          return { billing: current, payment: existing, quote: existingQuote }
        }
      }

      const intent = request.intent
      try {
        createCheckoutIntent({
          billing: current,
          now: clock(),
          request:
            intent.purpose === 'extra-usage'
              ? {
                  accountId: request.accountId,
                  purpose: 'extra-usage',
                  packageId: intent.extraUsagePackageId ?? '',
                  expectedSubscriptionRevision: intent.subscriptionRevision,
                }
              : {
                  accountId: request.accountId,
                  purpose: intent.purpose,
                  targetPlanId: intent.targetPlanId === 'max' ? 'max' : 'pro',
                  billingInterval: intent.billingInterval,
                  expectedSubscriptionRevision: intent.subscriptionRevision,
                },
        })
      } catch {
        throw new BillingPaymentError('ineligible')
      }

      const quoteResult = buildCheckoutQuote({ intent, billing: current, now: clock() })
      if (!quoteResult.ok) {
        throw new BillingPaymentError(
          quoteResult.reason === 'quote-unavailable' ? 'quote-unavailable' : 'ineligible',
        )
      }
      const quote = quoteResult.quote
      const now = clock()
      const transactionId = `tx-${quote.id}`
      const payment = mockPaymentProvider.createPayment({
        accountId: request.accountId,
        intent,
        quote,
        transactionId,
        now,
      })
      const transaction = {
        id: transactionId,
        occurredAt: now.toISOString(),
        description: quote.description,
        kind:
          intent.purpose === 'extra-usage'
            ? ('extra-usage' as const)
            : intent.purpose === 'renew'
              ? ('subscription-renewal' as const)
              : ('subscription-purchase' as const),
        amount: quote.total,
        status: 'pending' as const,
        invoiceId: null,
        invoiceAvailable: false,
        paymentId: payment.id,
        purpose: quote.purpose,
        fulfillmentStatus: 'not-started' as const,
      }
      const updated: AccountBillingRecord = {
        ...current,
        quotes: [...current.quotes, quote],
        payments: [...current.payments, payment],
        transactions: [transaction, ...current.transactions],
        updatedAt: now.toISOString(),
      }
      if (!writeBillingRecord(updated)) {
        throw new BillingPaymentError('storage')
      }
      return { billing: updated, payment, quote }
    },

    async checkPaymentStatus(request: CheckPaymentStatusRequest): Promise<AccountBillingRecord> {
      await wait(resolveDelay(request.delayMs))
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingPaymentError('ineligible')
      }
      const current = loadReconciled(request.accountId)
      const payment = current.payments.find((item) => item.id === request.paymentId)
      if (!payment) {
        throw new BillingPaymentError('not-found')
      }
      const now = clock()
      const result = mockPaymentProvider.checkPaymentStatus({
        payment,
        outcome: options.paymentOutcome ?? 'confirm',
        now,
      })
      if (!result) {
        throw new BillingPaymentError('status-unavailable')
      }
      if (result.status === payment.status) {
        return current
      }

      const quote = current.quotes.find((item) => item.id === payment.quoteId)
      let updated: AccountBillingRecord = {
        ...current,
        payments: current.payments.map((item) =>
          item.id === result.id
            ? {
                ...result,
                fulfillmentStatus:
                  result.status === 'confirmed' ? 'pending' : result.fulfillmentStatus,
              }
            : item,
        ),
        transactions: current.transactions.map((transaction) =>
          transaction.id === result.transactionId
            ? {
                ...transaction,
                status: result.status === 'confirmed' ? 'paid' : result.status,
                paymentId: result.id,
                purpose: result.purpose,
                fulfillmentStatus: result.fulfillmentStatus,
              }
            : transaction,
        ),
        updatedAt: now.toISOString(),
      }

      if (result.status === 'confirmed' && quote) {
        const loaded = loadPersistedSession()
        if (loaded.status !== 'ok' || !loaded.session.user) {
          throw new BillingPaymentError('ineligible')
        }
        updated = createInvoiceForConfirmedPayment({
          billing: updated,
          payment: {
            ...result,
            confirmedAt: result.confirmedAt ?? now.toISOString(),
            fulfillmentStatus: 'pending',
          },
          quote,
          billedTo: {
            name: loaded.session.user.displayName,
            email: loaded.session.user.email,
          },
          now,
        })
      }

      if (!writeBillingRecord(updated)) {
        throw new BillingPaymentError('storage')
      }
      return updated
    },

    async fulfillPayment(request: FulfillPaymentRequest): Promise<AccountBillingRecord> {
      await wait(resolveDelay(request.delayMs))
      if (options.fulfillmentOutcome === 'failure') {
        throw new BillingPaymentError('fulfillment-failed')
      }
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingPaymentError('ineligible')
      }
      const current = loadReconciled(request.accountId)
      const payment = current.payments.find((item) => item.id === request.paymentId)
      if (!payment) {
        throw new BillingPaymentError('not-found')
      }
      if (payment.fulfillmentStatus === 'applied') {
        return current
      }
      if (payment.status !== 'confirmed') {
        throw new BillingPaymentError('not-confirmed')
      }
      const result = applyPaymentFulfillment({ billing: current, payment, now: clock() })
      if (result.status === 'not-started') {
        throw new BillingPaymentError('not-confirmed')
      }
      if (!writeBillingRecord(result.record)) {
        throw new BillingPaymentError('storage')
      }
      return result.record
    },

    async updatePaymentMethod(request: UpdatePaymentMethodRequest): Promise<AccountBillingRecord> {
      await wait(resolveDelay(request.delayMs))
      if (options.paymentMethodOutcome === 'failure') {
        throw new BillingPaymentError('method-update-failed')
      }
      if (!hasCurrentAccount(request.accountId)) {
        throw new BillingPaymentError('ineligible')
      }
      const current = loadReconciled(request.accountId)
      const updated: AccountBillingRecord = {
        ...current,
        paymentMethod: {
          id: 'pm-demo-visa-1881',
          type: 'card',
          brand: 'visa',
          maskedDigits: '1881',
          expiryMonth: 9,
          expiryYear: 2029,
          isDefault: true,
        },
        updatedAt: clock().toISOString(),
      }
      if (!writeBillingRecord(updated)) {
        throw new BillingPaymentError('storage')
      }
      return updated
    },
  }
}

export const mockBillingService: BillingService = createMockBillingService()
