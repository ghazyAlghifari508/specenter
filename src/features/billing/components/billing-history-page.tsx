import { Link, useNavigate } from '@tanstack/react-router'
import { Button, getButtonClassName } from '@/components/ui/button'
import { SettingsResponsiveNavigation } from '@/components/layout/settings/settings-navigation'
import { Skeleton } from '@/components/ui/loading'
import { EmptyState } from '@/components/ui/empty-state'
import { formatMoney } from '@/features/billing/domain/billing-catalog'
import type {
  BillingTransaction,
  TransactionStatus,
} from '@/features/billing/domain/billing-schema'
import {
  paginateTransactions,
  paymentStatusLabel,
} from '@/features/billing/domain/payment-selectors'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import { useBillingHistoryQuery, useBillingQuery } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { mockBillingService } from '@/services/mock/billing'
import { useMockSessionStore } from '@/stores/mock-session'
import { cn } from '@/lib/cn'
import { BillingHistoryError } from './billing-recovery'
import { BillingTopbar } from './billing-topbar'

const PAGE_SIZE = 5

function statusLabel(transaction: BillingTransaction): string {
  const base = paymentStatusLabel(
    transaction.status === 'paid'
      ? 'confirmed'
      : transaction.status === 'refunded'
        ? 'confirmed'
        : transaction.status,
  )
  if (transaction.status === 'paid' && transaction.fulfillmentStatus === 'pending') {
    return 'Paid — activation pending'
  }
  if (transaction.status === 'paid' && transaction.fulfillmentStatus === 'requires-review') {
    return 'Paid — review'
  }
  return base
}

function statusClass(status: TransactionStatus): string {
  if (status === 'failed') return 'text-danger-text'
  if (status === 'pending') return 'text-warning'
  if (status === 'expired') return 'text-foreground-muted'
  return 'text-foreground'
}

function amountLabel(transaction: BillingTransaction): string {
  if (transaction.amount) return formatMoney(transaction.amount)
  if (transaction.status === 'paid') return 'Paid invoice'
  return '—'
}

function paymentActionLabel(transaction: BillingTransaction): string | null {
  if (!transaction.paymentId) return null
  if (transaction.status === 'pending') return 'Check payment'
  if (transaction.status === 'failed' || transaction.status === 'expired') return 'Payment details'
  if (
    transaction.status === 'paid' &&
    (transaction.fulfillmentStatus === 'pending' ||
      transaction.fulfillmentStatus === 'not-started' ||
      transaction.fulfillmentStatus === 'requires-review')
  ) {
    return 'Activation'
  }
  return null
}

function InvoiceAction({ transaction }: { transaction: BillingTransaction }) {
  if (!transaction.invoiceAvailable || !transaction.invoiceId) {
    return <span className="text-foreground-muted">Unavailable</span>
  }
  return (
    <Link
      to="/settings/billing/invoices/$invoiceId"
      params={{ invoiceId: transaction.invoiceId }}
      className="text-[12px] font-medium text-accent-text hover:underline"
    >
      View invoice
    </Link>
  )
}

function StatusAction({ transaction }: { transaction: BillingTransaction }) {
  const label = statusLabel(transaction)
  const action = paymentActionLabel(transaction)
  const classes = cn('text-[12px] font-medium', statusClass(transaction.status))
  if (!action || !transaction.paymentId) {
    return <span className={classes}>{label}</span>
  }
  return (
    <Link
      to="/settings/billing/payments/$paymentId"
      params={{ paymentId: transaction.paymentId }}
      aria-label={`Open payment status for ${transaction.description}`}
      className={cn(classes, 'underline-offset-2 hover:underline')}
    >
      {label}
    </Link>
  )
}

export function BillingHistoryPage({
  page,
  billingService = mockBillingService,
}: {
  page: number
  billingService?: BillingService
}) {
  const user = useMockSessionStore((state) => state.user)
  const navigate = useNavigate()
  const history = useBillingHistoryQuery(user?.id, billingService)
  const billing = useBillingQuery(user?.id, billingService)
  const transactions = history.data ?? []
  const paged = paginateTransactions(transactions, page, PAGE_SIZE)
  const subscriptionActive =
    billing.data?.subscription.status === 'active' || billing.data?.subscription.status === 'ending'

  function goToPage(nextPage: number) {
    void navigate({
      to: '/settings/billing/history',
      search: { page: nextPage },
    })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <BillingTopbar backLabel="Back to billing" />
      <SettingsResponsiveNavigation />
      <main className="mx-auto flex w-full max-w-[740px] flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
        <header className="flex flex-col gap-1.5">
          <h1 className="text-[22px] font-semibold leading-[29px] tracking-[-0.02em] text-foreground md:text-[26px] md:leading-[34px]">
            Billing history
          </h1>
          <p className="text-[13px] leading-[19px] text-foreground-secondary md:text-[14px] md:leading-[21px]">
            Transactions recorded for the current simulated account.
          </p>
        </header>

        {history.isPending ? (
          <div
            aria-busy="true"
            className="flex flex-col gap-1 rounded-[10px] border border-border bg-surface p-4"
          >
            <p className="sr-only" role="status">
              Loading billing history.
            </p>
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : history.isError ? (
          <BillingHistoryError
            subscriptionActive={subscriptionActive}
            onRetry={() => {
              void history.refetch()
            }}
            isRetrying={history.isFetching}
          />
        ) : transactions.length === 0 ? (
          <div className="rounded-[10px] border border-border bg-surface px-5 py-4">
            <EmptyState size="inline" align="start" title="No transactions yet." />
          </div>
        ) : (
          <>
            <div className="overflow-hidden rounded-[10px] border border-border bg-surface">
              <table className="hidden w-full table-fixed border-collapse md:table">
                <caption className="sr-only">All billing transactions for this account</caption>
                <thead>
                  <tr className="bg-surface-subtle text-left text-[12px] font-medium text-foreground-muted">
                    <th scope="col" className="w-[120px] px-[18px] py-2.5">
                      Date
                    </th>
                    <th scope="col" className="px-[18px] py-2.5">
                      Description
                    </th>
                    <th scope="col" className="w-[96px] px-[18px] py-2.5">
                      Amount
                    </th>
                    <th scope="col" className="w-[160px] px-[18px] py-2.5">
                      Status
                    </th>
                    <th scope="col" className="w-[100px] px-[18px] py-2.5">
                      Invoice
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((transaction) => (
                    <tr
                      key={transaction.id}
                      className="border-t border-border text-[13px] leading-[17px]"
                    >
                      <td className="px-[18px] py-3.5 text-foreground">
                        {formatBillingDate(transaction.occurredAt) ?? '—'}
                      </td>
                      <td className="px-[18px] py-3.5 font-medium text-foreground">
                        {transaction.description}
                      </td>
                      <td className="px-[18px] py-3.5 text-foreground">
                        {amountLabel(transaction)}
                      </td>
                      <td className="px-[18px] py-3.5">
                        <StatusAction transaction={transaction} />
                      </td>
                      <td className="px-[18px] py-3.5">
                        <InvoiceAction transaction={transaction} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="flex flex-col md:hidden">
                {paged.rows.map((transaction) => (
                  <li
                    key={transaction.id}
                    className="flex flex-col gap-1.5 border-b border-border px-4 py-3.5 last:border-b-0"
                  >
                    <p className="text-[13px] font-medium leading-[17px] text-foreground">
                      {formatBillingDate(transaction.occurredAt) ?? '—'} — {transaction.description}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-4">
                      <span className="flex items-center gap-1 font-medium">
                        <StatusAction transaction={transaction} /> — {amountLabel(transaction)}
                      </span>
                      <span className="flex items-center gap-2">
                        <InvoiceAction transaction={transaction} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <nav
              aria-label="Billing history pagination"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-[12px] text-foreground-muted">
                Showing {paged.firstIndex}–{paged.lastIndex} of {paged.total} transactions
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="!h-[35px]"
                  disabled={paged.page <= 1}
                  onClick={() => goToPage(paged.page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="!h-[35px]"
                  disabled={paged.page >= paged.totalPages}
                  onClick={() => goToPage(paged.page + 1)}
                >
                  Next
                </Button>
              </div>
            </nav>
          </>
        )}

        <div>
          <Link to="/settings/billing" className={getButtonClassName({ variant: 'secondary' })}>
            Back to Plan &amp; billing
          </Link>
        </div>
      </main>
    </div>
  )
}
