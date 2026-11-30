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
import { RadioGroup, RadioItem } from '@/components/ui/radio'
import {
  DEFAULT_EXTRA_USAGE_PACKAGE_ID,
  EXTRA_USAGE_PACKAGES,
  formatMoney,
  getExtraUsagePackage,
} from '@/features/billing/domain/billing-catalog'
import type { AccountBillingRecord } from '@/features/billing/domain/billing-schema'
import {
  createCheckoutIntent,
  writeCheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import { canUseExtraUsage } from '@/features/billing/domain/usage-policy'
import { cn } from '@/lib/cn'
import { BillingMutationError } from './billing-recovery'

export function ExtraUsageDialog({
  billing,
  onClose,
}: {
  billing: AccountBillingRecord
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState(DEFAULT_EXTRA_USAGE_PACKAGE_ID)
  const [errorVisible, setErrorVisible] = useState(false)
  const selectedPackage = getExtraUsagePackage(selectedId)
  const eligible = canUseExtraUsage(billing)

  function handleContinue() {
    if (!selectedPackage) {
      setErrorVisible(true)
      return
    }
    try {
      const intent = createCheckoutIntent({
        billing,
        request: {
          accountId: billing.accountId,
          purpose: 'extra-usage',
          packageId: selectedPackage.id,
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

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next) {
          onClose()
        }
      }}
    >
      <DialogContent className="!w-[440px] max-w-[calc(100vw-2rem)] !gap-3.5 p-5 md:p-6">
        <DialogHeader>
          <DialogTitle className="!text-[17px] !leading-[22px] !font-semibold">
            Add extra usage
          </DialogTitle>
        </DialogHeader>

        <DialogDescription>Get additional AI usage without changing your plan.</DialogDescription>

        <RadioGroup
          value={selectedId}
          onValueChange={(value) => {
            if (typeof value === 'string') {
              setSelectedId(value)
            }
          }}
          aria-label="Extra usage package"
          className="gap-2"
        >
          {EXTRA_USAGE_PACKAGES.map((extraPackage) => (
            <RadioItem
              key={extraPackage.id}
              value={extraPackage.id}
              className={cn(
                'w-full rounded-[8px] border border-border bg-surface p-3 transition-colors',
                selectedId === extraPackage.id && 'border-accent bg-accent/[0.06]',
              )}
              label={
                <span className="flex w-full items-center justify-between gap-3">
                  <span className="text-[13px] font-medium text-foreground">
                    {extraPackage.quantity} AI usage
                  </span>
                  <span className="text-[13px] text-foreground-secondary">
                    {formatMoney(extraPackage.price)}
                  </span>
                </span>
              }
              description="One-time"
            />
          ))}
        </RadioGroup>

        <div className="flex items-center justify-between gap-3 border-t border-border-subtle pt-3 text-[13px]">
          <span className="font-medium text-foreground">Total</span>
          <span className="font-semibold text-foreground">
            {selectedPackage ? formatMoney(selectedPackage.price) : '—'}
          </span>
        </div>
        <p className="text-[12px] leading-[18px] text-foreground-secondary">
          Monthly allowance is consumed first. Prototype demo pricing, not a finalized commercial
          offer.
        </p>

        {!eligible ? (
          <p role="alert" className="text-[12px] leading-[18px] text-danger-text">
            Extra usage is only available with an active Pro or Max subscription.
          </p>
        ) : null}

        {errorVisible ? (
          <BillingMutationError
            message="Couldn't prepare checkout."
            description="No extra usage was added. Please try again."
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="secondary" size="sm" className="!h-[35px]" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="!h-[33px] px-3.5"
            disabled={!eligible}
            onClick={handleContinue}
          >
            Continue to payment
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
