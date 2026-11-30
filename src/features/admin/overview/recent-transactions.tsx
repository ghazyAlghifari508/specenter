import { Link } from '@tanstack/react-router'
import type { TransactionStatus } from '@/features/billing/domain/billing-schema'
import type { AdminTransactionSummary } from '../domain/admin-schema'
import { AdminDataTable, type AdminTableColumn } from '../shared/admin-data-table'
import { formatAdminDate, formatAdminMoney } from './admin-format'
import { adminTransactionStatusLabel } from './overview-selectors'

const STATUS_CLASS: Record<TransactionStatus, string> = {
  paid: 'text-foreground',
  pending: 'text-foreground-secondary',
  failed: 'text-danger-text',
  expired: 'text-danger-text',
  refunded: 'text-foreground-secondary',
}

const COLUMNS: readonly AdminTableColumn<AdminTransactionSummary>[] = [
  {
    id: 'user',
    header: 'User',
    cell: (transaction) => transaction.userDisplayName,
  },
  {
    id: 'plan',
    header: 'Plan',
    cell: (transaction) => transaction.description,
  },
  {
    id: 'amount',
    header: 'Amount',
    align: 'right',
    cell: (transaction) => formatAdminMoney(transaction.amount, 2),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (transaction) => (
      <span className={STATUS_CLASS[transaction.status]}>
        {adminTransactionStatusLabel(transaction.status)}
      </span>
    ),
  },
  {
    id: 'date',
    header: 'Date',
    align: 'right',
    cell: (transaction) => formatAdminDate(transaction.occurredAt),
  },
]

/**
 * Source-aligned recent platform transactions. Ordering is deterministic
 * newest-first; the limit is three by default and the full list belongs to F23.
 */
export function RecentTransactions({
  transactions,
}: {
  transactions: readonly AdminTransactionSummary[]
}) {
  return (
    <section aria-labelledby="admin-recent-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="admin-recent-heading"
          className="text-[15px] leading-[20px] font-medium text-foreground"
        >
          Recent transactions
        </h2>
        <Link
          to="/admin/transactions"
          className="text-[13px] leading-[18px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          View all transactions
        </Link>
      </div>

      <AdminDataTable
        columns={COLUMNS}
        rows={transactions}
        getRowId={(transaction) => transaction.id}
        caption="Most recent platform transactions"
        emptyState={{
          title: 'No transactions yet.',
          description: 'Platform transactions will appear here once users subscribe.',
        }}
      />
    </section>
  )
}
