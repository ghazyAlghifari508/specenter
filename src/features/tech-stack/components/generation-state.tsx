import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react'
import { GenerationErrorView } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import type { PlanId } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

export function RecommendationFailureCard({
  onBack,
  onChooseManually,
  onTryAgain,
}: {
  onBack: () => void
  onChooseManually: () => void
  onTryAgain: () => void
}) {
  return (
    <GenerationErrorView
      title="Couldn't generate a tech stack"
      description="You can return to Discovery or try again."
      backLabel="Back to Discovery"
      onBack={onBack}
      onRetry={onTryAgain}
      secondaryAction={
        <Button type="button" variant="ghost" onClick={onChooseManually}>
          Choose manually
        </Button>
      }
    />
  )
}

export function FeatureGenerationFailureCard({
  message,
  onBackToTechStack,
  onTryAgain,
}: {
  message?: string
  onBackToTechStack: () => void
  onTryAgain: () => void
}) {
  return (
    <GenerationErrorView
      title="Couldn't generate scope"
      description={message ?? 'You can return to your tech stack or try again.'}
      backLabel="Back to tech stack"
      onBack={onBackToTechStack}
      onRetry={onTryAgain}
    />
  )
}

export function TechStackRecoveryBanner({
  kind,
  planTier = 'free',
  isActionPending = false,
  onAction,
  className,
}: {
  kind: 'save-failed' | 'network-interrupted' | 'requirements-changed' | 'insufficient-usage'
  planTier?: PlanId
  isActionPending?: boolean
  onAction?: () => void
  className?: string
}) {
  if (kind === 'save-failed') {
    return (
      <div
        role="alert"
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-red-500/35 bg-red-500/10 px-4 py-3',
          className,
        )}
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle
            className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-[13px] font-medium text-foreground">Save failed</p>
            <p className="text-[12px] text-foreground-secondary">
              Couldn&apos;t save your tech stack. Please try again.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAction}
          disabled={isActionPending}
        >
          Retry
        </Button>
      </div>
    )
  }

  if (kind === 'network-interrupted') {
    return (
      <div
        role="alert"
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-amber-500/35 bg-amber-500/10 px-4 py-3',
          className,
        )}
      >
        <div className="flex items-start gap-2.5">
          <WifiOff
            className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />
          <div>
            <p className="text-[13px] font-medium text-foreground">Network interruption</p>
            <p className="text-[12px] text-foreground-secondary">
              Connection lost. Try again when you&apos;re back online.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAction}
          disabled={isActionPending}
        >
          Retry
        </Button>
      </div>
    )
  }

  if (kind === 'insufficient-usage') {
    const bodyText =
      planTier === 'free'
        ? 'Upgrade your plan to continue with AI. Manual editing remains available.'
        : 'Add extra usage or upgrade your plan to continue with AI. Manual editing remains available.'

    return (
      <div
        role="alert"
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-amber-500/35 bg-amber-500/10 px-4 py-3',
          className,
        )}
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle
            className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />
          <div>
            <p className="text-[13px] font-medium text-foreground">Not enough AI usage</p>
            <p className="text-[12px] text-foreground-secondary">{bodyText}</p>
          </div>
        </div>
        <UsageLimitAction label="View usage options" />
      </div>
    )
  }

  return (
    <div
      role="status"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-accent/45 bg-accent-subtle/40 px-4 py-3 dark:bg-[#0D2C36]/40',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <RefreshCw className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
        <div>
          <p className="text-[13px] font-medium text-foreground">Requirements changed</p>
          <p className="text-[12px] text-foreground-secondary">
            Your project requirements have changed. Review your tech stack before continuing.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={onAction}
        disabled={isActionPending}
      >
        Refresh recommendations
      </Button>
    </div>
  )
}
