import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useSessionStore } from '@/stores/session'
import type { SubscriptionLifecycle } from '@/features/billing/domain/billing-schema'
import {
  ADMIN_PLAN_LABELS,
  ADMIN_SUBSCRIPTION_STATUS_LABELS,
} from '@/features/admin/domain/admin-labels'
import {
  createDefaultAdminSubscriptionFilter,
  type AdminExpirationFilter,
  type AdminSubscriptionFilter,
  type AdminSubscriptionSort,
  type AdminSubscriptionSummary,
} from '@/features/admin/domain/admin-schema'
import {
  ADMIN_DEFAULT_PAGE_SIZE,
  normalizeAdminPageSize,
} from '@/features/admin/domain/admin-paging'
import { formatAdminCount, formatAdminDate } from '@/features/admin/overview/admin-format'
import {
  useAdminSubscriptionsQuery,
  type AdminSubscriptionsService,
} from '@/features/admin/hooks/use-admin-subscriptions'
import { AdminDataTable, type AdminTableColumn } from '@/features/admin/shared/admin-data-table'
import {
  AdminFilterSelect,
  AdminPageHeader,
  AdminSearchInput,
} from '@/features/admin/shared/admin-controls'
import { AdminNumberedPagination } from '@/features/admin/shared/numbered-pagination'
import { AdminSubscriptionSourceText } from '@/features/admin/shared/admin-status-text'
import { adminService as defaultAdminService } from '@/services/admin-client'
import { GrantSubscriptionDialog } from './subscription-action-dialogs'

const PLAN_FILTER_OPTIONS = [
  { value: '', label: 'All plans' },
  { value: 'free', label: 'Plan: Free' },
  { value: 'pro', label: 'Plan: Pro' },
  { value: 'max', label: 'Plan: Max' },
] as const

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Status: Active' },
  { value: 'ending', label: 'Status: Ending' },
  { value: 'expired', label: 'Status: Expired' },
] as const

const EXPIRATION_FILTER_OPTIONS = [
  { value: 'any', label: 'Expiration: Any' },
  { value: 'next-30-days', label: 'Expiration: Next 30 days' },
  { value: 'expired', label: 'Expiration: Expired' },
] as const

const SORT_OPTIONS = [
  { value: 'recently-updated', label: 'Recently updated' },
  { value: 'period-end', label: 'Period end' },
  { value: 'usage', label: 'Highest monthly usage' },
] as const

const SUBSCRIPTION_COLUMNS: readonly AdminTableColumn<AdminSubscriptionSummary>[] = [
  { id: 'user', header: 'User', cell: (subscription) => subscription.userDisplayName },
  { id: 'plan', header: 'Plan', cell: (subscription) => ADMIN_PLAN_LABELS[subscription.planId] },
  {
    id: 'source',
    header: 'Source',
    cell: (subscription) => <AdminSubscriptionSourceText source={subscription.source} />,
  },
  {
    id: 'period-end',
    header: 'Period end',
    cell: (subscription) =>
      subscription.periodEnd ? formatAdminDate(subscription.periodEnd) : '—',
  },
  {
    id: 'usage',
    header: 'Monthly AI usage',
    cell: (subscription) =>
      subscription.monthlyUsagePercent === null ? '—' : `${subscription.monthlyUsagePercent}%`,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (subscription) => (
      <span
        className={
          subscription.status === 'expired' || subscription.status === 'ending'
            ? 'text-foreground-secondary'
            : 'text-foreground'
        }
      >
        {ADMIN_SUBSCRIPTION_STATUS_LABELS[subscription.status]}
      </span>
    ),
  },
  {
    id: 'action',
    header: 'Action',
    cell: (subscription) => (
      <Link
        to="/admin/subscriptions/$subscriptionId"
        params={{ subscriptionId: subscription.id }}
        className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        View
      </Link>
    ),
  },
]

export interface AdminSubscriptionsPageProps {
  adminService?: AdminSubscriptionsService
  initialFilter?: Partial<AdminSubscriptionFilter>
  initialPage?: number
  initialPageSize?: number
}

export function AdminSubscriptionsPage({
  adminService = defaultAdminService,
  initialFilter,
  initialPage = 1,
  initialPageSize = ADMIN_DEFAULT_PAGE_SIZE,
}: AdminSubscriptionsPageProps) {
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const [filter, setFilter] = useState<AdminSubscriptionFilter>({
    ...createDefaultAdminSubscriptionFilter(),
    ...initialFilter,
  })
  const [page, setPage] = useState(initialPage)
  const [pageSize, setPageSize] = useState(normalizeAdminPageSize(initialPageSize))
  const [grantOpen, setGrantOpen] = useState(false)

  const query = useAdminSubscriptionsQuery(adminAccountId, filter, page, pageSize, adminService)
  const rows = query.data?.rows ?? []
  const total = query.data?.total ?? 0
  const hasFilter =
    filter.search.trim().length > 0 ||
    filter.planId !== null ||
    filter.status !== null ||
    filter.expiration !== 'any'

  function updateFilter(patch: Partial<AdminSubscriptionFilter>) {
    setFilter((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <AdminPageHeader
        title="Subscriptions"
        meta={hasFilter ? `${formatAdminCount(total)} matching subscriptions` : undefined}
        actions={
          <Button size="sm" onClick={() => setGrantOpen(true)}>
            Grant subscription
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <AdminSearchInput
          label="Search subscriptions"
          value={filter.search}
          onValueChange={(value) => updateFilter({ search: value })}
          placeholder="Search user..."
        />
        <AdminFilterSelect
          label="Filter by plan"
          value={filter.planId ?? ''}
          options={PLAN_FILTER_OPTIONS}
          onValueChange={(value) =>
            updateFilter({
              planId: value === '' ? null : (value as AdminSubscriptionFilter['planId']),
            })
          }
        />
        <AdminFilterSelect
          label="Filter by subscription status"
          value={filter.status ?? ''}
          options={STATUS_FILTER_OPTIONS}
          onValueChange={(value) =>
            updateFilter({
              status: value === '' ? null : (value as SubscriptionLifecycle),
            })
          }
        />
        <AdminFilterSelect
          label="Filter by expiration"
          value={filter.expiration}
          options={EXPIRATION_FILTER_OPTIONS}
          onValueChange={(value) => updateFilter({ expiration: value as AdminExpirationFilter })}
        />
        {hasFilter ? (
          <button
            type="button"
            onClick={() =>
              updateFilter({ search: '', planId: null, status: null, expiration: 'any' })
            }
            className="text-[12px] leading-[16px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Clear filters
          </button>
        ) : null}
        <AdminFilterSelect
          className="ml-auto"
          label="Sort subscriptions"
          value={filter.sort}
          options={SORT_OPTIONS}
          onValueChange={(value) => updateFilter({ sort: value as AdminSubscriptionSort })}
        />
      </div>

      <AdminDataTable
        columns={SUBSCRIPTION_COLUMNS}
        rows={rows}
        getRowId={(subscription) => subscription.id}
        caption="Platform subscriptions"
        status={query.isPending ? 'loading' : query.isError ? 'error' : 'ready'}
        emptyState={{
          title: 'No matching subscriptions.',
          description: 'Clear filters or try another user name.',
        }}
        errorState={{
          title: "Couldn't load subscriptions.",
          description: 'Check your connection and retry loading platform subscriptions.',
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

      {grantOpen && adminAccountId ? (
        <GrantSubscriptionDialog
          adminAccountId={adminAccountId}
          adminService={adminService}
          onClose={() => setGrantOpen(false)}
        />
      ) : null}
    </div>
  )
}
