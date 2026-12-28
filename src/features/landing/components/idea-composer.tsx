import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowUp, Loader2 } from 'lucide-react'
import { ComposerPerimeter } from '@/features/landing/components/composer-perimeter'
import { TypingPlaceholder } from '@/features/landing/components/typing-placeholder'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { usePublicSession } from '@/components/layout/public/public-session'
import { PlatformSelector } from '@/features/projects/components/platform-selector'
import { savePendingIdeaDraft } from '@/lib/pending-idea'
import { cn } from '@/lib/cn'
import { DEFAULT_PROJECT_PLATFORM, type ProjectPlatform } from '@/schemas/project'

export interface IdeaComposerProps {
  value?: string
  onValueChange?: (nextValue: string) => void
  /** Alternative submit handler; replaces the built-in landing submit flow. */
  onSubmit?: (idea: string) => void
  onSubmitDraft?: (idea: string) => void
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>
  placeholder?: string
  ariaLabel?: string
  maxLength?: number
  className?: string
  testId?: string
  /** Example ideas typed into the empty composer. */
  typingExamples?: readonly string[]
  /** Runs the one-time entrance animation. */
  entrance?: boolean
  /** Draws the animated perimeter trace. */
  perimeter?: boolean
  /** Hides the internal submit button when a parent provides its own actions. */
  showSubmitButton?: boolean
  /** Prevents submitting while a parent-owned operation is pending. */
  submitDisabled?: boolean
  /** Selected project platform; defaults to Web when uncontrolled. */
  platform?: ProjectPlatform
  onPlatformChange?: (platform: ProjectPlatform) => void
  /** Renders the shared Web/Mobile selector; hero and /projects/new keep it visible. */
  showPlatformSelector?: boolean
}

const DEFAULT_PLACEHOLDER = 'Describe the app you want to build...'
const TEXTAREA_MIN_HEIGHT = 72
const TEXTAREA_MAX_HEIGHT = 280
const TEXTAREA_HEIGHT_SLACK = 4

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

function resizeComposerTextarea(textarea: HTMLTextAreaElement | null) {
  if (!textarea) {
    return
  }

  const currentHeight = Number.parseFloat(textarea.style.height || '0')
  if (currentHeight >= TEXTAREA_MAX_HEIGHT && textarea.scrollHeight > TEXTAREA_MAX_HEIGHT) {
    textarea.style.overflowY = 'auto'
    return
  }

  const previousScrollTop = textarea.scrollTop
  const selectionStart = textarea.selectionStart
  const selectionEnd = textarea.selectionEnd
  textarea.style.height = 'auto'
  const contentHeight = textarea.scrollHeight + TEXTAREA_HEIGHT_SLACK
  const nextHeight = Math.min(Math.max(contentHeight, TEXTAREA_MIN_HEIGHT), TEXTAREA_MAX_HEIGHT)

  textarea.style.height = `${nextHeight}px`
  textarea.style.overflowY = contentHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden'

  if (contentHeight > TEXTAREA_MAX_HEIGHT) {
    const caretAtEnd =
      selectionStart === textarea.value.length && selectionEnd === textarea.value.length
    textarea.scrollTop = caretAtEnd ? textarea.scrollHeight : previousScrollTop
  }
}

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
  onSubmit,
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
  showSubmitButton = true,
  submitDisabled = false,
  platform,
  onPlatformChange,
  showPlatformSelector = true,
}: IdeaComposerProps) {
  const navigate = useNavigate()
  const fallbackId = useId()
  const internalRef = useRef<HTMLTextAreaElement | null>(null)
  const resolvedRef = textareaRef ?? internalRef
  const prefersReducedMotion = usePrefersReducedMotion()
  const { authenticated } = usePublicSession()

  const [uncontrolledValue, setUncontrolledValue] = useState('')
  const [uncontrolledPlatform, setUncontrolledPlatform] =
    useState<ProjectPlatform>(DEFAULT_PROJECT_PLATFORM)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [entranceDone, setEntranceDone] = useState(!entrance || prefersReducedMotion)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentValue = value !== undefined ? value : uncontrolledValue
  const currentPlatform = platform ?? uncontrolledPlatform
  const trimmedValue = currentValue.trim()
  const canSubmit = trimmedValue.length > 0 && !isSubmitting && !submitDisabled
  const showTypingPlaceholder =
    Boolean(typingExamples?.length) && currentValue.length === 0 && !prefersReducedMotion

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

  useIsomorphicLayoutEffect(() => {
    resizeComposerTextarea(resolvedRef.current)
  }, [currentValue, resolvedRef])

  useEffect(() => {
    const handleResize = () => resizeComposerTextarea(resolvedRef.current)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [resolvedRef])

  const updateValue = (nextValue: string) => {
    if (value === undefined) {
      setUncontrolledValue(nextValue)
    }
    onValueChange?.(nextValue)
  }

  const updatePlatform = (nextPlatform: ProjectPlatform) => {
    if (platform === undefined) {
      setUncontrolledPlatform(nextPlatform)
    }
    onPlatformChange?.(nextPlatform)
  }

  const handleFormClick = (event: React.MouseEvent<HTMLFormElement>) => {
    const target = event.target
    if (!(target instanceof Element)) {
      return
    }
    if (target.closest('button, a, input, textarea, select, label')) {
      return
    }
    resolvedRef.current?.focus()
  }

  const handleSubmit = () => {
    if (!canSubmit) {
      return
    }

    const trimmed = trimmedValue

    if (onSubmit) {
      if (showSubmitButton) {
        setIsSubmitting(true)
      }
      onSubmit(trimmed)
      return
    }

    const draft = savePendingIdeaDraft(trimmed, currentPlatform)
    if (!draft) {
      return
    }

    setIsSubmitting(true)
    onSubmitDraft?.(draft.idea)

    // An authenticated visitor continues straight to the workspace composer;
    // an unauthenticated visitor registers first and the stored draft carries
    // the intended action through authentication and onboarding.
    const destination = authenticated ? '/projects/new' : '/register'
    timerRef.current = setTimeout(() => {
      setIsSubmitting(false)
      void navigate({ to: destination })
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
      onClick={handleFormClick}
      data-testid={testId}
      data-entrance={entranceDone ? 'done' : 'running'}
      className={cn(
        'relative mx-auto w-full max-w-[780px] cursor-text rounded-[16px] border border-border bg-surface p-5 pb-4 text-left shadow-[var(--shadow-composer)] transition-[border-color,box-shadow,opacity,transform,filter] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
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

      <div
        className={cn(
          'mt-3 flex items-center gap-3',
          showPlatformSelector ? 'justify-between' : 'justify-end',
        )}
      >
        {showPlatformSelector ? (
          <PlatformSelector
            value={currentPlatform}
            onValueChange={updatePlatform}
            disabled={isSubmitting || submitDisabled}
          />
        ) : null}
        {showSubmitButton ? (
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
        ) : null}
      </div>
    </form>
  )
}
