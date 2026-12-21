import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { AccountBillingRecord } from '@/features/billing/domain/billing-schema'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import { useCancelSubscriptionMutation } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { cn } from '@/lib/cn'
import { BillingMutationError } from './billing-recovery'

export function CancelSubscriptionDialog({
  billing,
  billingService = serverBillingService,
  onClose,
}: {
  billing: AccountBillingRecord
  billingService?: BillingService
  onClose: () => void
}) {
  const toast = useToast()
  const mutation = useCancelSubscriptionMutation(billing.accountId, billingService)
  const [errorVisible, setErrorVisible] = useState(false)
  const periodEnd = formatBillingDate(billing.subscription.periodEnd)

  async function handleCancel() {
    setErrorVisible(false)
    try {
      await mutation.mutateAsync(billing.subscription.revision)
      toast.add({
        title: 'Cancellation scheduled',
        description: periodEnd
          ? `Your plan remains active until ${periodEnd}.`
          : 'Your plan remains active until the current period ends.',
        timeout: 5000,
      })
      onClose()
    } catch {
      setErrorVisible(true)
    }
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !mutation.isPending) {
          onClose()
        }
      }}
      disablePointerDismissal={mutation.isPending}
    >
      <DialogContent
        showCloseButton={!mutation.isPending}
        className="!w-[440px] max-w-[calc(100vw-2rem)] !gap-3.5 p-5 md:p-6"
      >
        <DialogHeader>
          <DialogTitle className="!text-[17px] !leading-[22px] !font-semibold">
            Cancel your subscription?
          </DialogTitle>
        </DialogHeader>

        <DialogDescription>
          {periodEnd
            ? `Your plan will remain active until ${periodEnd}. Your subscription won't renew after that.`
            : "Your plan will remain active until the end of the current period. Your subscription won't renew after that."}
        </DialogDescription>

        {errorVisible ? <BillingMutationError /> : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button
            variant="secondary"
            size="sm"
            className="!h-[35px]"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Keep subscription
          </Button>
          <Button
            variant={errorVisible ? 'primary' : 'secondary'}
            size="sm"
            className={cn(
              '!h-[35px] px-3.5',
              !errorVisible && 'border-danger/25 bg-surface text-danger-text',
            )}
            disabled={mutation.isPending}
            onClick={() => {
              void handleCancel()
            }}
          >
            {mutation.isPending
              ? 'Cancelling...'
              : errorVisible
                ? 'Try again'
                : 'Cancel subscription'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
