import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import type { PaymentMethod } from '@/features/billing/domain/billing-schema'
import { useUpdatePaymentMethodMutation } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { PaymentMethodUpdateError } from './billing-recovery'

function methodLabel(method: PaymentMethod): string {
  const brand =
    method.brand === 'visa'
      ? 'Visa'
      : method.brand === 'mastercard'
        ? 'Mastercard'
        : method.brand === 'amex'
          ? 'American Express'
          : 'Card'
  return `${brand} ending in ${method.maskedDigits}`
}

export function PaymentMethodUpdateDialog({
  accountId,
  currentMethod,
  billingService = serverBillingService,
  onClose,
}: {
  accountId: string
  currentMethod: PaymentMethod
  billingService?: BillingService
  onClose: () => void
}) {
  const toast = useToast()
  const mutation = useUpdatePaymentMethodMutation(accountId, billingService)
  const [errorVisible, setErrorVisible] = useState(false)

  async function handleUpdate() {
    setErrorVisible(false)
    try {
      await mutation.mutateAsync()
      toast.add({ title: 'Payment method updated', timeout: 5000 })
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
        className="!w-[420px] max-w-[calc(100vw-2rem)] !gap-3.5 p-5 md:p-6"
      >
        <DialogHeader>
          <DialogTitle className="!text-[17px] !leading-[22px] !font-semibold">
            Update payment method
          </DialogTitle>
        </DialogHeader>
        <DialogDescription>
          Replace your saved demonstration card. No real card details are collected or sent to a
          payment provider.
        </DialogDescription>

        <div className="flex flex-col gap-2 rounded-[8px] border border-border bg-surface-subtle p-3.5 text-[13px]">
          <p className="text-foreground-secondary">
            Current:{' '}
            <span className="font-medium text-foreground">{methodLabel(currentMethod)}</span>
          </p>
          <p className="text-foreground-secondary">
            Replacement: <span className="font-medium text-foreground">Visa ending in 1881</span>
          </p>
          <p className="text-[12px] text-foreground-muted">Expires 09/2029</p>
        </div>

        {errorVisible ? <PaymentMethodUpdateError /> : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button
            variant="secondary"
            size="sm"
            className="!h-[35px]"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            className="!h-[33px] px-3.5"
            disabled={mutation.isPending}
            onClick={() => {
              void handleUpdate()
            }}
          >
            {mutation.isPending ? 'Updating...' : 'Update payment method'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
