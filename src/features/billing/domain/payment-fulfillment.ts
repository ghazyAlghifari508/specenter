import { getDemoMonthlyAllowance } from './billing-catalog'
import type {
  AccountBillingRecord,
  BillingTransaction,
  CheckoutQuote,
  DemoInvoice,
  FulfillmentStatus,
  MockPayment,
} from './billing-schema'
import { canUseExtraUsage, addUtcMonths, monthPeriodId } from './usage-policy'
import type { BillingInterval } from './billing-schema'

function ensureTransaction(
  billing: AccountBillingRecord,
  payment: MockPayment,
): BillingTransaction | null {
  return billing.transactions.find((item) => item.id === payment.transactionId) ?? null
}

function replaceTransaction(
  billing: AccountBillingRecord,
  transaction: BillingTransaction,
): BillingTransaction[] {
  return billing.transactions.map((item) => (item.id === transaction.id ? transaction : item))
}

function addInterval(now: Date, interval: BillingInterval | null): string {
  return addUtcMonths(now.toISOString(), interval === 'yearly' ? 12 : 1)
}

export function createInvoiceForConfirmedPayment(input: {
  billing: AccountBillingRecord
  payment: MockPayment
  quote: CheckoutQuote
  billedTo: { name: string; email: string }
  now: Date
}): AccountBillingRecord {
  const { billing, payment, quote, billedTo, now } = input
  if (payment.invoiceId) {
    return billing
  }
  const invoice: DemoInvoice = {
    id: `invoice-${payment.id}`,
    accountId: billing.accountId,
    transactionId: payment.transactionId,
    paymentDate: payment.confirmedAt ?? now.toISOString(),
    billedToName: billedTo.name,
    billedToEmail: billedTo.email,
    description: quote.description,
    amount: quote.total,
    createdAt: now.toISOString(),
    simulated: true,
  }
  const transaction = ensureTransaction(billing, payment)
  return {
    ...billing,
    transactions: transaction
      ? replaceTransaction(billing, {
          ...transaction,
          status: 'paid',
          paymentId: payment.id,
          purpose: quote.purpose,
          fulfillmentStatus: payment.fulfillmentStatus,
          invoiceId: invoice.id,
          invoiceAvailable: true,
          amount: quote.total,
        })
      : billing.transactions,
    invoices: [...billing.invoices, invoice],
    payments: billing.payments.map((item) =>
      item.id === payment.id
        ? { ...item, invoiceId: invoice.id, revision: item.revision + 1 }
        : item,
    ),
    updatedAt: now.toISOString(),
  }
}

export interface FulfillmentResult {
  record: AccountBillingRecord
  status: FulfillmentStatus
}

/**
 * Shared fulfillment boundary. A confirmed payment is applied at most once.
 * Subscription conflicts are marked requires-review instead of overwriting a
 * newer subscription state; extra usage is additive and never touches the plan.
 */
export function applyPaymentFulfillment(input: {
  billing: AccountBillingRecord
  payment: MockPayment
  now: Date
}): FulfillmentResult {
  const { billing, payment, now } = input
  if (payment.fulfillmentStatus === 'applied') {
    return { record: billing, status: 'applied' }
  }
  if (payment.fulfillmentStatus === 'requires-review') {
    return { record: billing, status: 'requires-review' }
  }
  if (payment.status !== 'confirmed') {
    return { record: billing, status: 'not-started' }
  }

  const quote = billing.quotes.find((item) => item.id === payment.quoteId)
  const currentPayment = billing.payments.find((item) => item.id === payment.id)
  const transaction = ensureTransaction(billing, payment)
  if (!quote || !currentPayment || !transaction) {
    return { record: billing, status: 'requires-review' }
  }

  let status: FulfillmentStatus = 'applied'
  let subscription = billing.subscription
  let usage = billing.usage

  if (quote.purpose === 'extra-usage') {
    if (!canUseExtraUsage(billing) || !quote.extraUsageQuantity) {
      status = 'requires-review'
    } else {
      usage = {
        ...usage,
        extraGranted: usage.extraGranted + quote.extraUsageQuantity,
        revision: usage.revision + 1,
      }
    }
  } else {
    const revisionMatches = subscription.revision === payment.intentSubscriptionRevision
    if (!revisionMatches) {
      status = 'requires-review'
    } else if (quote.purpose === 'upgrade') {
      if (
        subscription.status !== 'active' ||
        !quote.targetPlanId ||
        subscription.planId === quote.targetPlanId
      ) {
        status = 'requires-review'
      } else {
        subscription = {
          ...subscription,
          planId: quote.targetPlanId,
          status: 'active',
          billingInterval: quote.billingInterval ?? subscription.billingInterval,
          cancelAtPeriodEnd: false,
          scheduledPlanId: null,
          revision: subscription.revision + 1,
        }
        usage = {
          ...usage,
          status: 'available',
          monthlyGranted: getDemoMonthlyAllowance(quote.targetPlanId),
          revision: usage.revision + 1,
        }
      }
    } else if (subscription.status !== 'free' && subscription.status !== 'expired') {
      status = 'requires-review'
    } else if (quote.targetPlanId) {
      subscription = {
        ...subscription,
        planId: quote.targetPlanId,
        status: 'active',
        billingInterval: quote.billingInterval ?? 'monthly',
        periodStart: now.toISOString(),
        periodEnd: addInterval(now, quote.billingInterval),
        cancelAtPeriodEnd: false,
        scheduledPlanId: null,
        revision: subscription.revision + 1,
      }
      usage = {
        ...usage,
        status: 'available',
        monthlyGranted: getDemoMonthlyAllowance(quote.targetPlanId),
        monthlyUsed: 0,
        monthlyResetAt: addUtcMonths(now.toISOString(), 1),
        periodId: monthPeriodId(now.toISOString()),
        revision: usage.revision + 1,
      }
    }
  }

  const applied = status === 'applied'
  const updatedPayment: MockPayment = {
    ...currentPayment,
    fulfillmentStatus: status,
    fulfilledAt: applied ? now.toISOString() : null,
    revision: currentPayment.revision + 1,
  }
  const updatedTransaction: BillingTransaction = {
    ...transaction,
    status: 'paid',
    paymentId: updatedPayment.id,
    purpose: quote.purpose,
    fulfillmentStatus: status,
    invoiceId: updatedPayment.invoiceId,
    invoiceAvailable: Boolean(updatedPayment.invoiceId),
    amount: quote.total,
  }

  return {
    record: {
      ...billing,
      subscription,
      usage,
      payments: billing.payments.map((item) =>
        item.id === updatedPayment.id ? updatedPayment : item,
      ),
      transactions: replaceTransaction(billing, updatedTransaction),
      updatedAt: now.toISOString(),
    },
    status,
  }
}
