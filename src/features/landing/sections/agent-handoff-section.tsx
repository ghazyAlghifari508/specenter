import { ArrowRight, FileText, Folder } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { BrandMark } from '@/components/shared/brand-mark'
import { CODING_AGENTS } from '@/features/landing/data/landing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

/**
 * Coding-Agent Handoff section (`bg-surface`) reusing all 6 extracted agent SVGs from `src/assets/logos/`.
 */
export function AgentHandoffSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: sectionRef, inView } = useInView<HTMLElement>({
    threshold: 0.2,
    triggerOnce: false,
    fallbackInView: false,
  })

  const animateFlow = inView && !prefersReducedMotion

  return (
    <section
      ref={sectionRef}
      aria-labelledby="agent-handoff-heading"
      className="border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="max-w-[680px]">
          <h2
            id="agent-handoff-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            Hand the plan to the agent you already use
          </h2>
          <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Specenter exports plain Markdown files. Drop them in your repo and point Claude Code,
            Codex, Cursor, Antigravity, or OpenCode at them. No plugin, no account linking.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 items-center gap-6 lg:mt-12 lg:grid-cols-[0.9fr_auto_1.3fr] lg:gap-8">
          {/* Left exported artifacts panel */}
          <div className="rounded-[14px] border border-border bg-background p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <BrandMark size={24} />
              <div>
                <p className="text-[14px] font-medium text-foreground">Specenter</p>
                <p className="text-[12px] text-foreground-secondary">Exported artifacts</p>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <div className="flex items-center gap-2.5 rounded-[8px] border border-border bg-surface px-3 py-2 font-mono text-[12px] text-foreground">
                <FileText className="size-3.5 text-foreground-muted" aria-hidden="true" />
                <span>prd.md</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-[8px] border border-border bg-surface px-3 py-2 font-mono text-[12px] text-foreground">
                <FileText className="size-3.5 text-foreground-muted" aria-hidden="true" />
                <span>acceptance-criteria.md</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-[8px] border border-border bg-surface px-3 py-2 font-mono text-[12px] text-foreground">
                <Folder className="size-3.5 text-accent-text" aria-hidden="true" />
                <span>tasks/</span>
              </div>
            </div>
          </div>

          {/* Center markdown connector */}
          <div className="flex flex-col items-center justify-center gap-2 py-1 lg:px-2">
            <span className="rounded-full border border-border bg-surface-subtle px-3 py-1 font-mono text-[11px] font-medium text-foreground-secondary">
              markdown
            </span>
            <div className="flex items-center gap-1.5 text-foreground-muted" aria-hidden="true">
              <span
                className={cn(
                  'h-[1px] w-8 bg-border-strong lg:w-12',
                  animateFlow ? 'bg-[var(--accent)]/60' : '',
                )}
              />
              <ArrowRight
                className={cn(
                  'size-4 rotate-90 transition-transform duration-300 motion-reduce:transition-none lg:rotate-0',
                  animateFlow
                    ? 'text-accent-text translate-y-0.5 lg:translate-y-0 lg:translate-x-0.5'
                    : '',
                )}
              />
            </div>
          </div>

          {/* Right 6 agent cards */}
          <div className="rounded-[14px] border border-border bg-background p-5 sm:p-6">
            <p className="text-[12px] font-medium text-foreground-secondary">
              Coding agents that can read them
            </p>
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
              {CODING_AGENTS.map((agent) => (
                <li
                  key={agent.id}
                  className="flex items-center gap-3 rounded-[10px] border border-border bg-surface px-3.5 py-3"
                >
                  <span
                    className={cn(
                      'inline-flex size-8 shrink-0 items-center justify-center rounded-[8px]',
                      agent.subtleTileInDark ? 'dark:ring-1 dark:ring-border' : '',
                    )}
                  >
                    <img
                      src={agent.logoSrc}
                      alt=""
                      aria-hidden="true"
                      className={cn(
                        'size-6 shrink-0 object-contain',
                        agent.invertInDark ? 'dark:invert' : '',
                      )}
                    />
                  </span>
                  <span className="text-[13px] font-medium leading-[1.3] text-foreground">
                    {agent.name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
