import { FileWarning, Plus, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function AcEmptyArtifactState({
  onGenerate,
  onAddManually,
}: {
  onGenerate: () => void
  onAddManually: () => void
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-[15px] font-medium text-foreground">No acceptance criteria yet</p>
      <p className="mt-1.5 max-w-[380px] text-[12px] leading-[19px] text-foreground-secondary">
        Generate criteria from your PRD or add them manually.
      </p>
      <div className="mt-4 flex items-center gap-2">
        <Button onClick={onGenerate}>Generate acceptance criteria</Button>
        <Button variant="secondary" onClick={onAddManually}>
          <Plus className="size-3.5" aria-hidden="true" />
          Add criterion
        </Button>
      </div>
    </div>
  )
}

export function AcLoadingSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-[740px] animate-pulse px-5 py-6"
      aria-label="Loading acceptance criteria"
    >
      <div className="h-5 w-52 rounded bg-surface-muted" />
      <div className="mt-2 h-3 w-36 rounded bg-surface-muted" />
      <div className="mt-5 h-8 w-full rounded bg-surface-muted" />
      {[0, 1].map((group) => (
        <section key={group} className="mt-6">
          <div className="h-4 w-40 rounded bg-surface-muted" />
          <div className="mt-3 h-3 w-24 rounded bg-surface-muted" />
          {[0, 1].map((card) => (
            <div key={card} className="mt-3 rounded-[10px] border border-border p-3">
              <div className="h-3 w-44 rounded bg-surface-muted" />
              {[0, 1, 2].map((row) => (
                <div key={row} className="mt-3 grid grid-cols-[52px_1fr] gap-2">
                  <div className="h-2.5 w-10 rounded bg-surface-muted" />
                  <div className="h-2.5 w-full rounded bg-surface-muted" />
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

export function AcLoadFailureState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <FileWarning className="size-6 text-foreground-muted" aria-hidden="true" />
      <p className="mt-3 text-[15px] font-medium text-foreground">
        Couldn&apos;t load your acceptance criteria
      </p>
      <p className="mt-1.5 text-[12px] text-foreground-secondary">
        Your project data is safe. Try loading again.
      </p>
      <Button className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

export function AcPartialGenerationState({
  generated,
  missing,
  onRetryMissing,
  onAddManually,
}: {
  generated: string[]
  missing: string[]
  onRetryMissing: () => void
  onAddManually: () => void
}) {
  return (
    <div className="mx-auto mt-6 w-full max-w-[740px] rounded-[10px] border border-amber-500/35 bg-amber-500/10 p-4">
      <p className="text-[13px] font-medium text-foreground">Partial Generation</p>
      <p className="mt-1.5 text-[12px] text-foreground-secondary">
        {generated.length > 0 ? `${generated.join(', ')} generated.` : 'No modules generated.'}
      </p>
      <p className="mt-0.5 text-[12px] text-foreground-secondary">
        {missing.length > 0 ? `${missing.join(', ')} pending.` : 'No modules pending.'}
      </p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="secondary" onClick={onAddManually}>
          Add criterion
        </Button>
        {missing.length > 0 ? (
          <Button size="sm" onClick={onRetryMissing}>
            Retry missing groups
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function AcSaveRecoveryBanner({
  message,
  operationLabel,
  onRetry,
}: {
  message: string
  operationLabel: string
  onRetry: () => void
}) {
  return (
    <div className="shrink-0 border-b border-danger/35 bg-danger-soft/40 px-5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[12px] font-medium text-danger-text">{message}</p>
          <p className="mt-0.5 text-[11px] text-foreground-secondary">
            Current form input and previous applied content are preserved.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          {operationLabel}
        </Button>
      </div>
    </div>
  )
}

function TaskGenerationArtwork() {
  return (
    <svg
      viewBox="0 0 300 192"
      role="img"
      aria-label="PRD and acceptance criteria organized into foundation, core services, product features, and verification tasks"
      className="mx-auto h-auto w-[300px] max-w-full text-foreground-muted"
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <rect x="96" y="4" width="108" height="30" rx="6" />
        <path d="M150 34v18M87 64h126M150 52v12" />
        <rect x="24" y="64" width="126" height="30" rx="6" />
        <rect x="162" y="64" width="114" height="30" rx="6" />
        <path d="M87 94v16M150 110h0M219 94v16M150 110h69" />
        <rect x="18" y="126" width="86" height="26" rx="6" />
        <rect x="114" y="126" width="86" height="26" rx="6" />
        <rect x="210" y="126" width="72" height="26" rx="6" />
        <path d="M61 152v16M157 152v16M246 152v16M61 168h185" />
        <rect x="84" y="168" width="132" height="22" rx="6" />
      </g>
      <g fill="currentColor" fontSize="9" fontFamily="inherit" textAnchor="middle">
        <text x="150" y="23">
          PRD — Acceptance criteria
        </text>
        <text x="87" y="83">
          Foundation
        </text>
        <text x="219" y="83">
          Core services
        </text>
        <text x="61" y="142">
          Auth
        </text>
        <text x="157" y="142">
          Database
        </text>
        <text x="246" y="142">
          UI
        </text>
        <text x="150" y="183">
          Product features and verification
        </text>
      </g>
    </svg>
  )
}

export interface TaskGenerationOverlayProps {
  phase: 'generating' | 'error'
  message?: string
  onCancel: () => void
  onRetry: () => void
  onBack: () => void
}

export function TaskGenerationOverlay({
  phase,
  message,
  onCancel,
  onRetry,
  onBack,
}: TaskGenerationOverlayProps) {
  const isError = phase === 'error'
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Generating implementation tasks"
    >
      <div className="w-full max-w-[420px] rounded-[12px] border border-border bg-surface-elevated p-5 text-center shadow-[var(--shadow-composer)]">
        <TaskGenerationArtwork />
        {isError ? (
          <>
            <p className="mt-4 text-[14px] font-medium text-foreground">
              Couldn&apos;t generate implementation tasks
            </p>
            <p className="mt-1.5 text-[12px] text-foreground-secondary">
              Your PRD and acceptance criteria remain preserved.
            </p>
            {message ? (
              <p className="mt-2 text-[11px] text-danger-text" role="alert">
                {message}
              </p>
            ) : null}
            <div className="mt-4 flex justify-center gap-2">
              <Button variant="secondary" onClick={onBack}>
                Back to acceptance criteria
              </Button>
              <Button onClick={onRetry}>Try again</Button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-[14px] font-medium text-foreground">
              Generating implementation tasks
            </p>
            <p className="mt-1.5 text-[12px] text-foreground-secondary">
              Organizing requirements into implementation steps.
            </p>
            <p className="mt-0.5 text-[12px] text-foreground-secondary">
              Mapping implementation dependencies
            </p>
            <Button className="mt-4" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
