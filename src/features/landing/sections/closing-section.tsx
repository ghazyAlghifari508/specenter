import { PublicContainer } from '@/components/layout/public/public-container'
import { ClosingWaveBackground } from '@/features/landing/components/closing-wave-background'
import { IdeaComposer } from '@/features/landing/components/idea-composer'
import { HERO_TYPING_EXAMPLES } from '@/features/landing/data/landing-content'

/**
 * Closing CTA band with an independent IdeaComposer instance that carries the
 * same animated typing placeholder and perimeter light as the hero composer.
 * React Bits Pattern Waves fills the band behind the copy.
 */
export function ClosingSection() {
  return (
    <section
      aria-labelledby="closing-cta-heading"
      className="relative isolate overflow-hidden border-t border-border-subtle bg-background py-16 md:py-20 lg:py-24"
    >
      <ClosingWaveBackground />
      <PublicContainer className="relative z-10">
        <div className="mx-auto max-w-[780px] text-center">
          <h2
            id="closing-cta-heading"
            className="text-[28px] font-normal leading-[1.18] tracking-[-0.025em] text-foreground md:text-[36px] lg:text-[42px]"
          >
            Start with the idea you already have
          </h2>
          <p className="mx-auto mt-3 max-w-[540px] text-[16px] leading-[1.55] text-foreground-secondary md:text-[17px]">
            You will get a feature breakdown first. The PRD and tasks follow once you confirm it.
          </p>

          <div className="mt-8">
            <IdeaComposer
              testId="closing-idea-composer"
              ariaLabel="Describe another app idea"
              typingExamples={HERO_TYPING_EXAMPLES}
              perimeter
            />
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
