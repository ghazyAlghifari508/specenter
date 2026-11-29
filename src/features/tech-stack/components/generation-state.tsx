import { Link } from '@tanstack/react-router'
import { AlertCircle, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { Button, getButtonClassName } from '@/components/ui/button'
import type { PlanId } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

function ArchitectureIllustration() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto flex h-[156px] w-full max-w-[300px] flex-col items-center justify-between py-2 select-none"
    >
      <div className="rounded-[8px] border border-border bg-surface px-3.5 py-1.5 text-[12px] font-medium text-foreground dark:bg-[#1C1C1C]">
        Project brief
      </div>

      <span className="h-3.5 w-px bg-border motion-safe:animate-pulse" />

      <div className="rounded-[8px] border border-accent bg-accent-subtle px-4 py-1.5 text-[12px] font-medium text-accent-foreground motion-safe:animate-pulse dark:bg-[#0D2C36] dark:text-[#67D8F7]">
        Application layer
      </div>

      <div className="relative flex w-full items-start justify-center pt-3">
        <span className="absolute top-0 left-1/2 h-3 w-px -translate-x-1/2 bg-border" />
        <span className="absolute top-3 right-11 left-11 h-px bg-border" />
        <div className="grid w-full grid-cols-3 gap-2">
          {['Interface', 'Services', 'Data'].map((layer) => (
            <div
              key={layer}
              className="rounded-[6px] border border-border bg-surface px-2 py-1.5 text-center text-[12px] font-medium text-foreground-secondary dark:bg-[#1C1C1C]"
            >
              {layer}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function FeatureGenerationIllustration() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto flex w-full max-w-[320px] items-center justify-between gap-4 py-2 select-none"
    >
      <div className="shrink-0 rounded-[8px] border border-accent bg-accent-subtle px-3 py-1.5 text-[12px] font-medium text-accent-foreground motion-safe:animate-pulse dark:bg-[#0D2C36] dark:text-[#67D8F7]">
        Project context
      </div>

      <div className="relative flex flex-1 flex-col gap-2 border-l border-border pl-4">
        {[
          { title: 'Accounts', sub: 'Sign in · Profile' },
          { title: 'Expenses', sub: 'Add · History' },
          { title: 'Budgets', sub: 'Monthly · Summary' },
        ].map((node) => (
          <div
            key={node.title}
            className="rounded-[8px] border border-border bg-surface px-3 py-1.5 text-left dark:bg-[#1C1C1C]"
          >
            <p className="text-[12px] font-medium leading-[15px] text-foreground">{node.title}</p>
            <p className="text-[10px] leading-[13px] text-foreground-muted">{node.sub}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

export function PreparingTechStackCard({ onCancel }: { onCancel: () => void }) {
  return (
    <section
      aria-live="polite"
      className="flex w-full max-w-[500px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center shadow-xs dark:bg-[#1C1C1C]"
    >
      <ArchitectureIllustration />

      <h1 className="mt-4 text-[22px] font-medium tracking-[-0.02em] text-foreground">
        Preparing your tech stack
      </h1>
      <p className="mt-1.5 text-[14px] text-foreground-secondary">
        Reviewing your project requirements.
      </p>

      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface-subtle px-3 py-1 text-[12px] text-foreground-secondary dark:bg-[#242424]">
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-accent motion-safe:animate-ping"
        />
        <span>Evaluating technology choices</span>
      </div>

      <div className="mt-6">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </section>
  )
}

export function GeneratingFeaturesCard({ onCancel }: { onCancel: () => void }) {
  return (
    <section
      aria-live="polite"
      className="flex w-full max-w-[500px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center shadow-xs dark:bg-[#1C1C1C]"
    >
      <FeatureGenerationIllustration />

      <h1 className="mt-4 text-[22px] font-medium tracking-[-0.02em] text-foreground">
        Generating your features
      </h1>
      <p className="mt-1.5 text-[14px] text-foreground-secondary">
        Organizing your project into features and modules.
      </p>

      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface-subtle px-3 py-1 text-[12px] text-foreground-secondary dark:bg-[#242424]">
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-accent motion-safe:animate-ping"
        />
        <span>Structuring feature hierarchy</span>
      </div>

      <div className="mt-6">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </section>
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
        <Link to="/billing" className={getButtonClassName({ variant: 'primary', size: 'sm' })}>
          View plans
        </Link>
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
