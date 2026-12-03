import { useRef, useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { Dither } from '@/components/ui/dither'
import { IdeaComposer } from '@/features/landing/components/idea-composer'
import { RotatingHeadline } from '@/features/landing/components/rotating-headline'
import { HERO_SUGGESTIONS, HERO_TYPING_EXAMPLES } from '@/features/landing/data/landing-content'
import { cn } from '@/lib/cn'

const HERO_HEADLINES = [
  'Plan your app before you write a line of code.',
  'Turn your idea into a plan your coding agent can follow.',
  'Define what to build before implementation begins.',
] as const

/**
 * Hero band: value proposition, rotating headline, idea composer, and sample ideas.
 */
export function HeroSection() {
  const [idea, setIdea] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const handleSelectSuggestion = (suggestionId: string) => {
    const suggestion = HERO_SUGGESTIONS.find((item) => item.id === suggestionId)
    if (!suggestion) {
      return
    }
    setIdea(suggestion.prompt)
    textareaRef.current?.focus()
  }

  return (
    <section
      aria-labelledby="landing-hero-heading"
      className="relative isolate overflow-hidden bg-background pt-14 pb-10 sm:pt-16 sm:pb-12 md:pt-20 md:pb-14 lg:pt-[88px] lg:pb-14"
    >
      <Dither
        pattern="horizon"
        colors="#168BFF"
        dotSize={1}
        intensity={0.68}
        speed={0.6}
        fps={30}
        data-testid="hero-dither"
        className="z-0 opacity-80 dark:opacity-65"
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent 0%, transparent 20%, rgba(0, 0, 0, 0.55) 40%, #000 60%, #000 88%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, transparent 20%, rgba(0, 0, 0, 0.55) 40%, #000 60%, #000 88%, transparent 100%)',
        }}
      />
      <PublicContainer className="relative z-10">
        <div className="mx-auto max-w-[820px] text-center">
          <RotatingHeadline
            id="landing-hero-heading"
            headlines={HERO_HEADLINES}
            className="text-[34px] leading-[1.2] tracking-[-0.02em] text-foreground md:text-[42px] md:leading-[1.18] md:tracking-[-0.025em] lg:text-[56px] lg:leading-[1.18] lg:tracking-[-0.03em]"
          />

          <p className="mx-auto mt-5 max-w-[650px] text-[16px] leading-[1.55] text-foreground-secondary md:text-[18px] lg:text-[19px]">
            Turn an idea into a feature map, product requirements, acceptance criteria, and
            implementation tasks for your coding agent.
          </p>

          <div className="mt-8 md:mt-10">
            <IdeaComposer
              value={idea}
              onValueChange={setIdea}
              textareaRef={textareaRef}
              testId="hero-idea-composer"
              typingExamples={HERO_TYPING_EXAMPLES}
              entrance
              perimeter
            />
          </div>

          <div
            role="group"
            aria-label="Example app ideas"
            className="mx-auto mt-3 grid max-w-[780px] grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {HERO_SUGGESTIONS.map((suggestion) => {
              const Icon = suggestion.icon
              const isSelected = idea.trim() === suggestion.prompt
              return (
                <button
                  key={suggestion.id}
                  type="button"
                  onClick={() => handleSelectSuggestion(suggestion.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex h-full w-full cursor-pointer items-start gap-3 rounded-[12px] border bg-surface px-4 py-3.5 text-left transition-colors duration-150',
                    'hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    isSelected
                      ? 'border-[var(--accent)]'
                      : 'border-border hover:border-border-strong',
                  )}
                >
                  <Icon
                    className="mt-[3px] size-[18px] shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium leading-5 text-foreground">
                      {suggestion.title}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-[1.4] text-foreground-secondary">
                      {suggestion.description}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
