import { useEffect, useRef, useState } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { cn } from '@/lib/cn'

type FeedbackChoice = 'yes' | 'no'
type FeedbackState =
  | { status: 'default' }
  | { status: 'selected'; choice: FeedbackChoice }
  | { status: 'acknowledged'; choice: FeedbackChoice }

export interface ArticleFeedbackProps {
  articleId: string
}

/**
 * Neutral-first article feedback strip (`17124` / `34916` Article Feedback States).
 * Tracks response scoped cleanly per `articleId` and preserves state across theme changes.
 */
export function ArticleFeedback({ articleId }: ArticleFeedbackProps) {
  const [responsesByArticle, setResponsesByArticle] = useState<
    Partial<Record<string, FeedbackState>>
  >({})
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentState = responsesByArticle[articleId] ?? { status: 'default' }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    }
  }, [articleId])

  const handleSelect = (choice: FeedbackChoice) => {
    if (currentState.status !== 'default') {
      return
    }

    setResponsesByArticle((prev) => ({
      ...prev,
      [articleId]: { status: 'selected', choice },
    }))

    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
    }

    timerRef.current = setTimeout(() => {
      setResponsesByArticle((prev) => ({
        ...prev,
        [articleId]: { status: 'acknowledged', choice },
      }))
      timerRef.current = null
    }, 150)
  }

  return (
    <div data-testid="article-feedback" className="mt-10 border-t border-border pt-6 pb-2">
      {currentState.status === 'acknowledged' ? (
        <p className="text-[14px] font-medium text-accent-text">
          Thank you for your feedback.
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-[14px] font-medium text-foreground">Was this article helpful?</p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelect('yes')}
              disabled={currentState.status !== 'default'}
              aria-pressed={currentState.status === 'selected' && currentState.choice === 'yes'}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[6px] border px-3.5 text-[13px] font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                currentState.status === 'selected' && currentState.choice === 'yes'
                  ? 'border-[var(--accent)] bg-accent-subtle text-accent-foreground bg-accent-subtle dark:text-accent-text'
                  : 'border-border bg-surface text-foreground hover:bg-surface-hover',
              )}
            >
              <ThumbsUp className="size-3.5 text-foreground-secondary" aria-hidden="true" />
              <span>Yes</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelect('no')}
              disabled={currentState.status !== 'default'}
              aria-pressed={currentState.status === 'selected' && currentState.choice === 'no'}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[6px] border px-3.5 text-[13px] font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                currentState.status === 'selected' && currentState.choice === 'no'
                  ? 'border-[var(--accent)] bg-accent-subtle text-accent-foreground bg-accent-subtle dark:text-accent-text'
                  : 'border-border bg-surface text-foreground hover:bg-surface-hover',
              )}
            >
              <ThumbsDown className="size-3.5 text-foreground-secondary" aria-hidden="true" />
              <span>No</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
