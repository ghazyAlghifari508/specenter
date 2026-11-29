import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowUp, Loader2 } from 'lucide-react'
import { savePendingIdeaDraft } from '@/features/landing/lib/idea-draft'
import { cn } from '@/lib/cn'

export interface IdeaComposerProps {
  value?: string
  onValueChange?: (nextValue: string) => void
  onSubmitDraft?: (idea: string) => void
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>
  placeholder?: string
  ariaLabel?: string
  maxLength?: number
  className?: string
  testId?: string
}

const DEFAULT_PLACEHOLDER = 'Describe the app you want to build…'

/**
 * Primary idea entry surface matching FigCraft `Prompt` card (`public:11927`).
 * Preserves submitted draft locally and navigates to `/register` without query parameters.
 */
export function IdeaComposer({
  value,
  onValueChange,
  onSubmitDraft,
  textareaRef,
  placeholder = DEFAULT_PLACEHOLDER,
  ariaLabel = 'Describe your app idea',
  maxLength = 1200,
  className,
  testId,
}: IdeaComposerProps) {
  const navigate = useNavigate()
  const fallbackId = useId()
  const internalRef = useRef<HTMLTextAreaElement | null>(null)
  const resolvedRef = textareaRef ?? internalRef

  const [uncontrolledValue, setUncontrolledValue] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentValue = value !== undefined ? value : uncontrolledValue
  const trimmedValue = currentValue.trim()
  const canSubmit = trimmedValue.length > 0 && !isSubmitting

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  const updateValue = (nextValue: string) => {
    if (value === undefined) {
      setUncontrolledValue(nextValue)
    }
    onValueChange?.(nextValue)
  }

  const handleSubmit = () => {
    if (!canSubmit) {
      return
    }

    const draft = savePendingIdeaDraft(trimmedValue)
    if (!draft) {
      return
    }

    setIsSubmitting(true)
    onSubmitDraft?.(draft.idea)

    timerRef.current = setTimeout(() => {
      setIsSubmitting(false)
      void navigate({ to: '/register' })
    }, 180)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) {
      return
    }

    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return
    }

    event.preventDefault()
    handleSubmit()
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        handleSubmit()
      }}
      data-testid={testId}
      className={cn(
        'mx-auto w-full max-w-[780px] rounded-[16px] border border-border bg-surface p-5 pb-4 text-left shadow-[var(--shadow-composer)] transition-colors duration-150',
        'focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-glow)]',
        className,
      )}
    >
      <label htmlFor={fallbackId} className="sr-only">
        {ariaLabel}
      </label>
      <textarea
        ref={resolvedRef}
        id={fallbackId}
        rows={3}
        maxLength={maxLength}
        value={currentValue}
        onChange={(event) => updateValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="min-h-[72px] w-full resize-none bg-transparent text-[16px] leading-6 text-foreground placeholder:text-foreground-muted focus:outline-none"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="font-mono text-[12px] leading-4 text-foreground-muted">
          Enter to submit
        </span>
        <button
          type="submit"
          disabled={!canSubmit}
          aria-label={isSubmitting ? 'Preparing workspace' : 'Submit app idea'}
          className={cn(
            'inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors duration-150',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
            canSubmit
              ? 'cursor-pointer bg-accent text-accent-foreground hover:bg-accent-hover'
              : 'cursor-not-allowed bg-surface-secondary text-foreground-muted opacity-65',
          )}
        >
          {isSubmitting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ArrowUp className="size-4 stroke-[2.25]" aria-hidden="true" />
          )}
        </button>
      </div>
    </form>
  )
}
