import { Link } from '@tanstack/react-router'
import { AlertCircle, CheckCircle2, Loader2, WifiOff, X } from 'lucide-react'
import { Button, getButtonClassName } from '@/components/ui/button'

export function ResumedDraftBanner({ onDismiss }: { onDismiss?: () => void }) {
  return (
    <div
      role="status"
      className="mb-4 flex w-full items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-[13px] text-foreground-secondary dark:bg-[#1C1C1C]"
    >
      <div className="flex items-center gap-2">
        <CheckCircle2 className="size-4 shrink-0 text-accent" aria-hidden="true" />
        <span>Resumed from your saved draft.</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          aria-label="Dismiss resume notice"
          onClick={onDismiss}
          className="rounded p-0.5 text-foreground-muted hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

export function FollowUpQuestionLoadingCard() {
  return (
    <section
      aria-live="polite"
      className="flex w-full max-w-[480px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]"
    >
      <Loader2 className="size-6 animate-spin text-accent" aria-hidden="true" />
      <h2 className="mt-4 text-[18px] font-medium tracking-[-0.02em] text-foreground">
        Preparing project details...
      </h2>
      <p className="mt-1.5 text-[14px] text-foreground-secondary">
        Shaping project-specific questions from your idea and Project basics answers...
      </p>
    </section>
  )
}

export function AnswerSaveErrorBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
        <span>Couldn&apos;t save your answer. Try again.</span>
      </div>
      <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

export function NetworkInterruptionBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[13px] text-amber-800 dark:text-amber-300"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="size-4 shrink-0" aria-hidden="true" />
        <span>Connection lost. Your unsaved changes are still here.</span>
      </div>
      <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

export function MissingDraftRecoveryCard({ projectId }: { projectId: string }) {
  return (
    <section className="flex w-full max-w-[480px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]">
      <AlertCircle className="size-6 text-foreground-muted" aria-hidden="true" />
      <h1 className="mt-3 text-[20px] font-medium tracking-[-0.02em] text-foreground">
        Project not found
      </h1>
      <p className="mt-1.5 text-[14px] text-foreground-secondary">
        Draft project &ldquo;{projectId}&rdquo; could not be loaded or may have been removed.
      </p>
      <div className="mt-6 flex items-center gap-2.5">
        <Link to="/app" className={getButtonClassName({ variant: 'secondary' })}>
          Back to All projects
        </Link>
        <Link to="/projects/new" className={getButtonClassName({ variant: 'primary' })}>
          Start new project
        </Link>
      </div>
    </section>
  )
}
