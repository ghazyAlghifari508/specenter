import { useNavigate } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'
import { PLAN_CATALOG, PLAN_ORDER, type PlanId } from '@/features/pricing/pricing-content'
import { readSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import type {
  AccountBillingRecord,
  BillingInterval,
} from '@/features/billing/domain/billing-schema'
import {
  createCheckoutIntent,
  writeCheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import { PLAN_SELECTION_FEATURES } from '@/features/billing/domain/billing-catalog'
import { getPlanAction, type PlanAction } from '@/features/billing/domain/subscription-policy'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { mockBillingService } from '@/services/mock/billing'
import { useMockSessionStore } from '@/stores/mock-session'
import { cn } from '@/lib/cn'
import { BillingLoadError } from './billing-recovery'
import { BillingTopbar } from './billing-topbar'
import { PlanChangeDialog } from './plan-change-dialog'

function resolveAction(billing: AccountBillingRecord, targetPlanId: PlanId): PlanAction {
  const subscription = billing.subscription
  if (subscription.scheduledPlanId) {
    if (targetPlanId === subscription.planId) return 'current'
    return 'unavailable'
  }
  if (subscription.status === 'expired' && targetPlanId === 'free') {
    return 'current'
  }
  return getPlanAction(subscription, targetPlanId)
}

function actionLabel(action: PlanAction, targetPlanId: PlanId): string {
  if (action === 'current') return 'Current plan'
  if (action === 'upgrade') return 'Upgrade'
  if (action === 'downgrade') return 'Downgrade'
  if (action === 'renew') return 'Renew'
  return targetPlanId === 'free' ? 'Unavailable' : 'Unavailable'
}

function priceMain(planId: PlanId, interval: BillingInterval): string {
  const plan = PLAN_CATALOG[planId]
  if (plan.price.status === 'known') {
    return `$${plan.price.amount}`
  }
  return interval === 'yearly' ? 'Yearly plan' : 'Monthly plan'
}

function PlanSelectionCard({
  planId,
  billing,
  interval,
  onChoose,
}: {
  planId: PlanId
  billing: AccountBillingRecord
  interval: BillingInterval
  onChoose: (action: PlanAction) => void
}) {
  const plan = PLAN_CATALOG[planId]
  const action = resolveAction(billing, planId)
  const scheduled = billing.subscription.scheduledPlanId === planId && action === 'unavailable'
  const disabled = action === 'current' || action === 'unavailable'

  return (
    <article
      className={cn(
        'flex flex-col gap-[18px] rounded-[12px] border bg-surface p-6',
        planId === 'pro' ? 'border-accent' : 'border-border',
      )}
    >
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[18px] font-semibold leading-[23px] text-foreground">{plan.name}</h2>
        <p className="text-[13px] leading-[17px] text-foreground-secondary">{plan.description}</p>
      </div>

      <div className="flex flex-wrap items-baseline gap-1.5">
        <span className="text-[22px] font-semibold leading-[29px] text-foreground">
          {priceMain(planId, interval)}
        </span>
        <span className="text-[12px] text-foreground-muted">
          {plan.price.status === 'known'
            ? 'forever'
            : interval === 'yearly'
              ? 'yearly billing — price at checkout'
              : 'price at checkout'}
        </span>
      </div>

      <div className="flex flex-col gap-0.5 rounded-[8px] border border-border bg-surface-subtle px-3 py-2.5">
        <p className="text-[13px] font-medium text-foreground">
          {plan.extraUsageEligible
            ? 'Monthly AI usage — Extra usage eligible'
            : 'Monthly AI usage — no rollover'}
        </p>
        <p className="text-[11px] leading-4 text-foreground-muted">
          Monthly usage allowance — placeholder
        </p>
      </div>

      <div>
        <Button
          variant={action === 'upgrade' || action === 'renew' ? 'primary' : 'secondary'}
          size="sm"
          className="!h-[35px] px-3.5"
          disabled={disabled}
          title={
            action === 'unavailable'
              ? 'Manage your current subscription before changing plans.'
              : undefined
          }
          onClick={() => onChoose(action)}
        >
          {scheduled ? 'Scheduled' : actionLabel(action, planId)}
        </Button>
      </div>

      <ul className="flex flex-col gap-2">
        {PLAN_SELECTION_FEATURES[planId].map((feature) => (
          <li
            key={feature}
            className="flex items-start gap-2 text-[13px] leading-[17px] text-foreground-secondary"
          >
            <Check
              className="mt-0.5 size-3.5 shrink-0 text-foreground-secondary"
              aria-hidden="true"
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </article>
  )
}

function PlanSelectionContent({
  billing,
  interval,
  billingService,
}: {
  billing: AccountBillingRecord
  interval: BillingInterval
  billingService: BillingService
}) {
  const navigate = useNavigate()
  const [dialogTarget, setDialogTarget] = useState<{
    mode: 'upgrade' | 'downgrade'
    planId: PlanId
  } | null>(null)
  const [errorVisible, setErrorVisible] = useState(false)

  function handleRenew() {
    setErrorVisible(false)
    try {
      const intent = createCheckoutIntent({
        billing,
        request: {
          accountId: billing.accountId,
          purpose: 'renew',
          targetPlanId: billing.subscription.planId === 'max' ? 'max' : 'pro',
          billingInterval: billing.subscription.billingInterval,
          expectedSubscriptionRevision: billing.subscription.revision,
          returnDestination: '/settings/billing/plans',
        },
      })
      writeCheckoutIntent(intent)
      void navigate({ to: '/settings/billing/checkout' })
    } catch {
      setErrorVisible(true)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[996px] flex-col gap-7 px-4 py-8 md:px-6 md:py-10">
      <header className="flex flex-col items-center gap-1.5 text-center">
        <h1 className="text-[22px] font-semibold leading-[29px] tracking-[-0.02em] text-foreground md:text-[26px] md:leading-[34px] lg:text-[30px] lg:leading-[39px]">
          Choose your plan
        </h1>
        <p className="max-w-[420px] text-[13px] leading-[19px] text-foreground-secondary md:text-[15px] md:leading-[21px]">
          Compare plans, monthly AI usage allowances, and extra usage eligibility.
        </p>
        {interval === 'yearly' ? (
          <p className="text-[12px] leading-4 text-foreground-muted">
            Yearly billing interval preserved from your pricing selection. Price is confirmed at
            checkout.
          </p>
        ) : null}
      </header>

      {errorVisible ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-[10px] border border-danger/25 bg-danger/[0.06] px-4 py-3 text-danger-text sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-[13px] font-medium">Couldn&apos;t prepare checkout.</p>
            <p className="text-[12px] leading-[18px]">No plan changes were applied.</p>
          </div>
          <Button variant="secondary" size="sm" className="!h-[35px]" onClick={handleRenew}>
            Try again
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-[18px]">
        {PLAN_ORDER.map((planId) => (
          <PlanSelectionCard
            key={planId}
            planId={planId}
            billing={billing}
            interval={interval}
            onChoose={(action) => {
              if (action === 'unavailable' || action === 'current') {
                return
              }
              if (action === 'renew') {
                handleRenew()
                return
              }
              setDialogTarget({ mode: action, planId })
            }}
          />
        ))}
      </div>

      {dialogTarget ? (
        <PlanChangeDialog
          mode={dialogTarget.mode}
          billing={billing}
          targetPlanId={dialogTarget.planId}
          billingInterval={interval}
          billingService={billingService}
          onClose={() => setDialogTarget(null)}
        />
      ) : null}
    </div>
  )
}

export function PlanSelectionPage({
  billingService = mockBillingService,
}: {
  billingService?: BillingService
}) {
  const user = useMockSessionStore((state) => state.user)
  const query = useBillingQuery(user?.id, billingService)
  const selectedInterval = readSelectedPlanDraft()?.billingPeriod
  const currentInterval = query.data?.subscription.billingInterval
  const interval: BillingInterval = currentInterval ?? selectedInterval ?? 'monthly'

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <BillingTopbar backLabel="Back to billing" />
      <main className="min-h-0 flex-1">
        {query.isPending ? (
          <div className="mx-auto flex w-full max-w-[996px] flex-col gap-7 px-4 py-8 md:px-6 md:py-10">
            <p className="sr-only" role="status">
              Loading plan selection.
            </p>
            <Skeleton className="mx-auto h-9 w-[240px]" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-[18px]">
              <Skeleton className="h-[360px] rounded-[12px]" />
              <Skeleton className="h-[360px] rounded-[12px]" />
              <Skeleton className="h-[360px] rounded-[12px]" />
            </div>
          </div>
        ) : query.isError || !query.data || !user ? (
          <div className="mx-auto flex w-full max-w-[740px] flex-col gap-6 px-4 py-8 md:px-6 md:py-10">
            <BillingLoadError
              onRetry={() => {
                void query.refetch()
              }}
              isRetrying={query.isFetching}
            />
          </div>
        ) : (
          <PlanSelectionContent
            billing={query.data}
            interval={interval}
            billingService={billingService}
          />
        )}
      </main>
    </div>
  )
}
