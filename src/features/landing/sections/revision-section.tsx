import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { BrandMark } from '@/components/shared/brand-mark'
import { Button } from '@/components/ui/button'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

const USER_REQUEST = 'Add recurring expenses to the product scope.'
const TYPE_INTERVAL_MS = 34
const SEND_DELAY_MS = 420
const PROCESSING_MS = 1150
const RESPONSE_DELAY_MS = 460

type Phase =
  | 'typing'
  | 'sending'
  | 'processing'
  | 'responded'
  | 'proposal'
  | 'applied'
  | 'discarded'

const REVISION_BULLETS = [
  'The assistant proposes a diff before anything is saved',
  'Manual editing for any field or document',
  'Accepted revisions become part of version history',
] as const

/**
 * AI revision demonstration.
 *
 * Deterministic client-side sequence: the user request types itself, the
 * assistant states it prepared a proposal, and the diff only becomes applicable
 * after review. No AI provider is called and no artifact is touched.
 */
export function RevisionSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: sectionRef, inView } = useInView<HTMLElement>({
    threshold: 0.3,
    triggerOnce: false,
    fallbackInView: true,
  })

  const [phase, setPhase] = useState<Phase>('typing')
  const [typedCharacters, setTypedCharacters] = useState(0)
  const [hasInteracted, setHasInteracted] = useState(false)
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([])

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) {
      clearTimeout(timer)
    }
    timersRef.current = []
  }, [])

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = setTimeout(callback, delay)
    timersRef.current.push(timer)
  }, [])

  const restartSequence = useCallback(() => {
    clearTimers()
    setTypedCharacters(0)
    setPhase('typing')

    let elapsed = 0
    for (let index = 1; index <= USER_REQUEST.length; index += 1) {
      elapsed += TYPE_INTERVAL_MS
      schedule(() => setTypedCharacters(index), elapsed)
    }

    elapsed += SEND_DELAY_MS
    schedule(() => setPhase('sending'), elapsed)
    elapsed += 320
    schedule(() => setPhase('processing'), elapsed)
    elapsed += PROCESSING_MS
    schedule(() => setPhase('responded'), elapsed)
    elapsed += RESPONSE_DELAY_MS
    schedule(() => setPhase('proposal'), elapsed)
  }, [clearTimers, schedule])

  useEffect(() => {
    if (prefersReducedMotion || !inView || hasInteracted) {
      return
    }

    // Deferred so the effect never sets state during the same commit.
    const startTimer = setTimeout(restartSequence, 0)
    return () => {
      clearTimeout(startTimer)
      clearTimers()
    }
  }, [clearTimers, hasInteracted, inView, prefersReducedMotion, restartSequence])

  useEffect(() => clearTimers, [clearTimers])

  // Reduced motion lands on the completed proposal without running the sequence.
  const resolvedPhase: Phase = prefersReducedMotion ? 'proposal' : phase
  const resolvedCharacters = prefersReducedMotion ? USER_REQUEST.length : typedCharacters

  const showUserMessage = resolvedCharacters > 0
  const showAssistant = resolvedPhase === 'responded' || resolvedPhase === 'proposal'
  const isReviewing = resolvedPhase === 'proposal'

  const diffCounts =
    resolvedPhase === 'proposal'
      ? { add: '+4', remove: '−1' }
      : resolvedPhase === 'applied'
        ? { add: 'v4 saved', remove: null }
        : { add: 'Unchanged', remove: null }

  return (
    <section
      ref={sectionRef}
      id={LANDING_ANCHOR_IDS.aiEditing}
      aria-labelledby="revision-section-heading"
      className="scroll-mt-20 bg-background py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
          <div className="rounded-[14px] border border-border bg-surface p-4 sm:p-5">
            <div className="min-h-[252px]">
              {/* User message — right aligned */}
              <div className="flex justify-end">
                <div
                  className={cn(
                    'max-w-[88%] rounded-[12px] rounded-br-[4px] bg-surface-secondary px-3.5 py-2.5 text-[14px] leading-[1.5] text-foreground transition-opacity duration-300 motion-reduce:transition-none',
                    showUserMessage ? 'opacity-100' : 'opacity-0',
                  )}
                >
                  {USER_REQUEST.slice(0, resolvedCharacters)}
                  {resolvedPhase === 'typing' ? (
                    <span
                      aria-hidden="true"
                      className="ml-0.5 inline-block h-[1.05em] w-px translate-y-[0.16em] bg-foreground-muted"
                    />
                  ) : null}
                </div>
              </div>

              {/* Processing state — text only, no animated dots */}
              <div
                aria-live="polite"
                className={cn(
                  'mt-3 flex items-center gap-2 text-[12px] text-foreground-muted transition-opacity duration-200 motion-reduce:transition-none',
                  resolvedPhase === 'sending' || resolvedPhase === 'processing'
                    ? 'opacity-100'
                    : 'opacity-0',
                )}
              >
                <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                {resolvedPhase === 'sending' ? 'Sending request' : 'Preparing a revision to prd.md'}
              </div>

              {/* Assistant — left aligned */}
              <div
                className={cn(
                  'mt-4 flex items-start gap-2.5 transition-[opacity,transform] duration-400 ease-out motion-reduce:transition-none',
                  showAssistant ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
                )}
              >
                <BrandMark size={24} />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium text-foreground">Specenter</p>
                  <p className="mt-1 text-[13px] leading-[1.55] text-foreground-secondary">
                    I&apos;ve prepared a revision that adds recurring expenses to the product scope.
                    Review the diff before applying it.
                  </p>
                </div>
              </div>
            </div>

            {/* Proposal diff */}
            <div
              data-testid="revision-diff-card"
              className={cn(
                'mt-3 rounded-[12px] border border-border bg-background p-3.5 transition-[opacity,transform] duration-400 ease-out motion-reduce:transition-none',
                resolvedPhase === 'proposal' ||
                  resolvedPhase === 'applied' ||
                  resolvedPhase === 'discarded'
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-1 opacity-0',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
                <span className="font-mono text-[12px] font-medium text-foreground">prd.md</span>
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 font-medium',
                      resolvedPhase === 'applied'
                        ? 'bg-surface-subtle text-foreground-secondary'
                        : 'bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]',
                    )}
                  >
                    {diffCounts.add}
                  </span>
                  {diffCounts.remove ? (
                    <span className="rounded bg-[var(--diff-remove-bg)] px-1.5 py-0.5 font-medium text-[var(--diff-remove-text)]">
                      {diffCounts.remove}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-2.5 space-y-1.5 text-[13px] leading-[1.55]">
                <p className="font-medium text-foreground">2. Product scope</p>
                <p className="text-foreground-secondary">
                  Expense creation, categories, and monthly budgets for a single user.
                </p>

                {isReviewing ? (
                  <p className="rounded-[6px] bg-[var(--diff-remove-bg)] px-2.5 py-1.5 text-[var(--diff-remove-text)] line-through">
                    Recurring expenses are out of scope for the first release.
                  </p>
                ) : resolvedPhase === 'discarded' ? (
                  <p className="rounded-[6px] px-2.5 py-1.5 text-foreground-secondary">
                    Expense tracking is out of scope for the first release.
                  </p>
                ) : null}

                {isReviewing || resolvedPhase === 'applied' ? (
                  <div
                    className={cn(
                      'rounded-[6px] px-2.5 py-2',
                      isReviewing
                        ? 'bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]'
                        : 'border border-border-subtle bg-surface text-foreground',
                    )}
                  >
                    <p className="font-medium">2.1 Recurring expenses</p>
                    <p className="mt-0.5 text-[12px] leading-[1.5]">
                      Users can mark an expense as recurring with a weekly, monthly, or yearly
                      cadence. Each occurrence is recorded at the start of its period.
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={resolvedPhase === 'applied' || resolvedPhase !== 'proposal'}
                    onClick={() => {
                      setHasInteracted(true)
                      clearTimers()
                      setPhase('applied')
                    }}
                  >
                    {resolvedPhase === 'applied' ? 'Applied' : 'Apply changes'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={resolvedPhase === 'discarded' || resolvedPhase !== 'proposal'}
                    onClick={() => {
                      setHasInteracted(true)
                      clearTimers()
                      setPhase('discarded')
                    }}
                  >
                    {resolvedPhase === 'discarded' ? 'Discarded' : 'Discard'}
                  </Button>
                </div>

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setHasInteracted(true)
                    restartSequence()
                  }}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Replay
                </Button>
              </div>
            </div>
          </div>

          <div>
            <h2
              id="revision-section-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
            >
              Edit the plan, not just the prompt
            </h2>
            <p className="mt-4 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Ask for a change in plain language and review it as a diff before it lands. Accepted
              revisions are versioned, so you can compare or roll back.
            </p>

            <ul className="mt-6 space-y-3">
              {REVISION_BULLETS.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2.5 text-[15px] leading-[1.5] text-foreground"
                >
                  <Check
                    className="mt-1 size-3.5 shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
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
