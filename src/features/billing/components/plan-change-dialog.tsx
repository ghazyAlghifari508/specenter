import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/components/ui/toast'
import { PLAN_CATALOG } from '@/features/pricing/pricing-content'
import type {
  AccountBillingRecord,
  BillingInterval,
  BillingPlanId,
} from '@/features/billing/domain/billing-schema'
import {
  createCheckoutIntent,
  writeCheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import { useSchedulePlanChangeMutation } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { BillingMutationError } from './billing-recovery'

function allowanceLabel(planId: BillingPlanId): string {
  if (planId === 'max') return 'Highest monthly allowance'
  if (planId === 'pro') return 'Pro monthly allowance'
  if (planId === 'starter') return 'Starter monthly allowance'
  return 'Free plan'
}

export function PlanChangeDialog({
  mode,
  billing,
  targetPlanId,
  billingInterval,
  billingService = serverBillingService,
  onClose,
}: {
  mode: 'upgrade' | 'downgrade'
  billing: AccountBillingRecord
  targetPlanId: BillingPlanId
  billingInterval: BillingInterval | null
  billingService?: BillingService
  onClose: () => void
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const scheduleMutation = useSchedulePlanChangeMutation(billing.accountId, billingService)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const current = billing.subscription
  const currentName = PLAN_CATALOG[current.planId].name
  const targetName = PLAN_CATALOG[targetPlanId].name
  const periodEnd = formatBillingDate(current.periodEnd)
  const isUpgrade = mode === 'upgrade'

  function handleUpgrade() {
    if (targetPlanId === 'free') return
    const target = targetPlanId
    try {
      const intent = createCheckoutIntent({
        billing,
        request: {
          accountId: billing.accountId,
          purpose: current.status === 'active' ? 'upgrade' : 'subscribe',
          targetPlanId: target,
          billingInterval,
          expectedSubscriptionRevision: current.revision,
          returnDestination: '/settings/billing',
        },
      })
      writeCheckoutIntent(intent)
      void navigate({ to: '/settings/billing/checkout' })
    } catch {
      setErrorMessage("Couldn't prepare checkout. No plan changes were applied.")
    }
  }

  async function handleDowngrade() {
    setErrorMessage(null)
    try {
      await scheduleMutation.mutateAsync({
        targetPlanId,
        expectedRevision: current.revision,
      })
      toast.add({
        title: 'Plan change scheduled',
        description: periodEnd
          ? `${currentName} remains active until ${periodEnd}.`
          : `${currentName} remains active until the next period.`,
        timeout: 5000,
      })
      onClose()
    } catch {
      setErrorMessage("Couldn't update subscription.")
    }
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !scheduleMutation.isPending) {
          onClose()
        }
      }}
      disablePointerDismissal={scheduleMutation.isPending}
    >
      <DialogContent
        showCloseButton={!scheduleMutation.isPending}
        className="!w-[420px] max-w-[calc(100vw-2rem)] !gap-3.5 p-[22px]"
      >
        <DialogHeader>
          <DialogTitle className="!text-[16px] !leading-[21px] !font-semibold">
            {isUpgrade ? 'Upgrade Confirmation' : 'Downgrade Confirmation'}
          </DialogTitle>
        </DialogHeader>

        <p className="text-[14px] font-medium text-accent-text">
          {currentName} → {targetName}
        </p>

        <Separator className="bg-border-subtle" />

        <dl className="flex flex-col gap-3 text-[13px] leading-[17px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-foreground-secondary">Monthly usage allowance</dt>
            <dd className="font-medium text-foreground">{allowanceLabel(targetPlanId)}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-foreground-secondary">Effective date</dt>
            <dd className="text-right font-medium text-foreground">
              {isUpgrade
                ? 'Immediately upon payment'
                : periodEnd
                  ? `${periodEnd} (next period)`
                  : 'Next subscription period'}
            </dd>
          </div>
          {isUpgrade ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-foreground-secondary">Amount due today</dt>
              <dd className="font-medium text-foreground">Calculated at checkout</dd>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-foreground-secondary">Project data</dt>
              <dd className="font-medium text-foreground">Existing projects preserved</dd>
            </div>
          )}
        </dl>

        {errorMessage ? (
          <BillingMutationError
            message={errorMessage}
            description="No plan changes were applied. Please try again."
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button
            variant="secondary"
            size="sm"
            className="!h-[35px]"
            disabled={scheduleMutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          {isUpgrade ? (
            <Button size="sm" className="!h-[33px] px-3.5" onClick={handleUpgrade}>
              Continue to checkout
            </Button>
          ) : (
            <Button
              size="sm"
              className="!h-[33px] px-3.5"
              disabled={scheduleMutation.isPending}
              onClick={() => {
                void handleDowngrade()
              }}
            >
              {scheduleMutation.isPending ? 'Confirming...' : 'Confirm downgrade'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
