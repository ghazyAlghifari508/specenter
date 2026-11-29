import { useEffect, useRef, useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { BrandMark } from '@/components/shared/brand-mark'
import { Button } from '@/components/ui/button'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

type RevisionStatus = 'review' | 'applied' | 'discarded' | 'replaying'

const REVISION_BULLETS = [
  'Diff preview before anything is saved',
  'Manual editing for any field or document',
  'Version history with restore',
] as const

/**
 * Interactive AI Revision & Diff demonstration (`#ai-editing`).
 * Deterministic client-side state transitions with localized diff highlighting only.
 */
export function RevisionSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [status, setStatus] = useState<RevisionStatus>('review')
  const replayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (replayTimerRef.current !== null) {
        clearTimeout(replayTimerRef.current)
      }
    }
  }, [])

  const clearReplayTimer = () => {
    if (replayTimerRef.current !== null) {
      clearTimeout(replayTimerRef.current)
      replayTimerRef.current = null
    }
  }

  const handleApply = () => {
    clearReplayTimer()
    setStatus('applied')
  }

  const handleDiscard = () => {
    clearReplayTimer()
    setStatus('discarded')
  }

  const handleReplay = () => {
    clearReplayTimer()
    if (prefersReducedMotion) {
      setStatus('review')
      return
    }
    setStatus('replaying')
    replayTimerRef.current = setTimeout(() => {
      setStatus('review')
      replayTimerRef.current = null
    }, 360)
  }

  const diffCounts =
    status === 'review'
      ? { add: '+4', remove: '−1' }
      : status === 'applied'
        ? { add: 'v4 saved', remove: null }
        : status === 'discarded'
          ? { add: 'Unchanged', remove: null }
          : { add: 'Streaming…', remove: null }

  return (
    <section
      id={LANDING_ANCHOR_IDS.aiEditing}
      aria-labelledby="revision-section-heading"
      className="scroll-mt-20 bg-background py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          {/* Interactive prompt & diff demo */}
          <div className="rounded-[16px] border border-border bg-surface p-5 sm:p-6">
            {/* Prompt message */}
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface-subtle text-[12px] font-medium text-foreground"
              >
                Y
              </span>
              <div className="min-w-0 flex-1 rounded-[10px] border border-border-subtle bg-surface-subtle px-3.5 py-2.5">
                <p className="text-[12px] font-medium text-foreground-secondary">You</p>
                <p className="mt-0.5 text-[14px] text-foreground">
                  Add recurring expenses to the product scope.
                </p>
              </div>
            </div>

            {/* Specenter response */}
            <div className="mt-4 flex items-start gap-3">
              <BrandMark size={26} />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium text-foreground">Specenter</p>
                <p className="mt-1 text-[13px] leading-[1.55] text-foreground-secondary">
                  Added a Recurring expenses subsection under Product scope and linked it to the
                  Expense module.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-[6px] border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
                    2.1 Recurring expenses
                  </span>
                  <span className="rounded-[6px] border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
                    Expense module
                  </span>
                </div>
              </div>
            </div>

            {/* Diff card */}
            <div
              data-testid="revision-diff-card"
              className="mt-5 rounded-[12px] border border-border bg-background p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <span className="font-mono text-[12px] font-medium text-foreground">prd.md</span>
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span className="rounded bg-[var(--diff-add-bg)] px-1.5 py-0.5 font-medium text-[var(--diff-add-text)]">
                    {diffCounts.add}
                  </span>
                  {diffCounts.remove ? (
                    <span className="rounded bg-[var(--diff-remove-bg)] px-1.5 py-0.5 font-medium text-[var(--diff-remove-text)]">
                      {diffCounts.remove}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 space-y-2 text-[13px] leading-[1.55]">
                <p className="font-medium text-foreground">2. Product scope</p>
                <p className="text-foreground-secondary">
                  Habit creation, check-in, and streak tracking for a single user.
                </p>

                {status === 'review' || status === 'discarded' ? (
                  <p
                    className={cn(
                      'rounded-[6px] px-2.5 py-1.5 transition-colors duration-150',
                      status === 'review'
                        ? 'bg-[var(--diff-remove-bg)] text-[var(--diff-remove-text)] line-through'
                        : 'bg-surface text-foreground-secondary',
                    )}
                  >
                    Expense tracking is out of scope for the first release.
                  </p>
                ) : null}

                {status === 'review' || status === 'applied' || status === 'replaying' ? (
                  <div
                    className={cn(
                      'rounded-[6px] px-2.5 py-2 transition-opacity duration-150',
                      status === 'review'
                        ? 'bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]'
                        : status === 'applied'
                          ? 'border border-border-subtle bg-surface text-foreground'
                          : 'bg-[var(--diff-add-bg)]/60 text-[var(--diff-add-text)] opacity-75',
                    )}
                  >
                    <p className="font-medium">2.1 Recurring expenses</p>
                    <p className="mt-0.5 text-[12px] leading-[1.5]">
                      Users can mark an expense as recurring with a weekly, monthly, or yearly
                      cadence. Each occurrence is recorded automatically at the start of its period.
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={handleApply}
                    disabled={status === 'applied' || status === 'replaying'}
                  >
                    {status === 'applied' ? 'Applied' : 'Apply changes'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleDiscard}
                    disabled={status === 'discarded' || status === 'replaying'}
                  >
                    {status === 'discarded' ? 'Discarded' : 'Discard'}
                  </Button>
                </div>

                <Button size="sm" variant="ghost" onClick={handleReplay}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Replay
                </Button>
              </div>
            </div>
          </div>

          {/* Right narrative copy */}
          <div>
            <p className="text-[13px] font-medium text-accent-text">Revision</p>
            <h2
              id="revision-section-heading"
              className="mt-2.5 text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
            >
              Edit the plan, not just the prompt
            </h2>
            <p className="mt-4 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Ask for a change in plain language and review it as a diff before it lands. Every
              accepted revision is versioned, so you can compare or roll back.
            </p>

            <ul className="mt-6 space-y-3">
              {REVISION_BULLETS.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2.5 text-[15px] leading-[1.5] text-foreground"
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-accent-text"
                  >
                    <Check className="size-3 stroke-[2.25]" />
                  </span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
