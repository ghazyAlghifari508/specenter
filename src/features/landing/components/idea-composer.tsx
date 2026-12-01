import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowUp, Loader2 } from 'lucide-react'
import { ComposerPerimeter } from '@/features/landing/components/composer-perimeter'
import { TypingPlaceholder } from '@/features/landing/components/typing-placeholder'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { savePendingIdeaDraft } from '@/lib/pending-idea'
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
  /** Example ideas typed into the empty, unfocused composer. */
  typingExamples?: readonly string[]
  /** Runs the one-time entrance animation. */
  entrance?: boolean
  /** Draws the animated perimeter trace. */
  perimeter?: boolean
}

const DEFAULT_PLACEHOLDER = 'Describe the app you want to build…'

/**
 * Primary idea entry surface (`Prompt` card).
 * Preserves the submitted draft locally and navigates to `/register` without query parameters.
 *
 * Decorative layers (`ComposerPerimeter`, `TypingPlaceholder`) never touch the
 * textarea value, so validation, keyboard submit and the stored draft behave
 * exactly as before.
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
  typingExamples,
  entrance = false,
  perimeter = false,
}: IdeaComposerProps) {
  const navigate = useNavigate()
  const fallbackId = useId()
  const internalRef = useRef<HTMLTextAreaElement | null>(null)
  const resolvedRef = textareaRef ?? internalRef
  const prefersReducedMotion = usePrefersReducedMotion()

  const [uncontrolledValue, setUncontrolledValue] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [entranceDone, setEntranceDone] = useState(!entrance || prefersReducedMotion)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentValue = value !== undefined ? value : uncontrolledValue
  const trimmedValue = currentValue.trim()
  const canSubmit = trimmedValue.length > 0 && !isSubmitting
  const showTypingPlaceholder =
    Boolean(typingExamples?.length) && trimmedValue.length === 0 && !isFocused

  useEffect(() => {
    return () => {
      clearTimeout(timerRef.current ?? undefined)
    }
  }, [])

  useEffect(() => {
    if (entranceDone) {
      return
    }
    const frame = requestAnimationFrame(() => setEntranceDone(true))
    return () => cancelAnimationFrame(frame)
  }, [entranceDone])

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
      data-entrance={entranceDone ? 'done' : 'running'}
      className={cn(
        'relative mx-auto w-full max-w-[780px] rounded-[16px] border border-border bg-surface p-5 pb-4 text-left shadow-[var(--shadow-composer)] transition-[border-color,box-shadow,opacity,transform,filter] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        'focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-glow)]',
        entranceDone
          ? 'translate-y-0 opacity-100 blur-0'
          : 'translate-y-[10px] opacity-0 blur-[4px]',
        className,
      )}
    >
      {perimeter ? <ComposerPerimeter active={!isFocused && trimmedValue.length === 0} /> : null}

      <label htmlFor={fallbackId} className="sr-only">
        {ariaLabel}
      </label>
      <div className="relative">
        <textarea
          ref={resolvedRef}
          id={fallbackId}
          rows={3}
          maxLength={maxLength}
          value={currentValue}
          onChange={(event) => updateValue(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={showTypingPlaceholder ? '' : placeholder}
          aria-label={ariaLabel}
          className="relative z-20 min-h-[72px] w-full resize-none bg-transparent text-[16px] leading-6 text-foreground placeholder:text-foreground-muted focus:outline-none"
        />
        {showTypingPlaceholder ? <TypingPlaceholder examples={typingExamples!} active /> : null}
      </div>

      <div className="mt-3 flex items-center justify-end gap-3">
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
