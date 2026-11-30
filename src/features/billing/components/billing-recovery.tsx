import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'

export function BillingLoadingSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-[22px]">
      <p className="sr-only" role="status">
        Loading billing details.
      </p>
      <Skeleton className="h-[180px] w-full rounded-[12px]" />
      <Skeleton className="h-[64px] w-full rounded-[10px]" />
      <Skeleton className="h-[160px] w-full rounded-[10px]" />
    </div>
  )
}

export function BillingLoadError({
  onRetry,
  isRetrying,
}: {
  onRetry: () => void
  isRetrying: boolean
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[10px] border border-border bg-surface p-5 md:flex-row md:items-center md:justify-between"
    >
      <div className="flex flex-col gap-1">
        <p className="text-[14px] font-semibold text-foreground">
          Couldn&apos;t load billing details.
        </p>
        <p className="text-[13px] leading-[18px] text-foreground-secondary">
          Check your connection and try loading your subscription again.
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="!h-[35px] shrink-0"
        loading={isRetrying}
        onClick={onRetry}
      >
        Try again
      </Button>
    </div>
  )
}

export function BillingHistoryError({
  subscriptionActive,
  onRetry,
  isRetrying,
}: {
  subscriptionActive: boolean
  onRetry: () => void
  isRetrying: boolean
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[10px] border border-border bg-surface p-5 md:flex-row md:items-center md:justify-between"
    >
      <div className="flex flex-col gap-1">
        <p className="text-[14px] font-semibold text-foreground">
          Couldn&apos;t load billing history.
        </p>
        <p className="text-[13px] leading-[18px] text-foreground-secondary">
          {subscriptionActive
            ? 'Your current subscription remains active. Try loading transactions again.'
            : 'Try loading transactions again.'}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="!h-[35px] shrink-0"
        loading={isRetrying}
        onClick={onRetry}
      >
        Try again
      </Button>
    </div>
  )
}

export function BillingMutationError({
  message = "Couldn't update subscription.",
  description = 'No plan changes were applied. Please try again.',
}: {
  message?: string
  description?: string
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-[10px] border border-danger/25 bg-danger/[0.06] px-4 py-3 text-danger-text"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>
        <p className="text-[13px] font-medium">{message}</p>
        <p className="text-[12px] leading-[18px]">{description}</p>
      </div>
    </div>
  )
}

/** Prepared F20 feedback contract; F19 does not own the update operation. */
export function PaymentMethodUpdateError() {
  return (
    <BillingMutationError
      message="Couldn't update payment method."
      description="Your existing payment method was kept."
    />
  )
}
