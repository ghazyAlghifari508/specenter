import { cn } from '@/lib/cn'
import { HERO_SUGGESTIONS, type PromptSuggestion } from '@/features/landing/data/landing-content'

export interface IdeaShortcutGridProps {
  selectedPrompt: string
  onSelect: (suggestion: PromptSuggestion) => void
  className?: string
}

/**
 * Shared project shortcut grid used by both the landing hero composer and
 * `/projects/new`, so platform-aware shortcut selection behaves identically.
 */
export function IdeaShortcutGrid({ selectedPrompt, onSelect, className }: IdeaShortcutGridProps) {
  return (
    <div
      role="group"
      aria-label="Example app ideas"
      className={cn(
        'mx-auto mt-3 grid w-full max-w-[780px] grid-cols-1 gap-2.5 sm:grid-cols-2',
        className,
      )}
    >
      {HERO_SUGGESTIONS.map((suggestion) => {
        const Icon = suggestion.icon
        const isSelected = selectedPrompt.trim() === suggestion.prompt
        return (
          <button
            key={suggestion.id}
            type="button"
            onClick={() => onSelect(suggestion)}
            aria-pressed={isSelected}
            className={cn(
              'flex h-full w-full cursor-pointer items-start gap-3 rounded-[12px] border bg-surface px-4 py-3.5 text-left transition-colors duration-150',
              'hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              isSelected ? 'border-[var(--accent)]' : 'border-border hover:border-border-strong',
            )}
          >
            <Icon
              className="mt-[3px] size-[18px] shrink-0 text-foreground-secondary"
              aria-hidden="true"
            />
            <span className="min-w-0">
              <span className="block text-[14px] leading-5 font-medium text-foreground">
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
  )
}
