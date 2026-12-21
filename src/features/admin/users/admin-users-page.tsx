import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useSessionStore } from '@/stores/session'
import {
  ADMIN_PLAN_LABELS,
  ADMIN_ACCOUNT_STATUS_LABELS,
} from '@/features/admin/domain/admin-labels'
import {
  createDefaultAdminUserFilter,
  type AdminAccountStatus,
  type AdminUserFilter,
  type AdminUserSort,
  type AdminUserSummary,
} from '@/features/admin/domain/admin-schema'
import {
  ADMIN_DEFAULT_PAGE_SIZE,
  normalizeAdminPageSize,
} from '@/features/admin/domain/admin-paging'
import { formatAdminCount, formatAdminDate } from '@/features/admin/overview/admin-format'
import { useAdminUsersQuery, type AdminUsersService } from '@/features/admin/hooks/use-admin-users'
import { AdminDataTable, type AdminTableColumn } from '@/features/admin/shared/admin-data-table'
import {
  AdminFilterSelect,
  AdminPageHeader,
  AdminSearchInput,
} from '@/features/admin/shared/admin-controls'
import { AdminBulkSelectionBar } from '@/features/admin/shared/bulk-selection-bar'
import { AdminNumberedPagination } from '@/features/admin/shared/numbered-pagination'
import { useCurrentPageSelection } from '@/features/admin/shared/selection'
import { adminService as defaultAdminService } from '@/services/admin-client'
import {
  RestrictionDialog,
  type RestrictionAction,
  type RestrictionTarget,
} from './user-restriction-dialog'

const PLAN_FILTER_OPTIONS = [
  { value: '', label: 'All plans' },
  { value: 'free', label: 'Plan: Free' },
  { value: 'pro', label: 'Plan: Pro' },
  { value: 'max', label: 'Plan: Max' },
] as const

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Status: Active' },
  { value: 'suspended', label: 'Status: Suspended' },
  { value: 'banned', label: 'Status: Banned' },
] as const

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'highest-usage', label: 'Highest monthly usage' },
] as const

const ACCOUNT_STATUS_CLASS: Record<AdminAccountStatus, string> = {
  active: 'text-foreground',
  suspended: 'text-foreground-secondary',
  banned: 'text-danger-text',
}

const USER_COLUMNS: readonly AdminTableColumn<AdminUserSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (user) => (
      <span className="whitespace-nowrap">
        {user.displayName} <span className="text-foreground-muted">—</span> {user.email}
      </span>
    ),
  },
  { id: 'plan', header: 'Plan', cell: (user) => ADMIN_PLAN_LABELS[user.planId] },
  {
    id: 'usage',
    header: 'Monthly AI usage',
    cell: (user) => (user.monthlyUsagePercent === null ? '—' : `${user.monthlyUsagePercent}%`),
  },
  { id: 'joined', header: 'Joined', cell: (user) => formatAdminDate(user.registeredAt) },
  {
    id: 'status',
    header: 'Status',
    cell: (user) => (
      <span className={ACCOUNT_STATUS_CLASS[user.accountStatus]}>
        {ADMIN_ACCOUNT_STATUS_LABELS[user.accountStatus]}
      </span>
    ),
  },
  {
    id: 'action',
    header: 'Action',
    cell: (user) => (
      <Link
        to="/admin/users/$userId"
        params={{ userId: user.id }}
        className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        View
      </Link>
    ),
  },
]

export interface AdminUsersPageProps {
  adminService?: AdminUsersService
  initialFilter?: Partial<AdminUserFilter>
  initialPage?: number
  initialPageSize?: number
}

export function AdminUsersPage({
  adminService = defaultAdminService,
  initialFilter,
  initialPage = 1,
  initialPageSize = ADMIN_DEFAULT_PAGE_SIZE,
}: AdminUsersPageProps) {
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const [filter, setFilter] = useState<AdminUserFilter>({
    ...createDefaultAdminUserFilter(),
    ...initialFilter,
  })
  const [page, setPage] = useState(initialPage)
  const [pageSize, setPageSize] = useState(normalizeAdminPageSize(initialPageSize))
  const [dialog, setDialog] = useState<{
    action: RestrictionAction
    targets: RestrictionTarget[]
  } | null>(null)

  const query = useAdminUsersQuery(adminAccountId, filter, page, pageSize, adminService)
  const rows = query.data?.rows ?? []
  const total = query.data?.total ?? 0
  const selection = useCurrentPageSelection(rows.map((row) => row.id))
  const selectedRows = rows.filter((row) => selection.selectedIds.has(row.id))
  const hasFilter =
    filter.search.trim().length > 0 || filter.planId !== null || filter.accountStatus !== null

  function updateFilter(patch: Partial<AdminUserFilter>) {
    setFilter((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  function toTargets(users: readonly AdminUserSummary[]): RestrictionTarget[] {
    return users.map((user) => ({
      id: user.id,
      displayName: user.displayName,
      email: user.email,
      accountStatus: user.accountStatus,
      restriction: null,
    }))
  }

  const suspendTargets = selectedRows.filter((user) => user.accountStatus === 'active')
  const restoreTargets = selectedRows.filter((user) => user.accountStatus !== 'active')

  return (
    <div className="flex w-full flex-col gap-5">
      <AdminPageHeader
        title="Users"
        meta={
          hasFilter
            ? `${formatAdminCount(total)} matching users`
            : `${formatAdminCount(total)} users`
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <AdminSearchInput
          label="Search users"
          value={filter.search}
          onValueChange={(value) => updateFilter({ search: value })}
          placeholder="Search name or email..."
        />
        <AdminFilterSelect
          label="Filter by plan"
          value={filter.planId ?? ''}
          options={PLAN_FILTER_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ planId: value === '' ? null : (value as AdminUserFilter['planId']) })
          }
        />
        <AdminFilterSelect
          label="Filter by account status"
          value={filter.accountStatus ?? ''}
          options={STATUS_FILTER_OPTIONS}
          onValueChange={(value) =>
            updateFilter({
              accountStatus: value === '' ? null : (value as AdminAccountStatus),
            })
          }
        />
        {hasFilter ? (
          <button
            type="button"
            onClick={() => updateFilter({ search: '', planId: null, accountStatus: null })}
            className="text-[12px] leading-[16px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Clear filters
          </button>
        ) : null}
        <AdminFilterSelect
          className="ml-auto"
          label="Sort users"
          value={filter.sort}
          options={SORT_OPTIONS}
          onValueChange={(value) => updateFilter({ sort: value as AdminUserSort })}
        />
      </div>

      {selection.selectedIds.size > 0 ? (
        <AdminBulkSelectionBar
          selectedCount={selection.selectedIds.size}
          onClear={selection.clear}
          actions={[
            {
              id: 'suspend-selected',
              label: 'Suspend selected',
              disabled: suspendTargets.length === 0,
              onSelect: () => setDialog({ action: 'suspend', targets: toTargets(suspendTargets) }),
            },
            {
              id: 'restore-selected',
              label: 'Restore selected',
              disabled: restoreTargets.length === 0,
              onSelect: () => setDialog({ action: 'restore', targets: toTargets(restoreTargets) }),
            },
          ]}
        />
      ) : null}

      <AdminDataTable
        columns={USER_COLUMNS}
        rows={rows}
        getRowId={(user) => user.id}
        caption="Platform users"
        status={query.isPending ? 'loading' : query.isError ? 'error' : 'ready'}
        selection={{
          selectedIds: selection.selectedIds,
          onToggleRow: selection.toggleRow,
          onToggleAll: selection.toggleAll,
          allVisibleSelected: selection.allVisibleSelected,
          someVisibleSelected: selection.someVisibleSelected,
        }}
        emptyState={{
          title: 'No matching users.',
          description: 'Clear filters or try another name or email.',
        }}
        errorState={{
          title: "Couldn't load users.",
          description: 'Check your connection and retry loading platform users.',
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

      {dialog && adminAccountId ? (
        <RestrictionDialog
          action={dialog.action}
          targets={dialog.targets}
          adminAccountId={adminAccountId}
          adminService={adminService}
          onClose={() => {
            setDialog(null)
            selection.clear()
          }}
        />
      ) : null}
    </div>
  )
}
