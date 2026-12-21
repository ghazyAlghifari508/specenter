import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/loading'
import { useToast } from '@/components/ui/toast'
import { useSessionStore } from '@/stores/session'
import {
  ADMIN_INCIDENT_STATUS_LABELS,
  ADMIN_SYSTEM_SERVICE_STATUS_LABELS,
  type AdminIncidentRecord,
} from '@/features/admin/domain/admin-schema'
import { normalizeAdminPageSize } from '@/features/admin/domain/admin-paging'
import { formatAdminDate, formatAdminDateTime } from '@/features/admin/overview/admin-format'
import {
  useSystemHealthQuery,
  type AdminHealthReader,
} from '@/features/admin/hooks/use-admin-health'
import { AdminDataTable, type AdminTableColumn } from '@/features/admin/shared/admin-data-table'
import { AdminFeedbackBanner } from '@/features/admin/shared/admin-feedback'
import { AdminPageHeader } from '@/features/admin/shared/admin-controls'
import { AdminCursorPagination } from '@/features/admin/shared/cursor-pagination'
import { adminService as defaultAdminService } from '@/services/admin-client'

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <dt className="text-[13px] leading-[19px] text-foreground-secondary">{label}</dt>
      <dd className="text-right text-[13px] leading-[19px] text-foreground">{value}</dd>
    </div>
  )
}

const INCIDENT_COLUMNS: readonly AdminTableColumn<AdminIncidentRecord>[] = [
  { id: 'service', header: 'Service', cell: (incident) => incident.service },
  { id: 'incident', header: 'Incident', cell: (incident) => incident.title },
  { id: 'started', header: 'Started', cell: (incident) => formatAdminDateTime(incident.startedAt) },
  {
    id: 'status',
    header: 'Status',
    cell: (incident) => (
      <span
        className={incident.status === 'resolved' ? 'text-foreground-secondary' : 'text-foreground'}
      >
        {ADMIN_INCIDENT_STATUS_LABELS[incident.status]}
      </span>
    ),
  },
]

export interface AdminSystemHealthPageProps {
  adminService?: AdminHealthReader
  initialIssue?: 'cli-sync' | null
}

export function AdminSystemHealthPage({
  adminService = defaultAdminService,
  initialIssue = null,
}: AdminSystemHealthPageProps) {
  const toast = useToast()
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const [incidentCursor, setIncidentCursor] = useState<string | null>(null)
  const [incidentPageSize, setIncidentPageSize] = useState(normalizeAdminPageSize(25))
  const [showIssueFilter, setShowIssueFilter] = useState(initialIssue === 'cli-sync')
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger'
    title: string
    description?: string
  } | null>(null)
  const [selectedIncident, setSelectedIncident] = useState<AdminIncidentRecord | null>(null)
  const query = useSystemHealthQuery(adminAccountId, incidentCursor, incidentPageSize, adminService)
  const snapshot = query.data

  async function handleRefresh() {
    setFeedback(null)
    const result = await query.refetch()
    if (result.isError) {
      setFeedback({
        tone: 'danger',
        title: "Couldn't refresh status",
        description: 'Check your connection and try again.',
      })
      return
    }
    setFeedback({
      tone: 'success',
      title: 'Status refreshed',
      description: 'Service states were re-read from the server.',
    })
    toast.add({ title: 'Status refreshed', timeout: 5000 })
  }

  if (query.isPending) {
    return (
      <div className="flex w-full flex-col gap-5" aria-busy="true">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (query.isError || !snapshot) {
    return (
      <div className="flex w-full flex-col gap-4">
        <h1 className="text-[22px] leading-[30px] font-medium text-foreground">System Health</h1>
        <div role="alert" className="rounded-[12px] border border-border bg-surface px-5 py-6">
          <p className="text-[14px] leading-[21px] font-medium text-foreground">
            Couldn&apos;t load system health.
          </p>
          <p className="mt-1 text-[13px] leading-[19px] text-foreground-secondary">
            Check your connection and retry loading service status.
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => void query.refetch()}
          >
            Try again
          </Button>
        </div>
      </div>
    )
  }

  const unresolved = snapshot.cliSyncIssues.filter((issue) => issue.state === 'unresolved')
  const incidents = snapshot.incidents

  return (
    <div className="flex w-full flex-col gap-5">
      <AdminPageHeader
        title="System Health"
        actions={
          <Button size="sm" variant="secondary" onClick={() => void handleRefresh()}>
            Refresh status
          </Button>
        }
      />
      <p className="-mt-3 text-[12px] leading-[16px] text-foreground-secondary">
        Last checked: {formatAdminDateTime(snapshot.lastCheckedAt)}
      </p>

      {feedback ? (
        <AdminFeedbackBanner
          tone={feedback.tone}
          title={feedback.title}
          description={feedback.description}
        />
      ) : null}

      {showIssueFilter ? (
        <AdminFeedbackBanner
          tone="info"
          title="CLI synchronization is not implemented"
          description="Real CLI integration (M22) remains deferred, so no CLI sync issues can be observed."
          action={
            <Button variant="secondary" size="sm" onClick={() => setShowIssueFilter(false)}>
              Clear filter
            </Button>
          }
        />
      ) : null}

      <section className="flex flex-col gap-3.5 rounded-[12px] border border-border bg-surface p-5">
        <h2 className="text-[15px] leading-[20px] font-medium text-foreground">Services</h2>
        <ul className="flex flex-col divide-y divide-border-subtle">
          {snapshot.services.map((service) => (
            <li key={service.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[13px] leading-[19px] text-foreground">{service.name}</span>
                <span
                  className={
                    service.status === 'operational'
                      ? 'text-[13px] leading-[19px] text-foreground'
                      : service.status === 'unknown' ||
                          service.status === 'not-configured' ||
                          service.status === 'not-implemented'
                        ? 'text-[13px] leading-[19px] text-foreground-secondary'
                        : 'text-[13px] leading-[19px] text-[var(--warning)]'
                  }
                >
                  {ADMIN_SYSTEM_SERVICE_STATUS_LABELS[service.status]}
                </span>
              </div>
              <p className="text-[12px] leading-[16px] text-foreground-secondary">
                {service.detail} Observed {formatAdminDateTime(service.observedAt)}.
              </p>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border-subtle pt-3 text-[13px] leading-[19px] text-foreground-secondary">
          <span className="font-medium text-foreground">Background jobs</span>
          <span>Queued: {snapshot.backgroundJobs.queued}</span>
          <span>Running: {snapshot.backgroundJobs.running}</span>
          <span>Failed: {snapshot.backgroundJobs.failed}</span>
        </div>
      </section>

      <section className="flex flex-col gap-3.5 rounded-[12px] border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] leading-[20px] font-medium text-foreground">
            CLI synchronization issues
          </h2>
          <span className="text-[12px] leading-[16px] text-foreground-secondary">
            {snapshot.services.some(
              (service) =>
                service.id === 'cli-synchronization' && service.status === 'not-implemented',
            )
              ? 'Not implemented'
              : `${unresolved.length} unresolved`}
          </span>
        </div>
        {unresolved.length === 0 ? (
          <p className="text-[13px] leading-[19px] text-foreground-secondary">
            CLI synchronization is not implemented (M22 deferred), so no sync issues exist to list.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {unresolved.map((issue) => (
              <li
                key={issue.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="text-[13px] leading-[19px] text-foreground">
                  {issue.userDisplayName}
                </span>
                <span className="text-[12px] leading-[16px] text-foreground-secondary">
                  {formatAdminDate(issue.occurredAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[15px] leading-[20px] font-medium text-foreground">Incident history</h2>
        <AdminDataTable
          columns={INCIDENT_COLUMNS}
          rows={incidents.rows}
          getRowId={(incident) => incident.id}
          caption="Incident history"
          actionColumn={{
            header: 'Action',
            cell: (incident) => (
              <button
                type="button"
                onClick={() => setSelectedIncident(incident)}
                className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                View
              </button>
            ),
          }}
          emptyState={{
            title: 'No incidents.',
            description: 'No incident history is recorded in this system.',
          }}
        />
        <div className="rounded-[12px] border border-border bg-surface">
          <AdminCursorPagination
            className="border-t-0"
            recordCount={incidents.rows.length}
            pageSize={incidentPageSize}
            hasPrevious={Boolean(incidents.previousCursor)}
            hasNext={Boolean(incidents.nextCursor)}
            isLoading={query.isFetching}
            onPrevious={() => setIncidentCursor(incidents.previousCursor ?? null)}
            onNext={() => setIncidentCursor(incidents.nextCursor ?? null)}
            onPageSizeChange={(size) => {
              setIncidentPageSize(normalizeAdminPageSize(size))
              setIncidentCursor(null)
            }}
          />
        </div>
      </section>

      {selectedIncident ? (
        <Dialog
          defaultOpen
          onOpenChange={(next) => {
            if (!next) setSelectedIncident(null)
          }}
        >
          <DialogContent className="!w-[460px]">
            <DialogHeader>
              <DialogTitle>{selectedIncident.title}</DialogTitle>
              <DialogDescription>{selectedIncident.service}</DialogDescription>
            </DialogHeader>
            <dl className="flex flex-col gap-3">
              <DetailRow label="Service" value={selectedIncident.service} />
              <DetailRow label="Started" value={formatAdminDateTime(selectedIncident.startedAt)} />
              <DetailRow
                label="Status"
                value={ADMIN_INCIDENT_STATUS_LABELS[selectedIncident.status]}
              />
            </dl>
            <p className="text-[13px] leading-[19px] text-foreground-secondary">
              {selectedIncident.summary}
            </p>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setSelectedIncident(null)}>
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
