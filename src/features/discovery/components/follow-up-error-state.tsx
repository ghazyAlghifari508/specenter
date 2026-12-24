import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface FollowUpErrorStateProps {
  isRetrying?: boolean
  isContinuing?: boolean
  /** Safe operation-specific detail, never raw provider output. */
  detail?: string | null
  onRetry: () => void
  onContinueWithoutFollowUps: () => void
}

/**
 * Minimal recovery state centered in the Discovery content area. Basic answers
 * are already persisted before follow-up generation starts, so both actions
 * operate from canonical saved state.
 */
export function FollowUpErrorState({
  isRetrying = false,
  isContinuing = false,
  detail = null,
  onRetry,
  onContinueWithoutFollowUps,
}: FollowUpErrorStateProps) {
  const busy = isRetrying || isContinuing
  return (
    <section
      role="alert"
      aria-labelledby="follow-up-error-heading"
      data-testid="follow-up-error-state"
      className="flex w-full max-w-[460px] flex-col items-center text-center"
    >
      <span className="flex size-10 items-center justify-center rounded-full border border-border bg-surface-subtle text-foreground-secondary">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>
      <h1
        id="follow-up-error-heading"
        className="mt-4 text-[20px] font-medium tracking-[-0.02em] text-foreground"
      >
        Couldn&apos;t prepare follow-up questions
      </h1>
      <p className="mt-2 text-[14px] leading-[1.55] text-foreground-secondary">
        Your answers have been saved.
      </p>
      {detail ? (
        <p className="mt-1 max-w-[380px] text-[12px] leading-[1.5] text-foreground-muted">
          {detail}
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={onContinueWithoutFollowUps}
        >
          Continue without follow-ups
        </Button>
        <Button type="button" variant="primary" disabled={busy} onClick={onRetry}>
          {isRetrying ? 'Trying again...' : 'Try again'}
        </Button>
      </div>
    </section>
  )
}
