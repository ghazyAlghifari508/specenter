import { ArrowUp, Sparkles } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { IDEA_SUGGESTIONS } from '@/features/discovery/content/discovery-fixtures'
import { cn } from '@/lib/cn'
import { PlanningArtwork } from './planning-artwork'

export interface IdeaComposerProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  hasCarriedOverIdea?: boolean
  isSubmitting?: boolean
  className?: string
}

export function IdeaComposer({
  value,
  onChange,
  onSubmit,
  hasCarriedOverIdea = false,
  isSubmitting = false,
  className,
}: IdeaComposerProps) {
  const isComposingRef = useRef(false)
  const canSubmit = value.trim().length > 0 && !isSubmitting

  return (
    <section
      aria-labelledby="idea-composer-heading"
      className={cn('flex w-full max-w-[680px] flex-col items-center', className)}
    >
      {hasCarriedOverIdea ? (
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-subtle px-3 py-1 text-[12px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
          <Sparkles className="size-3.5" aria-hidden="true" />
          <span>Idea carried over from landing page</span>
        </div>
      ) : null}

      <PlanningArtwork className="mb-3" />

      <h1
        id="idea-composer-heading"
        className="text-center text-[24px] font-medium tracking-[-0.025em] text-foreground sm:text-[28px]"
      >
        What are you building?
      </h1>
      <p className="mt-1.5 text-center text-[14px] text-foreground-secondary sm:text-[15px]">
        Describe your app, its users, and what it should do.
      </p>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (canSubmit) {
            onSubmit()
          }
        }}
        className="mt-6 w-full rounded-[12px] border border-border bg-surface p-3.5 shadow-xs transition-colors focus-within:border-accent dark:bg-[#1C1C1C]"
      >
        <label htmlFor="project-idea-input" className="sr-only">
          Project idea description
        </label>
        <textarea
          id="project-idea-input"
          rows={5}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onCompositionStart={() => {
            isComposingRef.current = true
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false
          }}
          onKeyDown={(event) => {
            if (isComposingRef.current) {
              return
            }
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && canSubmit) {
              event.preventDefault()
              onSubmit()
            }
          }}
          placeholder="Describe the software you want to build..."
          className="min-h-[124px] w-full resize-y bg-transparent px-1.5 py-1 text-[14px] leading-[1.6] text-foreground placeholder:text-foreground-muted focus:outline-none"
        />

        <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
          <span className="text-[12px] text-foreground-muted">
            Press Ctrl+Enter or submit to start planning
          </span>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!canSubmit}
            className="gap-1.5"
          >
            <span>Start planning</span>
            <ArrowUp className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </form>

      <div className="mt-6 w-full text-center">
        <p className="text-[12px] font-medium text-foreground-muted">Need an idea?</p>
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
          {IDEA_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion.id}
              type="button"
              onClick={() => onChange(suggestion.description)}
              className="rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground-secondary transition-colors hover:border-foreground-muted/50 hover:bg-surface-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:bg-[#1C1C1C]"
            >
              {suggestion.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
