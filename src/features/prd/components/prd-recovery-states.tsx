import { Link } from '@tanstack/react-router'
import { AlertCircle, AlertTriangle, RefreshCw, WifiOff } from 'lucide-react'
import { SpecenterLogo } from '@/components/brand'
import { Button, getButtonClassName } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'

export function DocumentLoadingSkeleton() {
  return (
    <div
      data-testid="prd-loading-skeleton"
      className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground"
    >
      <div className="flex h-[50px] shrink-0 items-center justify-between border-b border-border bg-surface px-5">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-[50px] border-r border-border bg-surface md:block" />
        <div className="hidden w-[300px] border-r border-border bg-surface p-4 lg:block">
          <Skeleton className="mb-4 h-5 w-28" />
          <Skeleton className="mb-2 h-9 w-full" />
          <Skeleton className="mb-2 h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="flex-1 overflow-hidden bg-surface px-8 py-10">
          <div className="mx-auto max-w-[640px] space-y-4">
            <Skeleton className="h-8 w-52" />
            <Skeleton className="h-4 w-44" />
            <div className="pt-4 space-y-3">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-4/5" />
            </div>
            <div className="pt-4 space-y-3">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-10/12" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function PrdLoadFailureCard({
  projectName,
  message,
  onRetry,
  featureCanvasProjectId,
}: {
  projectName?: string
  message: string
  onRetry: () => void
  featureCanvasProjectId?: string
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-[50px] items-center border-b border-border bg-surface px-5">
        <Link to="/app" className="inline-flex items-center gap-2 text-[14px] font-medium">
          <SpecenterLogo kind="lockup" size={84} />
          {projectName ? (
            <>
              <span className="text-foreground-muted">/</span>
              <span className="text-foreground-secondary">{projectName}</span>
            </>
          ) : null}
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <section className="w-full max-w-[440px] rounded-[14px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
          <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger-text">
            <AlertCircle className="size-5" aria-hidden="true" />
          </div>
          <h1 className="text-[17px] font-medium text-foreground">Couldn&apos;t load your Spec</h1>
          <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">
            {message || "We couldn't load this document. Your project data is safe."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Button type="button" variant="primary" onClick={onRetry} className="gap-1.5">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Try again</span>
            </Button>
            {featureCanvasProjectId ? (
              <Link
                to="/projects/$projectId/features"
                params={{ projectId: featureCanvasProjectId }}
                className={getButtonClassName({ variant: 'secondary' })}
              >
                Open Feature Canvas
              </Link>
            ) : null}
            <Link to="/app" className={getButtonClassName({ variant: 'secondary' })}>
              Back to projects
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}

export function PrdOfflineBanner() {
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-2 border-b border-amber-500/35 bg-amber-500/10 px-4 py-2 text-[12px] text-foreground"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
        <span className="font-medium">
          You&apos;re offline. Your unsaved changes are still here.
        </span>
        <span className="hidden text-foreground-secondary sm:inline">
          Editing continues locally until connection returns.
        </span>
      </div>
    </div>
  )
}

export function PrdSaveErrorBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/35 bg-danger-soft/25 px-4 py-2 text-[12px]"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="size-4 shrink-0 text-danger-text" aria-hidden="true" />
        <span className="font-medium text-foreground">
          Couldn&apos;t save your changes. Try again.
        </span>
        <span className="hidden text-foreground-secondary sm:inline">
          Your latest document changes are preserved here until they can be saved.
        </span>
      </div>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={onRetry}
        className="h-7 px-2.5 text-[11px]"
      >
        Retry save
      </Button>
    </div>
  )
}

export function UpstreamContextChangedBanner({
  reasons,
  onReviewChanges,
  onKeepCurrentDocument,
}: {
  reasons: readonly string[]
  onReviewChanges: () => void
  onKeepCurrentDocument: () => void
}) {
  return (
    <div
      role="status"
      className="flex w-full shrink-0 flex-col gap-3 border-b border-accent/30 bg-accent-soft/25 px-3 py-3 text-[12px] sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-2"
    >
      <div className="min-w-0">
        <span className="font-medium text-foreground">Project context has changed.</span>
        <span className="mt-1 block leading-5 text-foreground-secondary sm:ml-2 sm:mt-0 sm:inline">
          Review the affected requirements before continuing
          {reasons.length > 0 ? ` (${reasons[0]}).` : '.'}
        </span>
      </div>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onKeepCurrentDocument}
          className="h-8 w-full px-2 text-[11px] sm:w-auto sm:px-2.5"
        >
          <span className="sm:hidden">Keep document</span>
          <span className="hidden sm:inline">Keep current document</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="primary"
          onClick={onReviewChanges}
          className="h-8 w-full px-2 text-[11px] sm:w-auto sm:px-2.5"
        >
          Review changes
        </Button>
      </div>
    </div>
  )
}

export function DownstreamNeedsReviewBanner() {
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-[12px] text-foreground"
    >
      <AlertTriangle className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
      <span>
        Acceptance criteria need review — changes to the Spec may affect existing acceptance
        criteria.
      </span>
    </div>
  )
}
