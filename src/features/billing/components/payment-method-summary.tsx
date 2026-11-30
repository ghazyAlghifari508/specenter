import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { PaymentMethod } from '@/features/billing/domain/billing-schema'
import type { BillingService } from '@/services/billing'
import { mockBillingService } from '@/services/mock/billing'
import { useMockSessionStore } from '@/stores/mock-session'
import { PaymentMethodUpdateDialog } from './payment-method-update-dialog'

const BRAND_LABEL: Record<PaymentMethod['brand'], string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  other: 'Card',
}

export function PaymentMethodSummary({
  method,
  billingService = mockBillingService,
}: {
  method: PaymentMethod
  billingService?: BillingService
}) {
  const user = useMockSessionStore((state) => state.user)
  const [dialogOpen, setDialogOpen] = useState(false)
  const badge = method.brand === 'mastercard' ? 'MC' : method.brand.toUpperCase()

  return (
    <section aria-labelledby="payment-method-heading" className="flex flex-col gap-2.5">
      <h2
        id="payment-method-heading"
        className="text-[15px] font-semibold leading-5 text-foreground md:text-[16px] md:leading-[21px] lg:text-[17px] lg:leading-[22px]"
      >
        Payment method
      </h2>

      <div className="flex items-center justify-between gap-4 rounded-[10px] border border-border bg-surface px-[18px] py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-7 shrink-0 items-center justify-center rounded-[5px] border border-border bg-surface-subtle px-2 text-[11px] font-semibold text-foreground">
            {badge}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-medium leading-[18px] text-foreground">
              {BRAND_LABEL[method.brand]} ending in {method.maskedDigits}
            </p>
            <p className="text-[12px] leading-4 text-foreground-muted">
              Expires {String(method.expiryMonth).padStart(2, '0')}/{method.expiryYear}
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          className="!h-[35px] shrink-0 px-3.5"
          onClick={() => setDialogOpen(true)}
        >
          Update
        </Button>
      </div>

      {dialogOpen && user ? (
        <PaymentMethodUpdateDialog
          accountId={user.id}
          currentMethod={method}
          billingService={billingService}
          onClose={() => setDialogOpen(false)}
        />
      ) : null}
    </section>
  )
}
