import { useMemo, useState, type ReactNode } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { AcceptanceIllustration } from '@/features/landing/artifacts/acceptance-illustration'
import { AgentHandoffIllustration } from '@/features/landing/artifacts/agent-handoff-illustration'
import { PrdIllustration } from '@/features/landing/artifacts/prd-illustration'
import { TaskCanvasIllustration } from '@/features/landing/artifacts/task-canvas-illustration'
import { ArtifactPlaybackProvider } from '@/features/landing/artifacts/sequence'
import { useDocumentVisible } from '@/features/landing/lib/use-document-visible'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

interface ArtifactCardProps {
  readonly id: string
  readonly title: string
  readonly copy: string
  /** Acceptance criteria lead with their document, the other cards lead with text. */
  readonly illustrationFirst?: boolean
  readonly className?: string
  readonly children: ReactNode
}

/** One bento card: its own title, description, and embedded illustration. */
function ArtifactCard({
  id,
  title,
  copy,
  illustrationFirst = false,
  className,
  children,
}: ArtifactCardProps) {
  const heading = (
    <>
      <h3 className="text-[15px] leading-[20px] font-medium tracking-[-0.01em] text-foreground">
        {title}
      </h3>
      <p className="mt-1 text-[13px] leading-[19px] text-foreground-secondary">{copy}</p>
    </>
  )

  return (
    <article
      id={id}
      className={cn(
        'reveal-on-view flex min-w-0 scroll-mt-24 flex-col rounded-[16px] border border-border-subtle bg-surface p-4 lg:p-5',
        className,
      )}
    >
      {illustrationFirst ? (
        <>
          <div className="min-h-0">{children}</div>
          <div className="mt-3 shrink-0">{heading}</div>
        </>
      ) : (
        <>
          <div className="shrink-0">{heading}</div>
          <div className="mt-3 min-h-0 flex-1">{children}</div>
        </>
      )}
    </article>
  )
}

/**
 * Four artifacts from one illustrative Expense Tracker project: two streaming
 * planning documents, the derived task hierarchy, and the external coding agent
 * handoff with its implementation board. The desktop composition is an
 * asymmetric bento: stacked document cards beside a tall canvas, with the agent
 * handoff spanning the full width.
 */
export function ArtifactsSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const documentVisible = useDocumentVisible()
  const [paused, setPaused] = useState(false)

  const playback = useMemo(
    () => ({ reducedMotion: prefersReducedMotion, playing: documentVisible && !paused }),
    [documentVisible, paused, prefersReducedMotion],
  )

  return (
    <section
      aria-labelledby="artifacts-section-heading"
      className="group relative isolate border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      {/*
       * The showcase repeats for as long as it is on screen, so it ships the
       * pause mechanism that motion over five seconds requires. It stays out of
       * the way — a focus- or hover-revealed corner control, exactly like the
       * comparison showcase — instead of a permanent toolbar under the heading.
       */}
      {prefersReducedMotion ? null : (
        <button
          type="button"
          onClick={() => setPaused((current) => !current)}
          aria-pressed={paused}
          className="pointer-events-none absolute top-4 right-4 z-20 -translate-y-2 rounded-[6px] border border-border bg-surface-elevated px-3 py-2 text-[12px] font-medium text-foreground opacity-0 shadow-[var(--shadow-composer)] transition-[opacity,transform] duration-150 focus:pointer-events-auto focus:translate-y-0 focus:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100"
        >
          {paused ? 'Resume showcase animation' : 'Pause showcase animation'}
        </button>
      )}
      <PublicContainer>
        <div className="mx-auto max-w-[640px] text-center">
          <h2
            id="artifacts-section-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            From idea to implementation
          </h2>
          <p className="mx-auto mt-3 max-w-[520px] text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Define requirements, plan implementation tasks, and hand everything off to your coding
            agent.
          </p>
        </div>

        <div className="mt-10 lg:mt-12">
          <ArtifactPlaybackProvider value={playback}>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[42fr_58fr] lg:gap-4">
              <ArtifactCard
                id={LANDING_ANCHOR_IDS.productRequirements}
                title="Product requirements"
                copy="Define the requirements and expected behavior in a structured specification."
                className="lg:col-start-1 lg:row-start-1"
              >
                <PrdIllustration />
              </ArtifactCard>

              <ArtifactCard
                id={LANDING_ANCHOR_IDS.acceptanceCriteria}
                title="Acceptance criteria"
                copy="Describe the conditions each feature must satisfy."
                illustrationFirst
                className="lg:col-start-1 lg:row-start-2"
              >
                <AcceptanceIllustration />
              </ArtifactCard>

              <ArtifactCard
                id={LANDING_ANCHOR_IDS.taskCanvas}
                title="Task Canvas"
                copy="Break the plan into implementation tasks and dependencies."
                className="lg:col-start-2 lg:row-span-2 lg:row-start-1"
              >
                <TaskCanvasIllustration />
              </ArtifactCard>

              <ArtifactCard
                id={LANDING_ANCHOR_IDS.agentHandoff}
                title="Agent Handoff"
                copy="Hand the plan to a coding agent and follow implementation progress."
                className="lg:col-span-2"
              >
                <AgentHandoffIllustration />
              </ArtifactCard>
            </div>
          </ArtifactPlaybackProvider>
        </div>
      </PublicContainer>
    </section>
  )
}
