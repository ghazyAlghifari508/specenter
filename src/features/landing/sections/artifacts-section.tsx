import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { Badge } from '@/components/ui/badge'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

/**
 * Four Planning Artifacts Showcase (`bg-surface`) with stable navbar/footer anchor IDs.
 */
export function ArtifactsSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: gridRef, inView } = useInView<HTMLDivElement>({
    threshold: 0.15,
    triggerOnce: true,
    fallbackInView: true,
  })

  const revealed = inView || prefersReducedMotion

  return (
    <section
      aria-labelledby="artifacts-section-heading"
      className="border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="max-w-[660px]">
          <h2
            id="artifacts-section-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            Four planning artifacts, generated from one idea
          </h2>
          <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Each one is editable, versioned, and ready to hand to a coding agent.
          </p>
        </div>

        <div ref={gridRef} className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:mt-12">
          {/* 1. Feature Canvas */}
          <article
            id={LANDING_ANCHOR_IDS.featureCanvas}
            style={{ transitionDelay: prefersReducedMotion ? '0ms' : '0ms' }}
            className={cn(
              'scroll-mt-24 rounded-[14px] border border-border bg-surface p-6 transition-all duration-300 motion-reduce:transition-none md:p-7',
              revealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-90',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[20px] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
                  Feature Canvas
                </h3>
                <p className="mt-1 text-[14px] text-foreground-secondary">
                  Break the idea into features
                </p>
              </div>
              <Badge variant="neutral">Canvas</Badge>
            </div>

            <div className="mt-5 rounded-[10px] border border-border-subtle bg-[var(--canvas-background)] p-4">
              <div className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-surface px-3 py-2">
                <span className="text-[13px] font-medium text-foreground">Habit tracker</span>
                <span className="font-mono text-[11px] text-foreground-muted">3 modules</span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-[8px] border border-[var(--accent)] bg-surface p-3">
                  <p className="text-[12px] font-medium text-foreground">Habit log</p>
                  <p className="mt-0.5 text-[11px] text-foreground-secondary">
                    Daily check-in — Streaks
                  </p>
                </div>
                <div className="rounded-[8px] border border-border bg-surface p-3">
                  <p className="text-[12px] font-medium text-foreground">Insights</p>
                  <p className="mt-0.5 text-[11px] text-foreground-secondary">Weekly summary</p>
                </div>
              </div>

              <div className="mt-2.5 rounded-[8px] border border-dashed border-border-strong bg-surface-subtle px-3 py-2 text-center font-mono text-[11px] text-foreground-muted">
                Generating subfeatures…
              </div>
            </div>
          </article>

          {/* 2. PRD */}
          <article
            id={LANDING_ANCHOR_IDS.productRequirements}
            style={{ transitionDelay: prefersReducedMotion ? '0ms' : '90ms' }}
            className={cn(
              'scroll-mt-24 rounded-[14px] border border-border bg-surface p-6 transition-all duration-300 motion-reduce:transition-none md:p-7',
              revealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-90',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[20px] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
                  PRD
                </h3>
                <p className="mt-1 text-[14px] text-foreground-secondary">
                  Write the requirements down
                </p>
              </div>
              <Badge variant="neutral">prd.md</Badge>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 rounded-[10px] border border-border-subtle bg-surface-subtle p-4 sm:grid-cols-[135px_1fr]">
              <div className="space-y-1.5 border-b border-border-subtle pb-3 sm:border-r sm:border-b-0 sm:pr-3 sm:pb-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-foreground-muted">
                  Contents
                </p>
                <p className="text-[12px] text-foreground-muted">1. Overview</p>
                <p className="rounded bg-surface px-1.5 py-0.5 text-[12px] font-medium text-foreground">
                  2. Product scope
                </p>
                <p className="text-[12px] text-foreground-muted">3. Open questions</p>
                <p className="text-[12px] text-foreground-muted">4. Success metrics</p>
              </div>

              <div className="space-y-2.5">
                <p className="text-[13px] font-medium text-foreground">2. Product scope</p>
                <div className="rounded-[8px] border-l-2 border-[var(--accent)] bg-accent-subtle/60 px-3 py-2">
                  <p className="font-mono text-[10px] font-medium text-accent-text">
                    REVISED by assistant
                  </p>
                  <p className="mt-1 text-[12px] leading-[1.5] text-foreground">
                    Reminders are included: each habit can send one daily notification at a chosen
                    time.
                  </p>
                </div>
              </div>
            </div>
          </article>

          {/* 3. Acceptance criteria */}
          <article
            id={LANDING_ANCHOR_IDS.acceptanceCriteria}
            style={{ transitionDelay: prefersReducedMotion ? '0ms' : '180ms' }}
            className={cn(
              'scroll-mt-24 rounded-[14px] border border-border bg-surface p-6 transition-all duration-300 motion-reduce:transition-none md:p-7',
              revealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-90',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[20px] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
                  Acceptance criteria
                </h3>
                <p className="mt-1 text-[14px] text-foreground-secondary">Define what done means</p>
              </div>
              <Badge variant="neutral">Given / When / Then</Badge>
            </div>

            <div className="mt-5 rounded-[10px] border border-border-subtle bg-surface-subtle p-4">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-foreground-muted">Linked to — Habit log</span>
                <span className="font-mono text-[11px] text-foreground-secondary">2 criteria</span>
              </div>

              <div className="mt-3 space-y-2.5">
                <div className="rounded-[8px] border border-border bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-foreground">AC-01</span>
                    <Badge variant="success">positive</Badge>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-[1.45] text-foreground-secondary">
                    Given a valid habit name, when saved, then it appears in today’s check-in list.
                  </p>
                </div>

                <div className="rounded-[8px] border border-border bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-foreground">AC-02</span>
                    <Badge variant="danger">negative</Badge>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-[1.45] text-foreground-secondary">
                    Given an already completed habit today, duplicate check-ins keep the streak at
                    +1.
                  </p>
                </div>
              </div>
            </div>
          </article>

          {/* 4. Task Canvas */}
          <article
            id={LANDING_ANCHOR_IDS.taskCanvas}
            style={{ transitionDelay: prefersReducedMotion ? '0ms' : '270ms' }}
            className={cn(
              'scroll-mt-24 rounded-[14px] border border-border bg-surface p-6 transition-all duration-300 motion-reduce:transition-none md:p-7',
              revealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-90',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[20px] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
                  Task Canvas
                </h3>
                <p className="mt-1 text-[14px] text-foreground-secondary">
                  Order the implementation
                </p>
              </div>
              <Badge variant="neutral">tasks/</Badge>
            </div>

            <div className="mt-5 space-y-3 rounded-[10px] border border-border-subtle bg-[var(--canvas-background)] p-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-[8px] border border-border bg-surface px-3 py-2 text-[12px] text-foreground">
                  <span className="font-mono text-[11px] text-foreground-muted">T-01</span> Habit
                  schema
                </div>
                <div className="rounded-[8px] border border-border bg-surface px-3 py-2 text-[12px] text-foreground">
                  <span className="font-mono text-[11px] text-foreground-muted">T-02</span> Check-in
                  flow
                </div>
                <div className="rounded-[8px] border border-[var(--accent)] bg-surface px-3 py-2 text-[12px] font-medium text-foreground">
                  <span className="font-mono text-[11px] text-accent-text">T-03</span> Streak logic
                </div>
                <div className="rounded-[8px] border border-border bg-surface px-3 py-2 text-[12px] text-foreground-secondary">
                  <span className="font-mono text-[11px] text-foreground-muted">T-04</span> Reminder
                  job
                </div>
              </div>

              <div className="rounded-[8px] border border-[var(--dark-surface-3)] bg-[var(--dark-surface)] px-3.5 py-2.5 text-white">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#B9B9B9]">
                  Task prompt
                </p>
                <p className="mt-1 font-mono text-[12px] leading-[1.45] text-white/90">
                  Implement T-03: streak increments once per local day and resets after missed day.
                </p>
              </div>
            </div>
          </article>
        </div>
      </PublicContainer>
    </section>
  )
}
