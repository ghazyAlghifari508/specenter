import { useNavigate } from '@tanstack/react-router'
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
import { BillingPeriodSelector } from '@/features/pricing/components/billing-period-selector'
import { PricingMatrix } from '@/features/pricing/components/pricing-matrix'
import { readSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import type { BillingPeriod } from '@/features/pricing/pricing-content'
import type {
  AccountBillingRecord,
  BillingInterval,
  BillingPlanId,
} from '@/features/billing/domain/billing-schema'
import {
  createCheckoutIntent,
  writeCheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import { getPlanAction, type PlanAction } from '@/features/billing/domain/subscription-policy'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { useSessionStore } from '@/stores/session'
import { BillingLoadError } from './billing-recovery'
import { PlanChangeDialog } from './plan-change-dialog'

/**
 * The one shared pricing modal. It renders the exact public pricing cards
 * with the authenticated user's subscription state, so every upgrade entry
 * point (implementation entitlement, billing settings, usage limits) shows
 * the same approved presentation without leaving the current workspace.
 */
export function PricingModal({
  open,
  onOpenChange,
  billingService = serverBillingService,
  title = 'Choose your plan',
  description,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  billingService?: BillingService
  title?: string
  description?: string
}) {
  if (!open) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[min(1152px,calc(100vw-3rem))] max-h-[calc(100dvh-3rem)] !gap-0 overflow-hidden p-6 md:p-8">
        <PricingModalContent
          billingService={billingService}
          title={title}
          description={description}
        />
      </DialogContent>
    </Dialog>
  )
}

function resolveAction(billing: AccountBillingRecord, targetPlanId: BillingPlanId): PlanAction {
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

function actionLabel(action: PlanAction): string {
  if (action === 'current') return 'Current plan'
  if (action === 'upgrade') return 'Upgrade'
  if (action === 'downgrade') return 'Downgrade'
  if (action === 'renew') return 'Renew'
  return 'Unavailable'
}

function PricingModalContent({
  billingService,
  title,
  description,
}: {
  billingService: BillingService
  title: string
  description?: string
}) {
  const navigate = useNavigate()
  const user = useSessionStore((state) => state.user)
  const query = useBillingQuery(user?.id, billingService)
  const billing = query.data
  const [periodOverride, setPeriodOverride] = useState<BillingPeriod | null>(null)
  const [dialogTarget, setDialogTarget] = useState<{
    mode: 'upgrade' | 'downgrade'
    planId: BillingPlanId
  } | null>(null)
  const [errorVisible, setErrorVisible] = useState(false)

  const interval: BillingInterval =
    periodOverride ??
    billing?.subscription.billingInterval ??
    readSelectedPlanDraft()?.billingPeriod ??
    'monthly'

  function handleRenew() {
    if (!billing || billing.subscription.planId === 'free') {
      return
    }
    setErrorVisible(false)
    try {
      const intent = createCheckoutIntent({
        billing,
        request: {
          accountId: billing.accountId,
          purpose: 'renew',
          targetPlanId: billing.subscription.planId,
          billingInterval: billing.subscription.billingInterval,
          expectedSubscriptionRevision: billing.subscription.revision,
          returnDestination: '/settings/billing',
        },
      })
      writeCheckoutIntent(intent)
      void navigate({ to: '/settings/billing/checkout' })
    } catch {
      setErrorVisible(true)
    }
  }

  function handleChoose(planId: BillingPlanId, action: PlanAction) {
    if (action === 'unavailable' || action === 'current') {
      return
    }
    if (action === 'renew') {
      handleRenew()
      return
    }
    setDialogTarget({ mode: action, planId })
  }

  return (
    <>
      <div className="pricing-modal-scroll min-h-0 flex-1 overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="!text-[26px] !font-medium !leading-[1.25]">{title}</DialogTitle>
          {description ? (
            <DialogDescription className="!text-[15px] !leading-[1.5]">
              {description}
            </DialogDescription>
          ) : null}
        </DialogHeader>

        {query.isPending ? (
          <div className="mt-6 flex flex-col gap-6" aria-busy="true">
            <p className="sr-only" role="status">
              Loading plans.
            </p>
            <Skeleton className="mx-auto h-10 w-[220px]" />
            <PricingMatrix
              billingPeriod={interval}
              renderPlanAction={() => <Skeleton className="h-10 w-full" />}
            />
          </div>
        ) : query.isError || !billing || !user ? (
          <div className="mt-6">
            <BillingLoadError
              onRetry={() => {
                void query.refetch()
              }}
              isRetrying={query.isFetching}
            />
          </div>
        ) : (
          <div className="mt-5 flex flex-col">
            <BillingPeriodSelector
              billingPeriod={interval}
              onBillingPeriodChange={setPeriodOverride}
              className="items-center self-center md:items-center"
            />
            {interval === 'yearly' ? (
              <p className="mt-2 text-center text-[12px] leading-4 text-foreground-muted">
                Yearly billing is charged once for twelve months of access. Monthly AI usage still
                resets each month.
              </p>
            ) : null}

            {errorVisible ? (
              <div
                role="alert"
                className="mt-5 flex flex-col gap-2 rounded-[10px] border border-danger/25 bg-danger/[0.06] px-4 py-3 text-danger-text sm:flex-row sm:items-center sm:justify-between"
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

            <PricingMatrix
              billingPeriod={interval}
              className="mt-5"
              renderPlanAction={(tier, { variant }) => {
                const planId = tier.id
                const action = resolveAction(billing, planId)
                const scheduled =
                  billing.subscription.scheduledPlanId === planId && action === 'unavailable'
                const planAvailability = billing.checkoutAvailability?.plans[planId]
                const checkoutUnavailable =
                  planId !== 'free' &&
                  planAvailability !== undefined &&
                  !(interval === 'yearly' ? planAvailability.yearly : planAvailability.monthly)
                const disabled =
                  action === 'current' || action === 'unavailable' || checkoutUnavailable

                return (
                  <Button
                    variant={variant}
                    size="md"
                    className="w-full justify-center"
                    disabled={disabled}
                    title={
                      checkoutUnavailable
                        ? 'Checkout is not configured for this plan yet.'
                        : action === 'unavailable'
                          ? 'Manage your current subscription before changing plans.'
                          : undefined
                    }
                    onClick={() => handleChoose(planId, action)}
                  >
                    {scheduled ? 'Scheduled' : actionLabel(action)}
                  </Button>
                )
              }}
            />
          </div>
        )}
      </div>

      {dialogTarget && billing ? (
        <PlanChangeDialog
          mode={dialogTarget.mode}
          billing={billing}
          targetPlanId={dialogTarget.planId}
          billingInterval={interval}
          billingService={billingService}
          onClose={() => setDialogTarget(null)}
        />
      ) : null}
    </>
  )
}
