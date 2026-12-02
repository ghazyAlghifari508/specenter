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
 * workflows are always compared at the same point of the story.
 */
export function ProblemSolutionSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const documentVisible = useDocumentVisible()
  const { ref, inView } = useInView<HTMLElement>({ threshold: 0.15 })
  const active = inView && documentVisible
  const { state } = useComparisonSequence({ active, reducedMotion: prefersReducedMotion })

  return (
    <section
      ref={ref}
      id={LANDING_ANCHOR_IDS.howItWorks}
      aria-labelledby="problem-solution-heading"
      className="scroll-mt-20 border-t border-border-subtle bg-background py-16 md:py-20 lg:py-24"
    >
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
        <BranchConnector active={active} reducedMotion={prefersReducedMotion} />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ComparisonPanel
            title={COMPARISON_COPY.direct.title}
            description={COMPARISON_COPY.direct.description}
            takeaway={COMPARISON_COPY.direct.takeaway}
            supporting={COMPARISON_COPY.direct.supporting}
          >
            <DirectPromptingPreview blocks={state.direct.blocks} outcome={state.direct.outcome} />
          </ComparisonPanel>

          <ComparisonPanel
            title={COMPARISON_COPY.specenter.title}
            description={COMPARISON_COPY.specenter.description}
            takeaway={COMPARISON_COPY.specenter.takeaway}
            supporting={COMPARISON_COPY.specenter.supporting}
          >
            <SpecenterPlanningPreview {...state.specenter} />
          </ComparisonPanel>
        </div>

        <p className="mt-6 text-center text-[12px] text-foreground-muted">
          {COMPARISON_COPY.disclosure}
        </p>
      </PublicContainer>
    </section>
  )
}
