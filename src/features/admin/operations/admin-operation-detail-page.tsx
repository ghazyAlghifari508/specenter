import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'
import { useToast } from '@/components/ui/toast'
import { useSessionStore } from '@/stores/session'
import {
  ADMIN_OPERATION_STATUS_LABELS,
  ADMIN_USAGE_ACCOUNTING_LABELS,
} from '@/features/admin/domain/admin-schema'
import { formatAdminDate } from '@/features/admin/overview/admin-format'
import {
  useAdminOperationDetailQuery,
  useRetryOperationMutation,
  useReviewOperationUsageMutation,
  type AdminOperationsService,
} from '@/features/admin/hooks/use-admin-operations'
import { AdminFeedbackBanner } from '@/features/admin/shared/admin-feedback'
import { adminService as defaultAdminService } from '@/services/admin-client'

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <dt className="text-[13px] leading-[19px] text-foreground-secondary">{label}</dt>
      <dd className="text-right text-[13px] leading-[19px] text-foreground">{value}</dd>
    </div>
  )
}

export interface AdminOperationDetailPageProps {
  operationId: string
  adminService?: AdminOperationsService
}

export function AdminOperationDetailPage({
  operationId,
  adminService = defaultAdminService,
}: AdminOperationDetailPageProps) {
  const toast = useToast()
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const query = useAdminOperationDetailQuery(adminAccountId, operationId, adminService)
  const retry = useRetryOperationMutation(adminAccountId ?? '', adminService)
  const review = useReviewOperationUsageMutation(adminAccountId ?? '', adminService)
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger' | 'info'
    title: string
    description?: string
  } | null>(null)

  if (query.isPending) {
    return (
      <div className="flex w-full flex-col gap-5" aria-busy="true">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Link
          to="/admin/ai-operations"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to AI Operations
        </Link>
        <div role="alert" className="rounded-[12px] border border-border bg-surface px-5 py-6">
          <p className="text-[14px] leading-[21px] font-medium text-foreground">
            Couldn&apos;t load this operation.
          </p>
          <p className="mt-1 text-[13px] leading-[19px] text-foreground-secondary">
            Check your connection and retry loading the operation.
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

  const { operation } = query.data
  const { recovery, accountStatus } = query.data
  const pending = retry.isPending || review.isPending
  const canRetry =
    operation.status === 'queued' && operation.retriedAt === null && recovery.attemptCount === 0
  const canReview = operation.usageAccounting === 'requires-review'
  const retryUnavailableReason =
    operation.status === 'queued' && recovery.attemptCount > 0
      ? 'A provider attempt is already registered for this operation. Ambiguous execution is never replayed.'
      : operation.status === 'running' || operation.status === 'cancellation-requested'
        ? 'Active execution is owned by a worker or interactive request; cancellation governs it, not redrive.'
        : operation.status !== 'queued'
          ? 'Terminal operations are never reset to queued.'
          : accountStatus !== 'active'
            ? 'The owning account is restricted, so the operation cannot be redriven.'
            : null

  async function handleRetry() {
    setFeedback(null)
    try {
      await retry.mutateAsync(operation.id)
      setFeedback({
        tone: 'success',
        title: 'Dispatch reconciliation requested',
        description:
          'The idempotent queue reconciliation ran. Attempt counters and fencing were preserved; no provider call was made.',
      })
      toast.add({ title: 'Dispatch reconciliation requested', timeout: 5000 })
    } catch (caught) {
      setFeedback({
        tone: 'danger',
        title: "Couldn't retry the operation",
        description: caught instanceof Error ? caught.message : 'The request failed.',
      })
    }
  }

  async function handleReviewUsage() {
    setFeedback(null)
    try {
      await review.mutateAsync(operation.id)
      setFeedback({
        tone: 'success',
        title: 'Usage review recorded',
        description:
          'The review was written to the administrative audit log. Provider usage was not modified.',
      })
      toast.add({ title: 'Usage review recorded', timeout: 5000 })
    } catch (caught) {
      setFeedback({
        tone: 'danger',
        title: "Couldn't update usage accounting",
        description: caught instanceof Error ? caught.message : 'The request failed.',
      })
    }
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <Link
        to="/admin/ai-operations"
        className="inline-flex w-fit items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to AI Operations
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[20px] leading-[28px] font-medium text-foreground">
          {operation.displayId} — {operation.operation}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={pending || !canReview}
            onClick={() => void handleReviewUsage()}
          >
            Review usage
          </Button>
          <Button size="sm" disabled={pending || !canRetry} onClick={() => void handleRetry()}>
            Retry operation
          </Button>
        </div>
      </div>

      {feedback ? (
        <AdminFeedbackBanner
          tone={feedback.tone}
          title={feedback.title}
          description={feedback.description}
        />
      ) : null}

      {operation.usageAccounting === 'requires-review' && !feedback ? (
        <AdminFeedbackBanner
          tone="info"
          title="Usage accounting requires review"
          description="This failed generation is excluded from monthly usage once reviewed. Reviewing does not modify the user's balance."
        />
      ) : null}

      {!canRetry && retryUnavailableReason ? (
        <p className="text-[12px] leading-[16px] text-foreground-secondary">
          Redrive unavailable: {retryUnavailableReason}
        </p>
      ) : null}

      <section className="flex flex-col gap-4 rounded-[12px] border border-border bg-surface p-5">
        <dl className="flex flex-col gap-3">
          <DetailRow label="Operation ID" value={operation.displayId} />
          <DetailRow
            label="Associated user"
            value={
              query.data.userDisplayId
                ? `${query.data.userDisplayId} — ${query.data.userDisplayName ?? 'Unknown user'}`
                : '—'
            }
          />
          <DetailRow
            label="Operation status"
            value={ADMIN_OPERATION_STATUS_LABELS[operation.status]}
          />
          <DetailRow label="Duration" value={`${operation.durationSeconds}s`} />
          <DetailRow label="Error category" value={operation.errorCategory ?? '—'} />
          <DetailRow
            label="Usage accounting"
            value={ADMIN_USAGE_ACCOUNTING_LABELS[operation.usageAccounting]}
          />
          <DetailRow label="Occurred" value={formatAdminDate(operation.occurredAt)} />
          <DetailRow
            label="Retry"
            value={operation.retriedAt ? formatAdminDate(operation.retriedAt) : 'Not requested'}
          />
        </dl>
      </section>

      <section className="flex flex-col gap-4 rounded-[12px] border border-border bg-surface p-5">
        <h2 className="text-[15px] leading-[20px] font-medium text-foreground">
          Execution evidence
        </h2>
        <dl className="flex flex-col gap-3">
          <DetailRow label="Execution mode" value={recovery.executionMode} />
          <DetailRow label="Provider attempts" value={String(recovery.attemptCount)} />
          <DetailRow label="Dispatch attempts" value={String(recovery.dispatchAttempts)} />
          <DetailRow label="Recovery attempts" value={String(recovery.recoveryAttempts)} />
          <DetailRow
            label="Last recovery"
            value={recovery.lastRecoveryAt ? formatAdminDate(recovery.lastRecoveryAt) : 'None'}
          />
          <DetailRow label="Interruption" value={recovery.interruptionReason ?? '—'} />
          <DetailRow
            label="Cancellation"
            value={
              query.data.cancellation.cancelledAt
                ? `Cancelled ${formatAdminDate(query.data.cancellation.cancelledAt)}`
                : query.data.cancellation.requested
                  ? 'Requested'
                  : 'Not requested'
            }
          />
          <DetailRow
            label="Canonical acceptance"
            value={
              query.data.acceptance === 'accepted'
                ? 'Accepted artifact'
                : query.data.acceptance === 'not-accepted'
                  ? 'Not accepted'
                  : 'Unknown'
            }
          />
          <DetailRow label="Result available" value={query.data.resultAvailable ? 'Yes' : 'No'} />
          <DetailRow
            label="Provider usage"
            value={`${query.data.providerUsage.reported} reported, ${query.data.providerUsage.missing} missing, ${query.data.providerUsage.unknown} unknown; ${query.data.providerUsage.inputTokens} input / ${query.data.providerUsage.outputTokens} output tokens`}
          />
        </dl>
        {query.data.attempts.length === 0 ? (
          <p className="text-[13px] leading-[19px] text-foreground-secondary">
            No provider attempts recorded.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {query.data.attempts.map((attempt) => (
              <li
                key={attempt.attemptNumber}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px] leading-[19px]"
              >
                <span className="text-foreground">
                  Attempt {attempt.attemptNumber} · {attempt.status}
                </span>
                <span className="text-foreground-secondary">
                  {attempt.usageStatus} usage · {attempt.inputTokens ?? '?'} in /{' '}
                  {attempt.outputTokens ?? '?'} out
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
