import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'
import { useSessionStore } from '@/stores/session'
import {
  ADMIN_INTERVAL_LABELS,
  ADMIN_PLAN_LABELS,
  ADMIN_SUBSCRIPTION_SOURCE_LABELS,
  ADMIN_SUBSCRIPTION_STATUS_LABELS,
} from '@/features/admin/domain/admin-labels'
import { formatAdminDate, formatAdminDateRange } from '@/features/admin/overview/admin-format'
import type { AdminSubscriptionsService } from '@/features/admin/hooks/use-admin-subscriptions'
import { useAdminSubscriptionDetailQuery } from '@/features/admin/hooks/use-admin-subscriptions'
import { adminService as defaultAdminService } from '@/services/admin-client'
import {
  ChangePlanDialog,
  CorrectUsageDialog,
  ExtendSubscriptionDialog,
  RevokeSubscriptionDialog,
} from './subscription-action-dialogs'

type ActionDialog = 'change-plan' | 'extend' | 'correct-usage' | 'revoke' | null

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <dt className="text-[13px] leading-[19px] text-foreground-secondary">{label}</dt>
      <dd className="text-[13px] leading-[19px] text-foreground">{value}</dd>
    </div>
  )
}

export interface AdminSubscriptionDetailPageProps {
  subscriptionId: string
  adminService?: AdminSubscriptionsService
}

export function AdminSubscriptionDetailPage({
  subscriptionId,
  adminService = defaultAdminService,
}: AdminSubscriptionDetailPageProps) {
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const query = useAdminSubscriptionDetailQuery(adminAccountId, subscriptionId, adminService)
  const [dialog, setDialog] = useState<ActionDialog>(null)

  if (query.isPending) {
    return (
      <div className="flex w-full flex-col gap-5" aria-busy="true">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Link
          to="/admin/subscriptions"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to subscriptions
        </Link>
        <div role="alert" className="rounded-[12px] border border-border bg-surface px-5 py-6">
          <p className="text-[14px] leading-[21px] font-medium text-foreground">
            Couldn&apos;t load this subscription.
          </p>
          <p className="mt-1 text-[13px] leading-[19px] text-foreground-secondary">
            Check your connection and retry loading the subscription.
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

  const detail = query.data
  const record = detail.subscription
  const subscription = record.subscription
  const usagePercent =
    record.usage.allowance && record.usage.allowance > 0
      ? Math.round((record.usage.consumed / record.usage.allowance) * 100)
      : null

  return (
    <div className="flex w-full flex-col gap-5">
      <Link
        to="/admin/subscriptions"
        className="inline-flex w-fit items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to subscriptions
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[20px] leading-[28px] font-medium text-foreground">
          {record.id} — {record.userDisplayName}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" disabled onClick={() => setDialog('change-plan')}>
            Change plan
          </Button>
          <Button variant="secondary" size="sm" disabled onClick={() => setDialog('extend')}>
            Extend
          </Button>
          <Button variant="secondary" size="sm" disabled onClick={() => setDialog('correct-usage')}>
            Correct usage
          </Button>
          <Button variant="destructive" size="sm" disabled onClick={() => setDialog('revoke')}>
            Revoke
          </Button>
        </div>
      </div>

      <p className="text-[12px] leading-[16px] text-foreground-secondary">
        Subscription grants, plan changes, extensions, usage corrections and revocation are
        unavailable until commercial policy is approved. Verified payment activation is the
        supported path.
      </p>

      <section className="flex flex-col gap-4 rounded-[12px] border border-border bg-surface p-5">
        <dl className="flex flex-col gap-3">
          <DetailRow label="Subscription ID" value={record.id} />
          <DetailRow
            label="Current plan"
            value={`${ADMIN_PLAN_LABELS[subscription.planId]}${
              subscription.billingInterval
                ? ` (${ADMIN_INTERVAL_LABELS[subscription.billingInterval]})`
                : ''
            }`}
          />
          <DetailRow label="Source" value={ADMIN_SUBSCRIPTION_SOURCE_LABELS[record.source]} />
          <DetailRow
            label="Current period"
            value={formatAdminDateRange(subscription.periodStart, subscription.periodEnd)}
          />
          <DetailRow
            label="Monthly AI usage"
            value={
              usagePercent === null
                ? 'Unavailable — commercial allowance not configured'
                : `${usagePercent}%${
                    record.usage.periodEnd
                      ? ` — resets ${formatAdminDate(record.usage.periodEnd)}`
                      : ''
                  }`
            }
          />
          <DetailRow label="Linked transaction" value={detail.linkedTransactionDisplayId ?? '—'} />
          <DetailRow label="Status" value={ADMIN_SUBSCRIPTION_STATUS_LABELS[subscription.status]} />
          {subscription.scheduledPlanId ? (
            <DetailRow
              label="Scheduled change"
              value={`${ADMIN_PLAN_LABELS[subscription.scheduledPlanId]} — next period`}
            />
          ) : null}
        </dl>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[12px] leading-[16px] text-foreground-secondary">
            <span>Monthly allowance</span>
            <span>
              {usagePercent === null
                ? 'Not configured'
                : `${record.usage.consumed} / ${record.usage.allowance}`}
            </span>
          </div>
          {usagePercent === null ? (
            <p className="text-[12px] leading-[16px] text-foreground-secondary">
              No approved commercial allowance exists. Provider token usage is recorded separately
              and is never converted into an invented percentage.
            </p>
          ) : (
            <div
              role="progressbar"
              aria-label="Monthly AI usage"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={usagePercent}
              className="h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary"
            >
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${usagePercent}%` }}
              />
            </div>
          )}
        </div>
      </section>

      {adminAccountId ? (
        <>
          {dialog === 'change-plan' ? (
            <ChangePlanDialog
              detail={detail}
              adminAccountId={adminAccountId}
              adminService={adminService}
              onClose={() => setDialog(null)}
            />
          ) : null}
          {dialog === 'extend' ? (
            <ExtendSubscriptionDialog
              detail={detail}
              adminAccountId={adminAccountId}
              adminService={adminService}
              onClose={() => setDialog(null)}
            />
          ) : null}
          {dialog === 'correct-usage' ? (
            <CorrectUsageDialog
              detail={detail}
              adminAccountId={adminAccountId}
              adminService={adminService}
              onClose={() => setDialog(null)}
            />
          ) : null}
          {dialog === 'revoke' ? (
            <RevokeSubscriptionDialog
              subscriptionId={record.id}
              userDisplayName={record.userDisplayName}
              adminAccountId={adminAccountId}
              adminService={adminService}
              onClose={() => setDialog(null)}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}
