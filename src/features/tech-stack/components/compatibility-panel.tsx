import { AlertTriangle, CheckCircle2, HelpCircle, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { CompatibilityResult } from '@/schemas/tech-stack'

export interface CompatibilityPanelProps {
  compatibility: CompatibilityResult
  /** Reference mode: keep the original panel but block the resolution workflow. */
  disabled?: boolean
  onReviewChoices: () => void
}

/**
 * Automatically evaluated stack compatibility status. Local rules are evaluated
 * on every selection change, so the panel never asks for a manual check.
 */
export function CompatibilityPanel({
  compatibility,
  disabled = false,
  onReviewChoices,
}: CompatibilityPanelProps) {
  if (compatibility.status === 'conflict') {
    const primaryIssue = compatibility.issues[0]
    return (
      <section
        role="alert"
        className={cn(
          'flex w-full flex-wrap items-center justify-between gap-3 rounded-[12px] border border-amber-500/50 bg-amber-500/10 px-4 py-3',
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-[13px] font-medium text-foreground">
              {primaryIssue?.title ?? 'Technology conflict'}
            </h2>
            <p className="text-[13px] text-foreground-secondary">
              {primaryIssue?.message ?? 'Resolve the conflicting selections before continuing.'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={disabled}
          onClick={onReviewChoices}
        >
          Review choices
        </Button>
      </section>
    )
  }

  if (compatibility.status === 'unverified') {
    const issue = compatibility.issues[0]
    return (
      <section
        aria-live="polite"
        className="flex w-full items-start gap-2.5 rounded-[12px] border border-border bg-surface px-4 py-3 dark:bg-[#1C1C1C]"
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

  const advisories = compatibility.issues.filter((issue) => issue.severity === 'context')
  if (advisories.length > 0) {
    return (
      <section
        aria-live="polite"
        className="flex w-full items-start gap-2.5 rounded-[12px] border border-border bg-surface px-4 py-3 dark:bg-[#1C1C1C]"
      >
        <Info className="mt-0.5 size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-[13px] font-medium text-foreground">
            No hard compatibility conflicts.
          </p>
          {advisories.map((advisory) => (
            <p key={advisory.id} className="text-[12px] text-foreground-secondary">
              {advisory.message}
            </p>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section
      aria-live="polite"
      className="flex w-full items-center gap-2.5 rounded-[12px] border border-border bg-surface px-4 py-2.5 dark:bg-[#1C1C1C]"
    >
      <CheckCircle2 className="size-4 shrink-0 text-accent" aria-hidden="true" />
      <p className="text-[13px] font-medium text-foreground">No known compatibility conflicts.</p>
    </section>
  )
}
