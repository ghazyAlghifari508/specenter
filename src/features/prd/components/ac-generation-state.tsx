import { Link } from '@tanstack/react-router'
import { AlertCircle, Loader2, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { Button, getButtonClassName } from '@/components/ui/button'

export type AcGenerationUiPhase =
  | { status: 'generating' }
  | { status: 'cancelling' }
  | { status: 'failed'; message: string }
  | { status: 'offline'; message: string }
  | { status: 'insufficient-usage'; message: string; canUpgrade: boolean }

function AcGenerationArtwork() {
  return (
    <svg
      width="300"
      height="180"
      viewBox="0 0 300 180"
      fill="none"
      aria-hidden="true"
      className="mx-auto max-w-full"
    >
      <rect
        x="12"
        y="14"
        width="120"
        height="152"
        rx="10"
        className="fill-surface stroke-border"
        strokeWidth="1.2"
      />
      <text x="22" y="34" className="fill-foreground-muted text-[8px] font-medium">
        Product Requirements
      </text>
      <text x="22" y="50" className="fill-foreground text-[9px] font-semibold">
        4.2. Transactions
      </text>
      <rect x="22" y="62" width="96" height="7" rx="3.5" className="fill-surface-secondary" />
      <rect x="22" y="76" width="84" height="7" rx="3.5" className="fill-surface-secondary" />
      <rect x="22" y="90" width="90" height="7" rx="3.5" className="fill-surface-secondary" />

      <path
        d="M134 90 C152 90, 150 90, 168 90"
        className="stroke-accent"
        strokeWidth="1.6"
        strokeDasharray="4 4"
      />

      <rect
        x="170"
        y="14"
        width="118"
        height="152"
        rx="10"
        className="fill-surface-elevated stroke-accent"
        strokeWidth="1.2"
      />
      <text x="180" y="34" className="fill-accent text-[8px] font-semibold">
        AC-01
      </text>
      <text x="180" y="48" className="fill-foreground text-[9px] font-semibold">
        Record an expense
      </text>
      <text x="180" y="68" className="fill-foreground-muted text-[7px] font-semibold">
        GIVEN
      </text>
      <rect x="180" y="74" width="96" height="8" rx="4" className="fill-accent-soft" />
      <text x="180" y="96" className="fill-foreground-muted text-[7px] font-semibold">
        WHEN
      </text>
      <rect x="180" y="102" width="96" height="8" rx="4" className="fill-surface-secondary" />
      <text x="180" y="124" className="fill-foreground-muted text-[7px] font-semibold">
        THEN
      </text>
      <rect x="180" y="130" width="96" height="8" rx="4" className="fill-diff-add-bg" />
    </svg>
  )
}

export function AcGenerationStageView({
  phase,
  onCancel,
  onRetry,
  onBackToPrd,
}: {
  phase: AcGenerationUiPhase
  onCancel: () => void
  onRetry: () => void
  onBackToPrd: () => void
}) {
  return (
    <div
      data-testid="ac-generation-stage"
      className="flex min-h-0 flex-1 items-center justify-center p-6"
    >
      <div className="w-full max-w-[460px] rounded-[16px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
        {phase.status === 'generating' || phase.status === 'cancelling' ? (
          <>
            <AcGenerationArtwork />
            <div className="mt-5 flex items-center justify-center gap-2 text-[16px] font-medium text-foreground">
              <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
              <h1>
                {phase.status === 'cancelling'
                  ? 'Cancelling generation...'
                  : 'Generating acceptance criteria'}
              </h1>
            </div>
            <p className="mt-1.5 text-[13px] text-foreground-secondary">
              {phase.status === 'cancelling'
                ? 'Preserving your PRD content and revision history.'
                : 'Turning your requirements into testable scenarios.'}
            </p>
            <div className="mt-3 inline-flex rounded-full bg-surface-subtle px-3 py-1 text-[11px] font-medium text-foreground-secondary">
              Structuring testable scenarios
            </div>
            <div className="mt-5 flex justify-center">
              <Button
                type="button"
                variant="secondary"
                disabled={phase.status === 'cancelling'}
                onClick={onCancel}
              >
                {phase.status === 'cancelling' ? 'Cancelling...' : 'Cancel'}
              </Button>
            </div>
          </>
        ) : phase.status === 'insufficient-usage' ? (
          <>
            <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-amber-500/15 text-amber-500">
              <Sparkles className="size-5" aria-hidden="true" />
            </div>
            <h1 className="text-[17px] font-medium text-foreground">
              {phase.canUpgrade ? 'Not enough AI usage' : 'Usage limit reached'}
            </h1>
            <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">
              {phase.message}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {phase.canUpgrade ? (
                <Link to="/pricing" className={getButtonClassName({ variant: 'primary' })}>
                  View plans
                </Link>
              ) : null}
              <Button
                type="button"
                variant={phase.canUpgrade ? 'secondary' : 'primary'}
                onClick={onBackToPrd}
              >
                Back to document
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger-text">
              {phase.status === 'offline' ? (
                <WifiOff className="size-5" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-5" aria-hidden="true" />
              )}
            </div>
            <h1 className="text-[17px] font-medium text-foreground">
              Couldn&apos;t generate acceptance criteria
            </h1>
            <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">
              {phase.message}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Button type="button" variant="secondary" onClick={onBackToPrd}>
                Back to PRD
              </Button>
              <Button type="button" variant="primary" onClick={onRetry} className="gap-1.5">
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Try again</span>
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
