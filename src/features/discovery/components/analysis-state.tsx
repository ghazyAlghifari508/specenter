import { AlertCircle } from 'lucide-react'
import { GenerationErrorView, GenerationState } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import type { PlanId } from '@/features/pricing/pricing-content'
import { PROJECT_LIMIT_FAILURE_MESSAGE } from '@/schemas/billing'
import { cn } from '@/lib/cn'

export type AnalysisViewState =
  | 'loading'
  | 'failed'
  | 'network-interrupted'
  | 'insufficient-usage'
  | 'project-limit'

export interface AnalysisStateProps {
  status: AnalysisViewState
  planTier?: PlanId
  onRetry?: () => void
  onEditIdea?: () => void
  onBackToProject?: () => void
  onBackToLibrary?: () => void
  className?: string
}

export function AnalysisState({
  status,
  planTier = 'free',
  onRetry,
  onEditIdea,
  onBackToProject,
  onBackToLibrary,
  className,
}: AnalysisStateProps) {
  if (status === 'loading') {
    return <GenerationState operation="project-analysis" className={className} />
  }

  if (status === 'project-limit') {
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
          Project limit reached
        </h1>
        <p className="mt-2 text-[14px] leading-[1.55] text-foreground-secondary">
          {PROJECT_LIMIT_FAILURE_MESSAGE}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            onClick={onBackToLibrary ?? onBackToProject ?? onEditIdea}
          >
            Back to projects
          </Button>
          <UsageLimitAction label="View plans" />
        </div>
      </section>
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
    <GenerationErrorView
      className={className}
      title={isNetwork ? 'Connection interrupted' : "Couldn't generate discovery questions"}
      description={
        isNetwork
          ? 'Check your connection and try again.'
          : 'Try again or return to your project idea.'
      }
      backLabel="Back"
      onBack={onEditIdea}
      onRetry={onRetry}
    />
  )
}
