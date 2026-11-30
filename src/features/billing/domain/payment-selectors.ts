import type {
  AccountBillingRecord,
  BillingTransaction,
  CheckoutQuote,
  DemoInvoice,
  MockPayment,
  PaymentStatus,
} from './billing-schema'

export function findPayment(billing: AccountBillingRecord, paymentId: string): MockPayment | null {
  return billing.payments.find((payment) => payment.id === paymentId) ?? null
}

export function findPaymentByTransactionId(
  billing: AccountBillingRecord,
  transactionId: string,
): MockPayment | null {
  return billing.payments.find((payment) => payment.transactionId === transactionId) ?? null
}

export function findQuote(billing: AccountBillingRecord, quoteId: string): CheckoutQuote | null {
  return billing.quotes.find((quote) => quote.id === quoteId) ?? null
}

export function findInvoice(billing: AccountBillingRecord, invoiceId: string): DemoInvoice | null {
  return billing.invoices.find((invoice) => invoice.id === invoiceId) ?? null
}

export function paymentStatusLabel(status: PaymentStatus): string {
  if (status === 'confirmed') return 'Paid'
  if (status === 'pending') return 'Pending'
  if (status === 'failed') return 'Failed'
  return 'Expired'
}

export function sortTransactionsNewestFirst(
  transactions: readonly BillingTransaction[],
): BillingTransaction[] {
  return [...transactions].sort(
    (left, right) =>
      Date.parse(right.occurredAt) - Date.parse(left.occurredAt) || right.id.localeCompare(left.id),
  )
}

export interface TransactionPage {
  rows: BillingTransaction[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  firstIndex: number
  lastIndex: number
}

export function paginateTransactions(
  transactions: readonly BillingTransaction[],
  requestedPage: number,
  pageSize = 5,
): TransactionPage {
  const sorted = sortTransactionsNewestFirst(transactions)
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages)
  const start = (page - 1) * pageSize
  const rows = sorted.slice(start, start + pageSize)
  return {
    rows,
    total: sorted.length,
    page,
    pageSize,
    totalPages,
    firstIndex: sorted.length === 0 ? 0 : start + 1,
    lastIndex: start + rows.length,
  }
}
