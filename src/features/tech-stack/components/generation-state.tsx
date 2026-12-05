import { AlertCircle, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { GenerationState } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import type { PlanId } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

export function PreparingTechStackCard({ onCancel }: { onCancel: () => void }) {
  return (
    <GenerationState
      heading="Preparing your tech stack"
      description="Reviewing your project requirements."
      progressLabel="Evaluating technology choices"
      onCancel={onCancel}
    />
  )
}

export function GeneratingFeaturesCard({ onCancel }: { onCancel: () => void }) {
  return (
    <GenerationState
      heading="Generating your features"
      description="Organizing your project into features and modules."
      progressLabel="Structuring feature hierarchy"
      onCancel={onCancel}
    />
  )
}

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
    <section
      role="alert"
      className="flex w-full max-w-[500px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]"
    >
      <span className="flex size-10 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>

      <h1 className="mt-4 text-[20px] font-medium tracking-[-0.02em] text-foreground">
        Couldn&apos;t recommend a tech stack
      </h1>
      <p className="mt-1.5 text-[14px] text-foreground-secondary">
        Try again or choose your technologies manually.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Button type="button" variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button type="button" variant="secondary" onClick={onChooseManually}>
          Choose manually
        </Button>
        <Button type="button" variant="primary" onClick={onTryAgain}>
          Try again
        </Button>
      </div>
    </section>
  )
}

export function FeatureGenerationFailureCard({
  onBackToTechStack,
  onTryAgain,
}: {
  onBackToTechStack: () => void
  onTryAgain: () => void
}) {
  return (
    <section
      role="alert"
      className="flex w-full max-w-[500px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]"
    >
      <span className="flex size-10 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>

      <h1 className="mt-4 text-[20px] font-medium tracking-[-0.02em] text-foreground">
        Couldn&apos;t generate your features
      </h1>
      <p className="mt-1.5 text-[14px] text-foreground-secondary">
        Your selected technologies and discovery answers are preserved.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Button type="button" variant="secondary" onClick={onBackToTechStack}>
          Back to tech stack
        </Button>
        <Button type="button" variant="primary" onClick={onTryAgain}>
          Try again
        </Button>
      </div>
    </section>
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
          <Sparkles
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
