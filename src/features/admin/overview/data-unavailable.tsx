import { Button } from '@/components/ui/button'

/**
 * Data Unavailable (admin:47734). Distinguishes retrieval failure from genuine
 * zero counts and retries the actual administrative mock read.
 */
export function DataUnavailable({
  onRetry,
  isRetrying = false,
}: {
  onRetry: () => void
  isRetrying?: boolean
}) {
  return (
    <div
      role="alert"
      className="rounded-[12px] border border-border bg-surface px-5 py-6 text-left"
    >
      <h2 className="text-[14px] leading-[21px] font-medium text-foreground">
        Couldn&apos;t load overview metrics.
      </h2>
      <p className="mt-1 text-[13px] leading-[19px] text-foreground-secondary">
        Check your connection and retry loading platform metrics.
      </p>
      <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry} loading={isRetrying}>
        Try again
      </Button>
    </div>
  )
}
