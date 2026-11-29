import { Link } from '@tanstack/react-router'
import { AlertCircle, Sparkles, WifiOff } from 'lucide-react'
import { Button, getButtonClassName } from '@/components/ui/button'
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

function AnalysisArtwork({ cancelling }: { cancelling: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="mx-auto flex w-full max-w-[340px] flex-col items-center gap-3 py-2 select-none"
    >
      <div className="flex items-center gap-3">
        <div className="rounded-[8px] border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground dark:bg-[#1C1C1C]">
          App idea
        </div>
        <span
          className={cn(
            'h-px w-6 bg-accent transition-opacity duration-300',
            !cancelling && 'motion-safe:animate-pulse',
          )}
        />
        <div
          className={cn(
            'rounded-[8px] border border-accent bg-accent-subtle px-3 py-1.5 text-[12px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]',
            !cancelling && 'motion-safe:animate-pulse',
          )}
        >
          Product context
        </div>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-foreground-secondary">
        <span className="rounded-[6px] border border-border bg-surface px-2.5 py-1 dark:bg-[#1C1C1C]">
          Users
        </span>
        <span className="rounded-[6px] border border-border bg-surface px-2.5 py-1 dark:bg-[#1C1C1C]">
          Core needs
        </span>
        <span className="rounded-[6px] border border-border bg-surface px-2.5 py-1 dark:bg-[#1C1C1C]">
          Constraints
        </span>
      </div>
    </div>
  )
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
      <section
        aria-live="polite"
        className={cn(
          'flex w-full max-w-[480px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center shadow-xs dark:bg-[#1C1C1C]',
          className,
        )}
      >
        <AnalysisArtwork cancelling={isCancelling} />

        <h1 className="mt-4 text-[20px] font-medium tracking-[-0.02em] text-foreground">
          {isCancelling ? 'Cancelling analysis...' : 'Analyzing your idea'}
        </h1>
        <p className="mt-1.5 text-[14px] text-foreground-secondary">
          {isCancelling ? 'Stopping generation...' : 'Preparing questions for your project.'}
        </p>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface-subtle px-3 py-1 text-[12px] text-foreground-secondary dark:bg-[#242424]">
          <span
            aria-hidden="true"
            className={cn(
              'size-1.5 rounded-full bg-accent',
              !isCancelling && 'motion-safe:animate-ping',
            )}
          />
          <span>
            {isCancelling ? 'Restoring your project description' : 'Identifying core requirements'}
          </span>
        </div>

        <div className="mt-6">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onCancel}
            disabled={isCancelling}
          >
            {isCancelling ? 'Cancelling...' : 'Cancel'}
          </Button>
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
          <Sparkles className="size-5" aria-hidden="true" />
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
          <Link to="/billing" className={getButtonClassName({ variant: 'primary' })}>
            View plans
          </Link>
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
