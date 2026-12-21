import { Link } from '@tanstack/react-router'
import { ArrowLeft, ChevronDown, Undo2, UserX, ShieldOff, Ban } from 'lucide-react'
import { useState } from 'react'
import { AccountAvatar } from '@/components/shared/account-avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/loading'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useSessionStore } from '@/stores/session'
import {
  ADMIN_INTERVAL_LABELS,
  ADMIN_PLAN_LABELS,
  ADMIN_SUBSCRIPTION_STATUS_LABELS,
} from '@/features/admin/domain/admin-labels'
import type { AdminAccountEvent } from '@/features/admin/domain/admin-schema'
import { formatAdminDate, formatAdminDateRange } from '@/features/admin/overview/admin-format'
import type {
  AdminRestrictionWriter,
  AdminUsersReader,
} from '@/features/admin/hooks/use-admin-users'
import { useAdminUserDetailQuery } from '@/features/admin/hooks/use-admin-users'
import type { AdminSubscriptionWriter } from '@/features/admin/hooks/use-admin-subscriptions'
import { AdminAccountStatusText } from '@/features/admin/shared/admin-status-text'
import { adminService as defaultAdminService } from '@/services/admin-client'
import { RestrictionDialog, type RestrictionAction } from './user-restriction-dialog'
import { RevokeSubscriptionDialog } from '@/features/admin/subscriptions/subscription-action-dialogs'

export type AdminUserDetailService = AdminUsersReader &
  AdminRestrictionWriter &
  Pick<AdminSubscriptionWriter, 'revokeSubscription'>

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <dt className="text-[13px] leading-[19px] text-foreground-secondary">{label}</dt>
      <dd className="text-[13px] leading-[19px] text-foreground">{value}</dd>
    </div>
  )
}

function AccountHistory({ events }: { events: readonly AdminAccountEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="text-[13px] leading-[19px] text-foreground-secondary">No recorded activity.</p>
    )
  }
  return (
    <ul className="flex flex-col divide-y divide-border-subtle">
      {events.map((event) => (
        <li key={event.id} className="flex flex-col gap-1 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <span className="text-[13px] leading-[19px] text-foreground">{event.summary}</span>
            <span className="text-[12px] leading-[16px] text-foreground-muted">
              {formatAdminDate(event.occurredAt)}
            </span>
          </div>
          <span className="text-[12px] leading-[16px] text-foreground-secondary">
            {event.actor === 'administrator' ? 'Administrator action' : 'System event'}
            {event.reason ? ` — ${event.reason}` : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}

export interface AdminUserDetailPageProps {
  userId: string
  adminService?: AdminUserDetailService
}

export function AdminUserDetailPage({
  userId,
  adminService = defaultAdminService,
}: AdminUserDetailPageProps) {
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const query = useAdminUserDetailQuery(adminAccountId, userId, adminService)
  const [restrictionDialog, setRestrictionDialog] = useState<RestrictionAction | null>(null)
  const [revokeOpen, setRevokeOpen] = useState(false)

  const detail = query.data ?? null
  const status = detail?.user.accountStatus ?? 'active'

  if (query.isPending) {
    return (
      <div className="flex w-full flex-col gap-5" aria-busy="true">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  if (query.isError || !detail) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Link
          to="/admin/users"
          className="inline-flex items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to users
        </Link>
        <div role="alert" className="rounded-[12px] border border-border bg-surface px-5 py-6">
          <p className="text-[14px] leading-[21px] font-medium text-foreground">
            Couldn&apos;t load this user.
          </p>
          <p className="mt-1 text-[13px] leading-[19px] text-foreground-secondary">
            Check your connection and retry loading the account.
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

  const { user, subscription, events, restriction } = detail
  const revocable = subscription !== null && subscription.subscription.status !== 'expired'

  return (
    <div className="flex w-full flex-col gap-5">
      <Link
        to="/admin/users"
        className="inline-flex w-fit items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to users
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <AccountAvatar
            name={user.displayName}
            avatar={null}
            size={40}
            shape="rounded"
            decorative
          />
          <div className="flex min-w-0 flex-col">
            <h1 className="truncate text-[20px] leading-[28px] font-medium text-foreground">
              {user.displayName}
            </h1>
            <p className="truncate text-[13px] leading-[18px] text-foreground-secondary">
              {user.email}
            </p>
          </div>
          <AdminAccountStatusText status={user.accountStatus} />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Account actions for ${user.displayName}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
          >
            Actions
            <ChevronDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[220px]">
            <DropdownMenuItem
              disabled={status !== 'active'}
              onClick={() => setRestrictionDialog('suspend')}
            >
              <UserX className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Suspend account</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={status === 'banned'}
              onClick={() => setRestrictionDialog('ban')}
            >
              <Ban className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Ban account</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={status === 'active'}
              onClick={() => setRestrictionDialog('restore')}
            >
              <ShieldOff className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Restore access</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive disabled={!revocable} onClick={() => setRevokeOpen(true)}>
              <Undo2 className="size-[15px]" aria-hidden="true" />
              <span>Revoke subscription</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="subscription">Subscription</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="history">Account history</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="flex flex-col gap-4">
            <section className="flex flex-col gap-3.5 rounded-[12px] border border-border bg-surface p-5">
              <h2 className="text-[15px] leading-[20px] font-medium text-foreground">
                Account information
              </h2>
              <dl className="flex flex-col gap-3">
                <InfoRow label="User ID" value={user.userId} />
                <InfoRow
                  label="Sign-in provider"
                  value={
                    user.signInProvider === 'google'
                      ? 'Google'
                      : user.signInProvider === 'github'
                        ? 'GitHub'
                        : 'Unknown'
                  }
                />
                <InfoRow label="Registered" value={formatAdminDate(user.registeredAt)} />
                <InfoRow label="Projects" value={String(user.projectCount)} />
                <InfoRow
                  label="Account status"
                  value={
                    user.accountStatus === 'active'
                      ? 'Active'
                      : `${user.accountStatus === 'banned' ? 'Banned' : 'Suspended'}${
                          restriction?.endsAt
                            ? ` — ends ${formatAdminDate(restriction.endsAt)}`
                            : ''
                        }`
                  }
                />
              </dl>
            </section>

            <section className="flex flex-col gap-3.5 rounded-[12px] border border-border bg-surface p-5">
              <h2 className="text-[15px] leading-[20px] font-medium text-foreground">
                Current subscription
              </h2>
              {subscription ? (
                <dl className="flex flex-col gap-3">
                  <InfoRow
                    label="Plan"
                    value={`${ADMIN_PLAN_LABELS[subscription.subscription.planId]}${
                      subscription.subscription.billingInterval
                        ? ` — ${ADMIN_INTERVAL_LABELS[subscription.subscription.billingInterval]}`
                        : ''
                    }`}
                  />
                  <InfoRow
                    label="Status"
                    value={ADMIN_SUBSCRIPTION_STATUS_LABELS[subscription.subscription.status]}
                  />
                  <InfoRow
                    label="Renews"
                    value={
                      subscription.subscription.periodEnd
                        ? formatAdminDate(subscription.subscription.periodEnd)
                        : '—'
                    }
                  />
                  <InfoRow
                    label="Monthly AI usage"
                    value={
                      subscription.usage.allowance === null
                        ? 'Unavailable — commercial allowance not configured'
                        : `${subscription.usage.consumed} / ${subscription.usage.allowance}${
                            subscription.usage.periodEnd
                              ? ` — resets ${formatAdminDate(subscription.usage.periodEnd)}`
                              : ''
                          }`
                    }
                  />
                  <InfoRow label="Extra usage" value="Not available" />
                </dl>
              ) : (
                <p className="text-[13px] leading-[19px] text-foreground-secondary">
                  No paid subscription. The account is on the Free plan
                  {user.monthlyUsagePercent === null
                    ? '.'
                    : ` — monthly AI usage ${user.monthlyUsagePercent}%.`}
                </p>
              )}
            </section>
          </div>
        </TabsContent>

        <TabsContent value="subscription">
          {subscription ? (
            <section className="flex flex-col gap-3.5 rounded-[12px] border border-border bg-surface p-5">
              <dl className="flex flex-col gap-3">
                <InfoRow label="Subscription ID" value={subscription.id} />
                <InfoRow
                  label="Plan"
                  value={`${ADMIN_PLAN_LABELS[subscription.subscription.planId]}${
                    subscription.subscription.billingInterval
                      ? ` (${ADMIN_INTERVAL_LABELS[subscription.subscription.billingInterval]})`
                      : ''
                  }`}
                />
                <InfoRow
                  label="Current period"
                  value={formatAdminDateRange(
                    subscription.subscription.periodStart,
                    subscription.subscription.periodEnd,
                  )}
                />
                <InfoRow
                  label="Monthly AI usage"
                  value={
                    subscription.usage.allowance === null
                      ? 'Unavailable — commercial allowance not configured'
                      : `${subscription.usage.consumed} / ${subscription.usage.allowance}`
                  }
                />
              </dl>
              <Link
                to="/admin/subscriptions/$subscriptionId"
                params={{ subscriptionId: subscription.id }}
                className="w-fit text-[13px] leading-[18px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Open subscription detail
              </Link>
            </section>
          ) : (
            <p className="text-[13px] leading-[19px] text-foreground-secondary">
              This account has no paid subscription.
            </p>
          )}
        </TabsContent>

        <TabsContent value="transactions">
          <p className="text-[13px] leading-[19px] text-foreground-secondary">
            Account-scoped transaction history is implemented with the Transactions management
            surface in F23.
          </p>
        </TabsContent>

        <TabsContent value="history">
          <div className="rounded-[12px] border border-border bg-surface p-5">
            <AccountHistory events={events} />
          </div>
        </TabsContent>
      </Tabs>

      {restrictionDialog && adminAccountId ? (
        <RestrictionDialog
          action={restrictionDialog}
          targets={[
            {
              id: user.id,
              displayName: user.displayName,
              email: user.email,
              accountStatus: user.accountStatus,
              restriction,
            },
          ]}
          adminAccountId={adminAccountId}
          adminService={adminService}
          onClose={() => setRestrictionDialog(null)}
        />
      ) : null}

      {revokeOpen && subscription && adminAccountId ? (
        <RevokeSubscriptionDialog
          subscriptionId={subscription.id}
          userDisplayName={user.displayName}
          adminAccountId={adminAccountId}
          adminService={adminService}
          onClose={() => setRevokeOpen(false)}
        />
      ) : null}
    </div>
  )
}
