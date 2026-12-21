import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useSessionStore } from '@/stores/session'
import {
  ADMIN_OPERATION_PERIOD_LABELS,
  ADMIN_OPERATION_STATUS_LABELS,
  createDefaultAdminOperationFilter,
  type AdminAiOperationStatus,
  type AdminOperationFilter,
  type AdminOperationSummary,
  type AdminOperationsPeriod,
} from '@/features/admin/domain/admin-schema'
import { normalizeAdminPageSize } from '@/features/admin/domain/admin-paging'
import { formatAdminCount } from '@/features/admin/overview/admin-format'
import {
  useAdminOperationsQuery,
  type AdminOperationsService,
} from '@/features/admin/hooks/use-admin-operations'
import { AdminDataTable, type AdminTableColumn } from '@/features/admin/shared/admin-data-table'
import {
  AdminFilterSelect,
  AdminPageHeader,
  AdminSearchInput,
} from '@/features/admin/shared/admin-controls'
import { AdminCursorPagination } from '@/features/admin/shared/cursor-pagination'
import { adminService as defaultAdminService } from '@/services/admin-client'

const OPERATION_NAMES = [
  'Discovery analysis',
  'Tech stack recommendation',
  'Spec generation',
  'Acceptance criteria generation',
  'Task decomposition',
] as const

const TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  ...OPERATION_NAMES.map((name) => ({ value: name, label: name })),
]

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'queued', label: 'Queued' },
  { value: 'running', label: 'Running' },
  { value: 'succeeded', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancellation-requested', label: 'Cancellation requested' },
  { value: 'cancelled', label: 'Cancelled' },
] as const

const PROVIDER_OPTIONS = [
  { value: '', label: 'All providers' },
  { value: '9router', label: '9Router' },
] as const

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
] as const

const PERIOD_OPTIONS = (Object.keys(ADMIN_OPERATION_PERIOD_LABELS) as AdminOperationsPeriod[]).map(
  (period) => ({ value: period, label: ADMIN_OPERATION_PERIOD_LABELS[period] }),
)

const OPERATION_COLUMNS: readonly AdminTableColumn<AdminOperationSummary>[] = [
  { id: 'id', header: 'Operation ID', cell: (operation) => operation.displayId },
  { id: 'operation', header: 'Operation', cell: (operation) => operation.operation },
  { id: 'provider', header: 'Provider', cell: (operation) => operation.provider },
  {
    id: 'duration',
    header: 'Duration',
    cell: (operation) => `${operation.durationSeconds}s`,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (operation) => (
      <span className={operation.status === 'failed' ? 'text-danger-text' : 'text-foreground'}>
        {ADMIN_OPERATION_STATUS_LABELS[operation.status]}
      </span>
    ),
  },
  {
    id: 'action',
    header: 'Action',
    cell: (operation) => (
      <Link
        to="/admin/ai-operations/$operationId"
        params={{ operationId: operation.id }}
        className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Details
      </Link>
    ),
  },
]

export interface AdminOperationsPageProps {
  adminService?: AdminOperationsService
  initialFilter?: Partial<AdminOperationFilter>
}

export function AdminOperationsPage({
  adminService = defaultAdminService,
  initialFilter,
}: AdminOperationsPageProps) {
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const [filter, setFilter] = useState<AdminOperationFilter>({
    ...createDefaultAdminOperationFilter(),
    ...initialFilter,
  })
  const [cursor, setCursor] = useState<string | null>(null)
  const [pageSize, setPageSize] = useState(normalizeAdminPageSize(25))
  const query = useAdminOperationsQuery(adminAccountId, filter, cursor, pageSize, adminService)
  const rows = query.data?.rows ?? []
  const metrics = query.data?.metrics

  function updateFilter(patch: Partial<AdminOperationFilter>) {
    setFilter((current) => ({ ...current, ...patch }))
    setCursor(null)
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <AdminPageHeader
        title="AI Operations"
        actions={
          <AdminFilterSelect
            label="Operations period"
            value={filter.period}
            options={PERIOD_OPTIONS}
            onValueChange={(value) => updateFilter({ period: value as AdminOperationsPeriod })}
          />
        }
      />

      <section
        aria-label="Operation metrics"
        className="grid grid-cols-2 overflow-hidden rounded-[12px] border border-border bg-surface md:grid-cols-4"
      >
        {[
          {
            id: 'operations',
            label: 'Operations',
            value: metrics ? formatAdminCount(metrics.operations) : '—',
          },
          {
            id: 'completed',
            label: 'Completed',
            value: metrics ? formatAdminCount(metrics.completed) : '—',
          },
          {
            id: 'failed',
            label: 'Failed',
            value: metrics ? formatAdminCount(metrics.failed) : '—',
          },
          {
            id: 'duration',
            label: 'Average duration',
            value: metrics ? `${metrics.averageDurationSeconds}s` : '—',
          },
        ].map((metric, index) => (
          <div
            key={metric.id}
            className={`flex flex-col gap-1 px-5 py-4 ${
              index > 0 ? 'border-t border-border md:border-t-0 md:border-l' : ''
            }`}
          >
            <span className="text-[12px] leading-[16px] text-foreground-secondary">
              {metric.label}
            </span>
            <span className="text-[20px] leading-[26px] font-medium text-foreground">
              {metric.value}
            </span>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center gap-2.5">
        <AdminSearchInput
          label="Search AI operations"
          value={filter.search}
          onValueChange={(value) => updateFilter({ search: value })}
          placeholder="Search operation ID..."
        />
        <AdminFilterSelect
          label="Filter by operation type"
          value={filter.operation ?? ''}
          options={TYPE_OPTIONS}
          onValueChange={(value) => updateFilter({ operation: value === '' ? null : value })}
        />
        <AdminFilterSelect
          label="Filter by operation status"
          value={filter.status ?? ''}
          options={STATUS_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ status: value === '' ? null : (value as AdminAiOperationStatus) })
          }
        />
        <AdminFilterSelect
          label="Filter by provider"
          value={filter.provider ?? ''}
          options={PROVIDER_OPTIONS}
          onValueChange={(value) => updateFilter({ provider: value === '' ? null : value })}
        />
        <AdminFilterSelect
          className="ml-auto"
          label="Sort operations"
          value={filter.sort}
          options={SORT_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ sort: value === 'oldest' ? 'oldest' : 'newest' })
          }
        />
      </div>

      <AdminDataTable
        columns={OPERATION_COLUMNS}
        rows={rows}
        getRowId={(operation) => operation.id}
        caption="AI operations"
        status={query.isPending ? 'loading' : query.isError ? 'error' : 'ready'}
        emptyState={{
          title: 'No matching operations.',
          description: 'Clear filters or try another operation ID.',
        }}
        errorState={{
          title: "Couldn't load AI operations.",
          description: 'Check your connection and retry loading operations.',
          action: (
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          ),
        }}
      />

      <div className="rounded-[12px] border border-border bg-surface">
        <AdminCursorPagination
          className="border-t-0"
          recordCount={rows.length}
          pageSize={pageSize}
          hasPrevious={Boolean(query.data?.previousCursor)}
          hasNext={Boolean(query.data?.nextCursor)}
          isLoading={query.isFetching}
          onPrevious={() => setCursor(query.data?.previousCursor ?? null)}
          onNext={() => setCursor(query.data?.nextCursor ?? null)}
          onPageSizeChange={(size) => {
            setPageSize(normalizeAdminPageSize(size))
            setCursor(null)
          }}
        />
      </div>
    </div>
  )
}
