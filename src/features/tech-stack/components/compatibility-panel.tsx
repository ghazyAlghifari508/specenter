import { AlertTriangle, CheckCircle2, HelpCircle, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { CompatibilityResult } from '@/schemas/tech-stack'

export interface CompatibilityPanelProps {
  compatibility: CompatibilityResult
  isStale: boolean
  isChecking: boolean
  onCheckCompatibility: () => void
  onReviewChoices: () => void
}

export function CompatibilityPanel({
  compatibility,
  isStale,
  isChecking,
  onCheckCompatibility,
  onReviewChoices,
}: CompatibilityPanelProps) {
  const effectiveStatus = isChecking ? 'checking' : isStale ? 'not-checked' : compatibility.status

  if (effectiveStatus === 'checking') {
    return (
      <section
        aria-live="polite"
        className="flex min-h-[68px] w-full items-center justify-between gap-4 rounded-[12px] border border-border bg-surface px-4.5 py-3.5 dark:bg-[#1C1C1C]"
      >
        <div className="flex items-start gap-3">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-accent" aria-hidden="true" />
          <div>
            <h2 className="text-[13px] font-medium text-foreground">Stack compatibility</h2>
            <p className="text-[13px] text-foreground-secondary">Checking technology choices...</p>
          </div>
        </div>
      </section>
    )
  }

  if (effectiveStatus === 'not-checked') {
    return (
      <section
        aria-live="polite"
        className="flex min-h-[68px] w-full flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-surface px-4.5 py-3.5 dark:bg-[#1C1C1C]"
      >
        <div className="flex items-start gap-3">
          <RefreshCw className="mt-0.5 size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
          <div>
            <h2 className="text-[13px] font-medium text-foreground">Stack compatibility</h2>
            <p className="text-[13px] text-foreground-secondary">
              Technology choices have changed.
            </p>
          </div>
        </div>

        <Button type="button" variant="secondary" size="sm" onClick={onCheckCompatibility}>
          Check compatibility
        </Button>
      </section>
    )
  }

  if (effectiveStatus === 'conflict') {
    const primaryIssue = compatibility.issues[0]
    return (
      <section
        role="alert"
        className={cn(
          'flex min-h-[68px] w-full flex-wrap items-center justify-between gap-3 rounded-[12px] border border-amber-500/50 bg-amber-500/10 px-4.5 py-3.5',
        )}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-[13px] font-medium text-foreground">
              {primaryIssue?.title ?? 'Compatibility issue'}
            </h2>
            <p className="text-[13px] text-foreground-secondary">
              {primaryIssue?.message ?? 'Resolve the conflicting selections before continuing.'}
            </p>
          </div>
        </div>

        <Button type="button" variant="primary" size="sm" onClick={onReviewChoices}>
          Review choices
        </Button>
      </section>
    )
  }

  if (effectiveStatus === 'unverified') {
    const issue = compatibility.issues[0]
    return (
      <section
        aria-live="polite"
        className="flex min-h-[68px] w-full items-start gap-3 rounded-[12px] border border-border bg-surface px-4.5 py-3.5 dark:bg-[#1C1C1C]"
      >
        <HelpCircle className="mt-0.5 size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
        <div>
          <h2 className="text-[13px] font-medium text-foreground">
            {issue?.title ?? 'Compatibility not verified'}
          </h2>
          <p className="text-[13px] text-foreground-secondary">
            {issue?.message ??
              'Compatibility information is unavailable for the custom technology you added.'}
          </p>
        </div>
      </section>
    )
  }

  return (
    <section
      aria-live="polite"
      className="flex min-h-[68px] w-full items-start gap-3 rounded-[12px] border border-border bg-surface px-4.5 py-3.5 dark:bg-[#1C1C1C]"
    >
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
      <div>
        <h2 className="text-[13px] font-medium text-foreground">Stack compatibility</h2>
        <p className="text-[13px] text-foreground-secondary">No known compatibility conflicts.</p>
      </div>
    </section>
  )
}
