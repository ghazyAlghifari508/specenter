import { AlertCircle, WifiOff } from 'lucide-react'
import { GenerationState } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import type { PlanId } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

export type AnalysisViewState =
  | 'loading'
  | 'cancelling'
  | 'failed'
  | 'network-interrupted'
  | 'insufficient-usage'

export interface AnalysisStateProps {
  status: AnalysisViewState
  planTier?: PlanId
  onCancel?: () => void
  onRetry?: () => void
  onEditIdea?: () => void
  onBackToProject?: () => void
  className?: string
}

export function AnalysisState({
  status,
  planTier = 'free',
  onCancel,
  onRetry,
  onEditIdea,
  onBackToProject,
  className,
}: AnalysisStateProps) {
  if (status === 'loading' || status === 'cancelling') {
    const isCancelling = status === 'cancelling'

    return (
      <GenerationState
        heading="Understanding your project"
        description={
          isCancelling
            ? 'Stopping analysis and restoring your project description.'
            : 'Reviewing your idea to prepare the planning process.'
        }
        progressLabel={isCancelling ? 'Cancelling analysis' : 'Identifying core requirements'}
        onCancel={isCancelling ? undefined : onCancel}
        cancelLabel="Cancel"
        className={className}
      />
    )
  }

  if (status === 'insufficient-usage') {
    const extraUsageCopy =
      planTier === 'free'
        ? 'Upgrade your plan to continue with AI. Manual editing remains available.'
        : 'Add extra usage or upgrade your plan to continue with AI. Manual editing remains available.'

    return (
      <section
        role="alert"
        className={cn(
          'flex w-full max-w-[480px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]',
          className,
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <AlertCircle className="size-5" aria-hidden="true" />
        </span>

        <h1 className="mt-4 text-[20px] font-medium tracking-[-0.02em] text-foreground">
          Not enough AI usage
        </h1>
        <p className="mt-2 text-[14px] leading-[1.55] text-foreground-secondary">
          {extraUsageCopy}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button type="button" variant="secondary" onClick={onBackToProject ?? onEditIdea}>
            Back to project
          </Button>
          <UsageLimitAction label="View usage options" />
        </div>
      </section>
    )
  }

  const isNetwork = status === 'network-interrupted'

  return (
    <section
      role="alert"
      className={cn(
        'flex w-full max-w-[480px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]',
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
        {isNetwork ? (
          <WifiOff className="size-5" aria-hidden="true" />
        ) : (
          <AlertCircle className="size-5" aria-hidden="true" />
        )}
      </span>

      <h1 className="mt-4 text-[20px] font-medium tracking-[-0.02em] text-foreground">
        {isNetwork ? 'Connection interrupted' : "Couldn't analyze your idea"}
      </h1>
      <p className="mt-2 text-[14px] leading-[1.55] text-foreground-secondary">
        {isNetwork
          ? 'Connection lost. Your unsaved changes are still here.'
          : 'Please try again or edit your description.'}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Button type="button" variant="secondary" onClick={onEditIdea}>
          Edit idea
        </Button>
        <Button type="button" variant="primary" onClick={onRetry}>
          {isNetwork ? 'Retry' : 'Try again'}
        </Button>
      </div>
    </section>
  )
}
