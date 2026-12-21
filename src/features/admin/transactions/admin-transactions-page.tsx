import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useSessionStore } from '@/stores/session'
import type { TransactionStatus } from '@/features/billing/domain/billing-schema'
import {
  ADMIN_TRANSACTION_SORT_LABELS,
  createDefaultAdminTransactionFilter,
  type AdminTransactionFilter,
  type AdminTransactionKind,
  type AdminTransactionSort,
  type AdminTransactionSummary,
} from '@/features/admin/domain/admin-schema'
import {
  ADMIN_DEFAULT_PAGE_SIZE,
  normalizeAdminPageSize,
} from '@/features/admin/domain/admin-paging'
import {
  formatAdminCount,
  formatAdminDate,
  formatAdminMoney,
} from '@/features/admin/overview/admin-format'
import { adminTransactionStatusLabel } from '@/features/admin/overview/overview-selectors'
import {
  useAdminTransactionsQuery,
  type AdminTransactionsService,
} from '@/features/admin/hooks/use-admin-transactions'
import { AdminDataTable, type AdminTableColumn } from '@/features/admin/shared/admin-data-table'
import {
  AdminFilterSelect,
  AdminPageHeader,
  AdminSearchInput,
} from '@/features/admin/shared/admin-controls'
import { AdminNumberedPagination } from '@/features/admin/shared/numbered-pagination'
import { adminService as defaultAdminService } from '@/services/admin-client'

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'paid', label: 'Status: Paid' },
  { value: 'pending', label: 'Status: Pending' },
  { value: 'failed', label: 'Status: Failed' },
  { value: 'expired', label: 'Status: Expired' },
] as const

const KIND_FILTER_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'subscription-purchase', label: 'Type: Purchase' },
  { value: 'subscription-renewal', label: 'Type: Renewal' },
  { value: 'upgrade', label: 'Type: Upgrade' },
  { value: 'extra-usage', label: 'Type: Extra usage' },
] as const

const DATE_RANGE_OPTIONS = [
  { value: 'any', label: 'Any date' },
  { value: 'last-7-days', label: 'Last 7 days' },
  { value: 'last-30-days', label: 'Last 30 days' },
] as const

const SORT_OPTIONS = [
  { value: 'newest', label: ADMIN_TRANSACTION_SORT_LABELS.newest },
  { value: 'oldest', label: ADMIN_TRANSACTION_SORT_LABELS.oldest },
  { value: 'amount-desc', label: ADMIN_TRANSACTION_SORT_LABELS['amount-desc'] },
] as const

const TRANSACTION_COLUMNS: readonly AdminTableColumn<AdminTransactionSummary>[] = [
  { id: 'id', header: 'Transaction ID', cell: (transaction) => transaction.displayId },
  { id: 'user', header: 'User', cell: (transaction) => transaction.userDisplayName },
  { id: 'plan', header: 'Plan', cell: (transaction) => transaction.description },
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
      <span
        className={
          transaction.status === 'failed' || transaction.status === 'expired'
            ? 'text-danger-text'
            : transaction.status === 'pending'
              ? 'text-foreground-secondary'
              : 'text-foreground'
        }
      >
        {adminTransactionStatusLabel(transaction.status)}
      </span>
    ),
  },
  { id: 'date', header: 'Date', cell: (transaction) => formatAdminDate(transaction.occurredAt) },
  {
    id: 'action',
    header: 'Action',
    cell: (transaction) => (
      <Link
        to="/admin/transactions/$transactionId"
        params={{ transactionId: transaction.id }}
        className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        View
      </Link>
    ),
  },
]

export interface AdminTransactionsPageProps {
  adminService?: AdminTransactionsService
  initialFilter?: Partial<AdminTransactionFilter>
  initialPage?: number
  initialPageSize?: number
}

export function AdminTransactionsPage({
  adminService = defaultAdminService,
  initialFilter,
  initialPage = 1,
  initialPageSize = ADMIN_DEFAULT_PAGE_SIZE,
}: AdminTransactionsPageProps) {
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const [filter, setFilter] = useState<AdminTransactionFilter>({
    ...createDefaultAdminTransactionFilter(),
    ...initialFilter,
  })
  const [page, setPage] = useState(initialPage)
  const [pageSize, setPageSize] = useState(normalizeAdminPageSize(initialPageSize))

  const query = useAdminTransactionsQuery(adminAccountId, filter, page, pageSize, adminService)
  const rows = query.data?.rows ?? []
  const total = query.data?.total ?? 0
  const hasFilter =
    filter.search.trim().length > 0 ||
    filter.status !== null ||
    filter.kind !== null ||
    filter.dateRange !== 'any'

  function updateFilter(patch: Partial<AdminTransactionFilter>) {
    setFilter((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <AdminPageHeader
        title="Transactions"
        meta={
          hasFilter
            ? `${formatAdminCount(total)} matching transactions`
            : `${formatAdminCount(total)} transactions`
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <AdminSearchInput
          label="Search transactions"
          value={filter.search}
          onValueChange={(value) => updateFilter({ search: value })}
          placeholder="Search transaction ID or email..."
        />
        <AdminFilterSelect
          label="Filter by status"
          value={filter.status ?? ''}
          options={STATUS_FILTER_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ status: value === '' ? null : (value as TransactionStatus) })
          }
        />
        <AdminFilterSelect
          label="Filter by type"
          value={filter.kind ?? ''}
          options={KIND_FILTER_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ kind: value === '' ? null : (value as AdminTransactionKind) })
          }
        />
        <AdminFilterSelect
          label="Filter by date range"
          value={filter.dateRange}
          options={DATE_RANGE_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ dateRange: value as AdminTransactionFilter['dateRange'] })
          }
        />
        {hasFilter ? (
          <button
            type="button"
            onClick={() => updateFilter({ search: '', status: null, kind: null, dateRange: 'any' })}
            className="text-[12px] leading-[16px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Clear filters
          </button>
        ) : null}
        <AdminFilterSelect
          className="ml-auto"
          label="Sort transactions"
          value={filter.sort}
          options={SORT_OPTIONS}
          onValueChange={(value) => updateFilter({ sort: value as AdminTransactionSort })}
        />
      </div>

      <AdminDataTable
        columns={TRANSACTION_COLUMNS}
        rows={rows}
        getRowId={(transaction) => transaction.id}
        caption="Platform transactions"
        status={query.isPending ? 'loading' : query.isError ? 'error' : 'ready'}
        emptyState={{
          title: 'No matching transactions.',
          description: 'Clear filters or try another transaction ID or email.',
        }}
        errorState={{
          title: "Couldn't load transactions.",
          description: 'Check your connection and retry loading platform transactions.',
          action: (
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          ),
        }}
      />

      <div className="rounded-[12px] border border-border bg-surface">
        <AdminNumberedPagination
          className="border-t-0"
          page={page}
          pageSize={pageSize}
          totalItems={total}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(normalizeAdminPageSize(next))
            setPage(1)
          }}
        />
      </div>
    </div>
  )
}
