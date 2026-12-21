import { Link } from '@tanstack/react-router'
import { Skeleton } from '@/components/ui/loading'
import { formatMoney } from '@/features/billing/domain/billing-catalog'
import type {
  AccountBillingRecord,
  BillingTransaction,
  TransactionStatus,
} from '@/features/billing/domain/billing-schema'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import { useBillingHistoryQuery } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { cn } from '@/lib/cn'
import { BillingHistoryError } from './billing-recovery'

const STATUS_LABEL: Record<TransactionStatus, string> = {
  paid: 'Paid',
  pending: 'Pending',
  failed: 'Failed',
  expired: 'Expired',
  refunded: 'Refunded',
}

function statusClass(status: TransactionStatus): string {
  if (status === 'failed') return 'text-danger-text'
  if (status === 'pending') return 'text-warning'
  if (status === 'expired') return 'text-foreground-muted'
  return 'text-foreground'
}

function amountLabel(transaction: BillingTransaction): string {
  if (transaction.amount) {
    return formatMoney(transaction.amount)
  }
  if (transaction.status === 'paid') {
    return 'Paid invoice'
  }
  return '—'
}

function InvoiceCell({ transaction }: { transaction: BillingTransaction }) {
  if (!transaction.invoiceAvailable || !transaction.invoiceId) {
    return <span className="text-foreground-muted">—</span>
  }
  return (
    <Link
      to="/settings/billing/invoices/$invoiceId"
      params={{ invoiceId: transaction.invoiceId }}
      className="text-[12px] font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      aria-label={`View invoice for ${transaction.description}`}
    >
      View
    </Link>
  )
}

export function BillingHistorySummary({
  billing,
  billingService = serverBillingService,
}: {
  billing: AccountBillingRecord
  billingService?: BillingService
}) {
  const query = useBillingHistoryQuery(billing.accountId, billingService)
  const subscriptionActive =
    billing.subscription.status === 'active' || billing.subscription.status === 'ending'
  const transactions = query.data ?? []

  return (
    <section aria-labelledby="billing-history-heading" className="flex flex-col gap-3">
      <h2
        id="billing-history-heading"
        className="text-[16px] font-semibold leading-[22px] text-foreground"
      >
        Billing history
      </h2>

      {query.isPending ? (
        <div
          aria-busy="true"
          className="flex flex-col gap-1 rounded-[10px] border border-border bg-surface p-4"
        >
          <p className="sr-only" role="status">
            Loading billing history.
          </p>
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : query.isError ? (
        <BillingHistoryError
          subscriptionActive={subscriptionActive}
          onRetry={() => {
            void query.refetch()
          }}
          isRetrying={query.isFetching}
        />
      ) : (
        <div className="overflow-hidden rounded-[10px] border border-border bg-surface">
          <table className="hidden w-full table-fixed border-collapse md:table">
            <caption className="sr-only">Billing transactions for this account</caption>
            <thead>
              <tr className="bg-surface-subtle text-left text-[12px] font-medium text-foreground-muted">
                <th scope="col" className="w-[120px] px-[18px] py-2.5 lg:w-[130px]">
                  Date
                </th>
                <th scope="col" className="px-[18px] py-2.5">
                  Description
                </th>
                <th scope="col" className="w-[100px] px-[18px] py-2.5 lg:w-[110px]">
                  Amount
                </th>
                <th scope="col" className="w-[90px] px-[18px] py-2.5 lg:w-[100px]">
                  Status
                </th>
                <th scope="col" className="w-[64px] px-[18px] py-2.5">
                  Invoice
                </th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr className="border-t border-border">
                  <td
                    colSpan={5}
                    className="px-[18px] py-6 text-center text-[13px] leading-[18px] text-foreground-secondary"
                  >
                    No transactions yet.
                  </td>
                </tr>
              ) : (
                transactions.map((transaction) => (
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
                    <td className="px-[18px] py-3.5 text-foreground">{amountLabel(transaction)}</td>
                    <td
                      className={cn(
                        'px-[18px] py-3.5 text-[12px] font-medium',
                        statusClass(transaction.status),
                      )}
                    >
                      {STATUS_LABEL[transaction.status]}
                    </td>
                    <td className="px-[18px] py-3.5">
                      <InvoiceCell transaction={transaction} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <ul className="flex flex-col md:hidden">
            {transactions.length === 0 ? (
              <li className="px-4 py-5 text-center text-[13px] leading-[18px] text-foreground-secondary">
                No transactions yet.
              </li>
            ) : (
              transactions.map((transaction) => (
                <li
                  key={transaction.id}
                  className="flex flex-col gap-1.5 border-b border-border px-4 py-3.5 last:border-b-0"
                >
                  <p className="text-[13px] font-medium leading-[17px] text-foreground">
                    {formatBillingDate(transaction.occurredAt) ?? '—'} — {transaction.description}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-4">
                    <span className={cn('font-medium', statusClass(transaction.status))}>
                      {STATUS_LABEL[transaction.status]} — {amountLabel(transaction)}
                    </span>
                    <InvoiceCell transaction={transaction} />
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      {transactions.length > 0 ? (
        <div>
          <Link
            to="/settings/billing/history"
            className="text-[12px] font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            View all transactions
          </Link>
        </div>
      ) : null}
    </section>
  )
}
