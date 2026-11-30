import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'

/**
 * Loading treatment preserves the Settings heading and the expected profile /
 * provider geometry. It is only rendered while account data is genuinely being
 * retrieved, never during ordinary background revalidation.
 */
export function AccountLoadingState() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <p className="sr-only" role="status">
        Loading account information.
      </p>

      <div className="flex items-center gap-4">
        <Skeleton className="size-[72px] rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-[140px]" />
          <Skeleton className="h-3.5 w-[100px]" />
        </div>
      </div>

      <div className="flex flex-col gap-[18px]">
        <Skeleton className="h-[63px] w-full max-w-[460px]" />
        <Skeleton className="h-[85px] w-full max-w-[460px]" />
        <Skeleton className="h-[33px] w-[113px]" />
      </div>

      <Skeleton className="h-[64px] w-full max-w-[520px]" />
    </div>
  )
}

export function AccountUnavailableState({
  onRetry,
  isRetrying,
}: {
  onRetry: () => void
  isRetrying: boolean
}) {
  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-border bg-surface p-6">
      <h2 className="text-[17px] font-semibold leading-[22px] text-foreground">
        Couldn&apos;t load your account.
      </h2>
      <p className="max-w-[420px] text-[13px] leading-[19px] text-foreground-secondary">
        Check your connection and try loading your account information again.
      </p>
      <div>
        <Button loading={isRetrying} onClick={onRetry} className="!h-[33px] px-3.5 text-[13px]">
          Try again
        </Button>
      </div>
    </div>
  )
}
