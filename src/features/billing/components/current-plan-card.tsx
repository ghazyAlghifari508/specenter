import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/components/ui/toast'
import { PLAN_CATALOG } from '@/features/pricing/pricing-content'
import type { AccountBillingRecord } from '@/features/billing/domain/billing-schema'
import {
  createCheckoutIntent,
  writeCheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import { canUseExtraUsage, computeUsageNumbers } from '@/features/billing/domain/usage-policy'
import { useResumeSubscriptionMutation } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { cn } from '@/lib/cn'
import { BillingMutationError } from './billing-recovery'
import { CancelSubscriptionDialog } from './cancel-subscription-dialog'
import { ExtraUsageDialog } from './extra-usage-dialog'
import { ManagePlanMenu } from './manage-plan-menu'
import { PricingModal } from './pricing-modal'
import { UsageMeter } from './usage-meter'

function planName(planId: AccountBillingRecord['subscription']['planId']): string {
  return PLAN_CATALOG[planId].name
}

function subscriptionLine(billing: AccountBillingRecord): {
  text: string
  tone: 'muted' | 'warning' | 'danger'
} | null {
  const subscription = billing.subscription
  const date = formatBillingDate(subscription.periodEnd)
  if (subscription.status === 'expired') {
    return {
      text: date ? `Expired on ${date} — Paid entitlements inactive` : 'Paid entitlements inactive',
      tone: 'danger',
    }
  }
  if (subscription.status === 'ending') {
    return {
      text: date ? `Ends on ${date} — Won't renew` : "Won't renew",
      tone: 'warning',
    }
  }
  if (subscription.status === 'active') {
    const interval =
      subscription.billingInterval === 'yearly' ? 'Yearly subscription' : 'Monthly subscription'
    return {
      text: date ? `${interval} — Renews ${date}` : interval,
      tone: 'muted',
    }
  }
  return null
}

export function CurrentPlanCard({
  billing,
  billingService = serverBillingService,
  onRetryUsage,
}: {
  billing: AccountBillingRecord
  billingService?: BillingService
  onRetryUsage: () => void
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const resumeMutation = useResumeSubscriptionMutation(billing.accountId, billingService)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [extraOpen, setExtraOpen] = useState(false)
  const [pricingOpen, setPricingOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const subscription = billing.subscription
  const isFree = subscription.status === 'free'
  const isExpired = subscription.status === 'expired'
  const isEnding = subscription.status === 'ending'
  const isActive = subscription.status === 'active'
  const numbers = computeUsageNumbers(billing.usage)
  const line = subscriptionLine(billing)
  const scheduledDate = formatBillingDate(subscription.periodEnd)
  const extraEligible = canUseExtraUsage(billing)
  const allExhausted =
    numbers !== null && numbers.monthlyRemaining === 0 && numbers.extraRemaining === 0
  const monthlyExhausted = numbers !== null && numbers.monthlyRemaining === 0

  function goToPlans() {
    setPricingOpen(true)
  }

  function handleRenew() {
    setActionError(null)
    try {
      const intent = createCheckoutIntent({
        billing,
        request: {
          accountId: billing.accountId,
          purpose: 'renew',
          targetPlanId:
            subscription.planId === 'max'
              ? 'max'
              : subscription.planId === 'starter'
                ? 'starter'
                : 'pro',
          billingInterval: subscription.billingInterval,
          expectedSubscriptionRevision: subscription.revision,
          returnDestination: '/settings/billing',
        },
      })
      writeCheckoutIntent(intent)
      void navigate({ to: '/settings/billing/checkout' })
    } catch {
      setActionError("Couldn't prepare checkout. No plan changes were applied.")
    }
  }

  async function handleResume() {
    setActionError(null)
    try {
      await resumeMutation.mutateAsync(subscription.revision)
      toast.add({
        title: 'Subscription resumed',
        description: 'Scheduled nonrenewal was removed. No payment was charged.',
        timeout: 5000,
      })
    } catch {
      setActionError("Couldn't update subscription.")
    }
  }

  const monthlyTone = allExhausted ? 'danger' : monthlyExhausted ? 'warning' : 'accent'
  const monthlyFoot = allExhausted
    ? isFree
      ? 'Available AI usage: 0 remaining. Wait until your monthly allowance resets or upgrade your plan.'
      : 'Available AI usage: 0 remaining. Add extra usage or wait until your monthly allowance resets.'
    : numbers && monthlyExhausted
      ? `Monthly allowance exhausted — Using extra usage automatically (${numbers.extraRemaining} remaining)`
      : numbers
        ? `${numbers.monthlyRemaining} remaining`
        : ''
  const monthlyEntitlement =
    !allExhausted && !monthlyExhausted && isFree && numbers
      ? 'Extra usage available on Pro & Max.'
      : null

  return (
    <section
      aria-labelledby="current-plan-heading"
      className="flex flex-col gap-4 rounded-[10px] border border-border bg-surface p-5"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p
            id="current-plan-heading"
            className="text-[12px] font-medium leading-4 text-foreground-muted"
          >
            Current plan
          </p>
          <p className="text-[20px] font-semibold leading-[26px] text-foreground md:text-[22px] md:leading-[29px]">
            {isExpired
              ? `${planName(subscription.planId)} (Expired)`
              : planName(subscription.planId)}
          </p>
          {line ? (
            <p
              className={cn(
                'text-[13px] leading-[17px]',
                line.tone === 'danger'
                  ? 'text-danger-text'
                  : line.tone === 'warning'
                    ? 'text-warning'
                    : 'text-foreground-secondary',
              )}
            >
              {line.text}
            </p>
          ) : null}
          {subscription.scheduledPlanId ? (
            <p className="text-[12px] leading-4 text-foreground-secondary">
              Changes to {planName(subscription.scheduledPlanId)}
              {scheduledDate ? ` on ${scheduledDate}` : ' next period'}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isFree ? (
            <Button size="sm" className="!h-[33px] px-3.5" onClick={goToPlans}>
              Upgrade plan
            </Button>
          ) : isActive ? (
            <ManagePlanMenu
              onChangePlan={goToPlans}
              onCancelSubscription={() => setCancelOpen(true)}
            />
          ) : isEnding ? (
            <Button
              size="sm"
              className="!h-[33px] px-3.5"
              disabled={resumeMutation.isPending}
              onClick={() => {
                void handleResume()
              }}
            >
              {resumeMutation.isPending ? 'Resuming...' : 'Resume subscription'}
            </Button>
          ) : (
            <Button size="sm" className="!h-[33px] px-3.5" onClick={handleRenew}>
              Renew plan
            </Button>
          )}
        </div>
      </div>

      {actionError ? (
        <BillingMutationError
          message={actionError}
          description={
            actionError.includes('checkout')
              ? 'Your subscription is unchanged.'
              : 'No plan changes were applied. Please try again.'
          }
        />
      ) : null}

      <Separator className="bg-border-subtle" />

      {billing.usage.status === 'unavailable' ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-[8px] border border-border bg-surface-subtle px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-[13px] font-medium text-foreground">Couldn&apos;t load usage.</p>
          <Button variant="secondary" size="sm" className="!h-[35px]" onClick={onRetryUsage}>
            Try again
          </Button>
        </div>
      ) : billing.usage.status === 'unconfigured' ? (
        <div className="flex flex-col gap-1 rounded-[8px] border border-border bg-surface-subtle px-4 py-3">
          <p className="text-[13px] font-medium text-foreground">AI usage is not configured yet.</p>
          <p className="text-[12px] leading-4 text-foreground-secondary">
            AI-assisted planning remains available while commercial usage policy is pending
            approval. No allowance or charge is applied, and this is not unlimited usage.
          </p>
        </div>
      ) : isExpired ? (
        <p className="text-[13px] leading-[18px] text-foreground-secondary">
          Renew your subscription to restore monthly AI allowance.
        </p>
      ) : numbers ? (
        <div className="flex flex-col gap-4 md:gap-[18px]">
          <UsageMeter
            label="Monthly allowance"
            used={numbers.monthlyUsed}
            granted={numbers.monthlyGranted}
            percent={numbers.monthlyPercent}
            rightLabel={
              monthlyExhausted ? '100%' : `${numbers.monthlyUsed} / ${numbers.monthlyGranted} used`
            }
            footLeft={monthlyFoot}
            tone={monthlyTone}
            footRight={
              billing.usage.monthlyResetAt
                ? `Resets ${formatBillingDate(billing.usage.monthlyResetAt) ?? ''}`
                : undefined
            }
          />

          {monthlyEntitlement ? (
            <p className="-mt-1 text-[12px] leading-4 text-foreground-muted">
              {monthlyEntitlement}
            </p>
          ) : null}

          {extraEligible ? (
            <UsageMeter
              label="Extra usage"
              used={numbers.extraUsed}
              granted={numbers.extraGranted}
              percent={numbers.extraPercent}
              rightLabel={
                numbers.extraGranted === 0
                  ? '0 available'
                  : `${numbers.extraUsed} / ${numbers.extraGranted} used`
              }
              footLeft={
                numbers.extraGranted === 0
                  ? 'Add extra usage whenever you need more AI usage.'
                  : `${numbers.extraRemaining} remaining — Monthly allowance used first`
              }
              tone={numbers.extraRemaining === 0 && numbers.extraGranted > 0 ? 'warning' : 'accent'}
              footRight={
                <button
                  type="button"
                  onClick={() => setExtraOpen(true)}
                  className="rounded-[4px] text-[12px] font-medium text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  + Add usage
                </button>
              }
            />
          ) : null}
        </div>
      ) : (
        <p className="text-[13px] leading-[18px] text-danger-text">Couldn&apos;t load usage.</p>
      )}

      {cancelOpen ? (
        <CancelSubscriptionDialog
          billing={billing}
          billingService={billingService}
          onClose={() => setCancelOpen(false)}
        />
      ) : null}

      {extraOpen ? (
        <ExtraUsageDialog billing={billing} onClose={() => setExtraOpen(false)} />
      ) : null}
      <PricingModal
        open={pricingOpen}
        onOpenChange={setPricingOpen}
        billingService={billingService}
      />
    </section>
  )
}
