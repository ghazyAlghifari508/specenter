import { Pause, Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { AcceptanceIllustration } from '@/features/landing/artifacts/acceptance-illustration'
import { AgentHandoffIllustration } from '@/features/landing/artifacts/agent-handoff-illustration'
import { PrdIllustration } from '@/features/landing/artifacts/prd-illustration'
import { TaskCanvasIllustration } from '@/features/landing/artifacts/task-canvas-illustration'
import { ArtifactPlaybackProvider } from '@/features/landing/artifacts/sequence'
import { useDocumentVisible } from '@/features/landing/lib/use-document-visible'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'

const ARTIFACTS = [
  {
    id: 'prd',
    anchor: LANDING_ANCHOR_IDS.productRequirements,
    eyebrow: '01',
    title: 'Product requirements',
    copy: 'Define the requirements and expected behavior in a structured specification.',
    preview: PrdIllustration,
  },
  {
    id: 'acceptance',
    anchor: LANDING_ANCHOR_IDS.acceptanceCriteria,
    eyebrow: '02',
    title: 'Acceptance criteria',
    copy: 'Describe the conditions each feature must satisfy.',
    preview: AcceptanceIllustration,
  },
  {
    id: 'tasks',
    anchor: LANDING_ANCHOR_IDS.taskCanvas,
    eyebrow: '03',
    title: 'Task Canvas',
    copy: 'Break the plan into implementation tasks and dependencies.',
    preview: TaskCanvasIllustration,
  },
  {
    id: 'handoff',
    anchor: LANDING_ANCHOR_IDS.agentHandoff,
    eyebrow: '04',
    title: 'Agent Handoff',
    copy: 'Hand the plan to a coding agent and follow implementation progress.',
    preview: AgentHandoffIllustration,
  },
] as const

/**
 * Four artifacts from one illustrative Expense Tracker project: two streaming
 * planning documents, the derived task hierarchy, and the external coding agent
 * handoff with its implementation board.
 */
export function ArtifactsSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const documentVisible = useDocumentVisible()
  const [paused, setPaused] = useState(false)

  const playback = useMemo(
    () => ({ paused, reducedMotion: prefersReducedMotion, documentVisible }),
    [documentVisible, paused, prefersReducedMotion],
  )

  return (
    <section
      aria-labelledby="artifacts-section-heading"
      className="border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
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
          {prefersReducedMotion ? null : (
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              {paused ? (
                <Play className="size-3" aria-hidden="true" />
              ) : (
                <Pause className="size-3" aria-hidden="true" />
              )}
              {paused ? 'Play animations' : 'Pause animations'}
            </button>
          )}
        </div>

        <div className="mt-10 lg:mt-12">
          <ArtifactPlaybackProvider value={playback}>
            <div className="grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 lg:gap-x-12 lg:gap-y-12">
              {ARTIFACTS.map((artifact) => {
                const Preview = artifact.preview
                return (
                  <article
                    key={artifact.id}
                    id={artifact.anchor}
                    className="reveal-on-view scroll-mt-24"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-[19px] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
                        {artifact.title}
                      </h3>
                      <span className="font-mono text-[11px] text-foreground-muted">
                        {artifact.eyebrow}
                      </span>
                    </div>
                    <p className="mt-1.5 min-h-[44px] max-w-[380px] text-[14px] leading-[1.55] text-foreground-secondary">
                      {artifact.copy}
                    </p>
                    <div className="mt-2.5">
                      <Preview />
                    </div>
                  </article>
                )
              })}
            </div>
          </ArtifactPlaybackProvider>
        </div>
      </PublicContainer>
    </section>
  )
}
