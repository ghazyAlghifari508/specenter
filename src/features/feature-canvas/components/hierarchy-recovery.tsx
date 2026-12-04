import { Link } from '@tanstack/react-router'
import { AlertCircle, Layers, RefreshCw } from 'lucide-react'
import { SpecenterLogo } from '@/components/brand'
import { Button, getButtonClassName } from '@/components/ui/button'

export interface EmptyHierarchyStateProps {
  projectName: string
}

export function EmptyHierarchyState({ projectName }: EmptyHierarchyStateProps) {
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="max-w-[420px] rounded-[14px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
        <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-accent-soft text-accent">
          <Layers className="size-5" aria-hidden="true" />
        </div>
        <h2 className="text-[16px] font-medium text-foreground">No modules or features yet</h2>
        <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">
          AI-generated modules and features for{' '}
          <span className="font-medium text-foreground">{projectName}</span> will appear here.
        </p>
      </div>
    </div>
  )
}

export interface FeatureLoadFailureStateProps {
  projectId: string
  projectName?: string
  message: string
  onRetry: () => void
}

export function FeatureLoadFailureState({
  projectId,
  projectName,
  message,
  onRetry,
}: FeatureLoadFailureStateProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-[50px] items-center justify-between border-b border-border bg-surface px-5">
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
        <div className="max-w-[440px] rounded-[14px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
          <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger-text">
            <AlertCircle className="size-5" aria-hidden="true" />
          </div>
          <h1 className="text-[17px] font-medium text-foreground">
            Couldn&apos;t load your features
          </h1>
          <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">{message}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Button type="button" variant="primary" onClick={onRetry} className="gap-1.5">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Try again</span>
            </Button>
            <Link
              to="/projects/$projectId/tech-stack"
              params={{ projectId }}
              className={getButtonClassName({ variant: 'secondary' })}
            >
              Back to Tech Stack
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
