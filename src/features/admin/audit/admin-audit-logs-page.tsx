import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useMockSessionStore } from '@/stores/mock-session'
import {
  ADMIN_AUDIT_RESULT_LABELS,
  createDefaultAdminAuditFilter,
  type AdminAuditEntry,
  type AdminAuditFilter,
} from '@/features/admin/domain/admin-schema'
import { normalizeAdminPageSize } from '@/features/admin/domain/admin-paging'
import { formatAdminDate } from '@/features/admin/overview/admin-format'
import { useAdminAuditQuery, type AdminAuditReader } from '@/features/admin/hooks/use-admin-audit'
import { AdminDataTable, type AdminTableColumn } from '@/features/admin/shared/admin-data-table'
import {
  AdminFilterSelect,
  AdminPageHeader,
  AdminSearchInput,
} from '@/features/admin/shared/admin-controls'
import { AdminCursorPagination } from '@/features/admin/shared/cursor-pagination'
import { mockAdminService } from '@/services/mock/admin'

const AUDIT_ACTIONS = [
  'Account banned',
  'Subscription extended',
  'Plan updated',
  'Sessions revoked',
  'Account access restored',
  'Usage corrected',
  'Payment verified',
  'Account suspended',
  'Subscription revoked',
  'Subscription granted',
  'Activation recovered',
  'Operation retried',
  'Usage reviewed',
  'Package updated',
] as const

const ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  ...AUDIT_ACTIONS.map((action) => ({ value: action, label: action })),
]

const ADMINISTRATOR_OPTIONS = [
  { value: '', label: 'All administrators' },
  { value: 'Administrator', label: 'Administrator (this prototype)' },
  { value: 'Alex Morgan', label: 'Alex Morgan' },
  { value: 'Jordan Lee', label: 'Jordan Lee' },
] as const

const DATE_RANGE_OPTIONS = [
  { value: 'any', label: 'Any date' },
  { value: 'last-7-days', label: 'Last 7 days' },
  { value: 'last-30-days', label: 'Last 30 days' },
] as const

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
] as const

const AUDIT_COLUMNS: readonly AdminTableColumn<AdminAuditEntry>[] = [
  { id: 'action', header: 'Action', cell: (entry) => entry.action },
  { id: 'target', header: 'Target', cell: (entry) => entry.target },
  { id: 'administrator', header: 'Performed by', cell: (entry) => entry.performedBy },
  { id: 'date', header: 'Date', cell: (entry) => formatAdminDate(entry.occurredAt) },
  {
    id: 'result',
    header: 'Result',
    cell: (entry) => (
      <span className={entry.result === 'failure' ? 'text-danger-text' : 'text-foreground'}>
        {ADMIN_AUDIT_RESULT_LABELS[entry.result]}
      </span>
    ),
  },
]

export interface AdminAuditLogsPageProps {
  adminService?: AdminAuditReader
}

export function AdminAuditLogsPage({ adminService = mockAdminService }: AdminAuditLogsPageProps) {
  const adminAccountId = useMockSessionStore((state) => state.user?.id ?? null)
  const [filter, setFilter] = useState<AdminAuditFilter>(createDefaultAdminAuditFilter())
  const [cursor, setCursor] = useState<string | null>(null)
  const [pageSize, setPageSize] = useState(normalizeAdminPageSize(25))
  const [selected, setSelected] = useState<AdminAuditEntry | null>(null)
  const query = useAdminAuditQuery(adminAccountId, filter, cursor, pageSize, adminService)
  const rows = query.data?.rows ?? []
  const hasFilter =
    filter.search.trim().length > 0 ||
    filter.action !== null ||
    filter.administrator !== null ||
    filter.dateRange !== 'any'

  function updateFilter(patch: Partial<AdminAuditFilter>) {
    setFilter((current) => ({ ...current, ...patch }))
    setCursor(null)
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <AdminPageHeader title="Audit Logs" />

      <div className="flex flex-wrap items-center gap-2.5">
        <AdminSearchInput
          label="Search audit logs"
          value={filter.search}
          onValueChange={(value) => updateFilter({ search: value })}
          placeholder="Search action or target..."
        />
        <AdminFilterSelect
          label="Filter by action"
          value={filter.action ?? ''}
          options={ACTION_OPTIONS}
          onValueChange={(value) => updateFilter({ action: value === '' ? null : value })}
        />
        <AdminFilterSelect
          label="Filter by administrator"
          value={filter.administrator ?? ''}
          options={ADMINISTRATOR_OPTIONS}
          onValueChange={(value) => updateFilter({ administrator: value === '' ? null : value })}
        />
        <AdminFilterSelect
          label="Filter by date"
          value={filter.dateRange}
          options={DATE_RANGE_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ dateRange: value as AdminAuditFilter['dateRange'] })
          }
        />
        {hasFilter ? (
          <button
            type="button"
            onClick={() =>
              updateFilter({ search: '', action: null, administrator: null, dateRange: 'any' })
            }
            className="text-[12px] leading-[16px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Clear filters
          </button>
        ) : null}
        <AdminFilterSelect
          className="ml-auto"
          label="Sort audit logs"
          value={filter.sort}
          options={SORT_OPTIONS}
          onValueChange={(value) =>
            updateFilter({ sort: value === 'oldest' ? 'oldest' : 'newest' })
          }
        />
      </div>

      <AdminDataTable
        columns={AUDIT_COLUMNS}
        rows={rows}
        getRowId={(entry) => entry.id}
        caption="Administrative audit log"
        status={query.isPending ? 'loading' : query.isError ? 'error' : 'ready'}
        actionColumn={{
          header: 'Detail',
          cell: (entry) => (
            <button
              type="button"
              onClick={() => setSelected(entry)}
              className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              View
            </button>
          ),
        }}
        emptyState={{
          title: 'No matching audit entries.',
          description: 'Clear filters or try another action or target.',
        }}
        errorState={{
          title: "Couldn't load audit logs.",
          description: 'Check your connection and retry loading audit records.',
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

      {selected ? (
        <Dialog
          defaultOpen
          onOpenChange={(next) => {
            if (!next) setSelected(null)
          }}
        >
          <DialogContent className="!w-[480px]">
            <DialogHeader>
              <DialogTitle>{selected.action}</DialogTitle>
              <DialogDescription>{selected.target}</DialogDescription>
            </DialogHeader>
            <dl className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <dt className="text-[13px] leading-[19px] text-foreground-secondary">Target</dt>
                <dd className="text-[13px] leading-[19px] text-foreground">{selected.target}</dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <dt className="text-[13px] leading-[19px] text-foreground-secondary">
                  Performed by
                </dt>
                <dd className="text-[13px] leading-[19px] text-foreground">
                  {selected.performedBy}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <dt className="text-[13px] leading-[19px] text-foreground-secondary">Date</dt>
                <dd className="text-[13px] leading-[19px] text-foreground">
                  {formatAdminDate(selected.occurredAt)}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <dt className="text-[13px] leading-[19px] text-foreground-secondary">Result</dt>
                <dd className="text-[13px] leading-[19px] text-foreground">
                  {ADMIN_AUDIT_RESULT_LABELS[selected.result]}
                </dd>
              </div>
            </dl>
            <p className="text-[13px] leading-[19px] text-foreground-secondary">
              {selected.detail}
            </p>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
