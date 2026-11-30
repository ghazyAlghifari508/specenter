import { useRef, useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { IdeaComposer } from '@/features/landing/components/idea-composer'
import { HERO_SUGGESTIONS } from '@/features/landing/data/landing-content'
import { cn } from '@/lib/cn'

/**
 * Hero band (`#F1F0EE` Light / `#141414` Dark): value proposition, prompt composer, and clickable sample suggestions.
 */
export function HeroSection() {
  const [idea, setIdea] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const handleSelectSuggestion = (suggestion: string) => {
    setIdea(suggestion)
    textareaRef.current?.focus()
  }

  return (
    <section
      aria-labelledby="landing-hero-heading"
      className="bg-background pt-12 pb-10 sm:pt-14 sm:pb-12 md:pt-16 md:pb-14 lg:pt-[72px] lg:pb-14"
    >
      <PublicContainer>
        <div className="mx-auto max-w-[820px] text-center">
          <p className="inline-flex items-center rounded-full border border-border bg-surface px-3.5 py-1 text-[13px] font-medium leading-[18px] text-foreground-secondary">
            <span className="sm:hidden">Planning workspace</span>
            <span className="hidden sm:inline">Planning workspace for AI-assisted builds</span>
          </p>

          <h1
            id="landing-hero-heading"
            className="mx-auto mt-6 text-[34px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[42px] md:leading-[1.18] md:tracking-[-0.025em] lg:text-[56px] lg:leading-[1.18] lg:tracking-[-0.03em]"
          >
            Plan your app before you write a line of code.
          </h1>

          <p className="mx-auto mt-5 max-w-[650px] text-[16px] leading-[1.55] text-foreground-secondary md:text-[18px] lg:text-[19px]">
            Specenter turns a rough idea into a structured feature breakdown, a PRD, acceptance
            criteria, and ordered implementation tasks you can hand to your coding agent.
          </p>

          <div className="mt-8 md:mt-10">
            <IdeaComposer
              value={idea}
              onValueChange={setIdea}
              textareaRef={textareaRef}
              testId="hero-idea-composer"
            />
          </div>

          <div
            aria-label="Example app ideas"
            className="mx-auto mt-4 flex max-w-[780px] flex-wrap items-center justify-center gap-2"
          >
            {HERO_SUGGESTIONS.map((suggestion) => {
              const isSelected = idea.trim() === suggestion
              return (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => handleSelectSuggestion(suggestion)}
                  className={cn(
                    'cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] leading-[18px] transition-colors duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    isSelected
                      ? 'border-[var(--accent)] bg-accent-subtle text-accent-text'
                      : 'border-border bg-surface text-foreground-secondary hover:bg-[var(--surface-hover-solid)] hover:text-foreground',
                  )}
                >
                  {suggestion}
                </button>
              )
            })}
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
