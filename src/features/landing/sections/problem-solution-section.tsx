import { useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import {
  BranchConnector,
  ComparisonPanel,
  SharedIdeaComposer,
} from '@/features/landing/comparison/comparison-chrome'
import { COMPARISON_COPY } from '@/features/landing/comparison/comparison-content'
import { useComparisonSequence } from '@/features/landing/comparison/comparison-sequence'
import { DirectPromptingPreview } from '@/features/landing/comparison/direct-prompting-preview'
import { SpecenterPlanningPreview } from '@/features/landing/comparison/specenter-planning-preview'
import { useDocumentVisible } from '@/features/landing/lib/use-document-visible'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'

/**
 * Problem–solution showcase: the same vague idea taken through direct prompting
 * and through Specenter. One ordered sequence drives both panels, so the two
 * workflows are always compared at the same point of the story; the sequence
 * restarts on its own until the reader pauses it or it leaves the viewport.
 */
export function ProblemSolutionSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [paused, setPaused] = useState(false)
  const documentVisible = useDocumentVisible()
  const { ref, inView } = useInView<HTMLElement>({ threshold: 0.15 })
  const active = inView && documentVisible && !paused
  const { state, cycle } = useComparisonSequence({ active, reducedMotion: prefersReducedMotion })

  return (
    <section
      ref={ref}
      id={LANDING_ANCHOR_IDS.howItWorks}
      aria-labelledby="problem-solution-heading"
      className="group relative isolate scroll-mt-20 border-t border-border-subtle bg-background py-16 md:py-20 lg:py-24"
    >
      {prefersReducedMotion ? null : (
        <button
          type="button"
          onClick={() => setPaused((current) => !current)}
          aria-pressed={paused}
          className="pointer-events-none absolute top-4 right-4 z-20 -translate-y-2 rounded-[6px] border border-border bg-surface-elevated px-3 py-2 text-[12px] font-medium text-foreground opacity-0 shadow-[var(--shadow-composer)] transition-[opacity,transform] duration-150 focus:pointer-events-auto focus:translate-y-0 focus:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100"
        >
          {paused ? 'Resume comparison animation' : 'Pause comparison animation'}
        </button>
      )}
      <PublicContainer>
        <div className="mx-auto max-w-[640px] text-center">
          <h2
            id="problem-solution-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            {COMPARISON_COPY.heading}
          </h2>
          <p className="mx-auto mt-3 max-w-[560px] text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            {COMPARISON_COPY.description}
          </p>
        </div>

        <div className="mt-10 lg:mt-12">
          <SharedIdeaComposer />
        </div>
        <BranchConnector />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ComparisonPanel
            title={COMPARISON_COPY.direct.title}
            description={COMPARISON_COPY.direct.description}
            takeaway={COMPARISON_COPY.direct.takeaway}
            supporting={COMPARISON_COPY.direct.supporting}
          >
            <DirectPromptingPreview
              blocks={state.direct.blocks}
              outcome={state.direct.outcome}
              cycle={cycle}
            />
          </ComparisonPanel>

          <ComparisonPanel
            title={COMPARISON_COPY.specenter.title}
            description={COMPARISON_COPY.specenter.description}
            takeaway={COMPARISON_COPY.specenter.takeaway}
            supporting={COMPARISON_COPY.specenter.supporting}
          >
            <SpecenterPlanningPreview {...state.specenter} cycle={cycle} />
          </ComparisonPanel>
        </div>
      </PublicContainer>
    </section>
  )
}
