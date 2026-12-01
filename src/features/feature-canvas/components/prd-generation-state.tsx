import { AlertCircle, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { LogoLoader, SpecenterLogo } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'

export type PrdGenerationUiPhase =
  | { status: 'generating' }
  | { status: 'cancelling' }
  | { status: 'failed'; message: string }
  | { status: 'network-interrupted'; message: string }
  | { status: 'insufficient-usage'; message: string; canUpgrade: boolean }

export interface PrdGenerationStateViewProps {
  projectName: string
  phase: PrdGenerationUiPhase
  onCancelGeneration: () => void
  onRetryGeneration: () => void
  onBackToCanvas: () => void
}

function PrdGenerationArtwork() {
  return (
    <svg
      width="300"
      height="164"
      viewBox="0 0 300 164"
      fill="none"
      aria-hidden="true"
      className="mx-auto max-w-full"
    >
      <rect
        x="16"
        y="12"
        width="268"
        height="140"
        rx="12"
        className="fill-surface stroke-border"
        strokeWidth="1.5"
      />
      <rect
        x="36"
        y="30"
        width="86"
        height="24"
        rx="6"
        className="fill-accent-soft stroke-accent"
        strokeWidth="1.2"
      />
      <rect x="36" y="68" width="104" height="10" rx="5" className="fill-surface-muted" />
      <rect x="36" y="88" width="84" height="10" rx="5" className="fill-surface-muted" />
      <rect x="36" y="108" width="96" height="10" rx="5" className="fill-surface-muted" />
      <path
        d="M124 42 C154 42, 152 62, 178 62"
        className="stroke-accent"
        strokeWidth="1.6"
        strokeDasharray="4 4"
      />
      <rect
        x="178"
        y="32"
        width="86"
        height="98"
        rx="8"
        className="fill-surface-elevated stroke-border"
        strokeWidth="1.2"
      />
      <rect x="190" y="46" width="54" height="8" rx="4" className="fill-accent/40" />
      <rect x="190" y="64" width="62" height="7" rx="3.5" className="fill-surface-muted" />
      <rect x="190" y="79" width="52" height="7" rx="3.5" className="fill-surface-muted" />
      <rect x="190" y="94" width="58" height="7" rx="3.5" className="fill-surface-muted" />
      <rect x="190" y="109" width="42" height="7" rx="3.5" className="fill-surface-muted" />
    </svg>
  )
}

export function PrdGenerationStateView({
  projectName,
  phase,
  onCancelGeneration,
  onRetryGeneration,
  onBackToCanvas,
}: PrdGenerationStateViewProps) {
  return (
    <div
      data-testid="prd-generation-overlay"
      className="flex min-h-screen flex-col bg-background text-foreground"
    >
      <header className="flex h-[50px] shrink-0 items-center justify-between border-b border-border bg-surface px-5">
        <div className="flex items-center gap-2 text-[14px] font-medium">
          <SpecenterLogo kind="lockup" size={84} />
          <span className="text-foreground-muted">/</span>
          <span className="truncate text-foreground-secondary">{projectName}</span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-[460px] rounded-[16px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
          {phase.status === 'generating' || phase.status === 'cancelling' ? (
            <>
              <PrdGenerationArtwork />
              <div className="mt-5 flex items-center justify-center gap-2 text-[16px] font-medium text-foreground">
                <LogoLoader
                  size={32}
                  variant="processing"
                  label={
                    phase.status === 'cancelling' ? 'Cancelling generation' : 'Generating your PRD'
                  }
                />
                <h1>
                  {phase.status === 'cancelling'
                    ? 'Cancelling generation...'
                    : 'Generating your PRD'}
                </h1>
              </div>
              <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">
                {phase.status === 'cancelling'
                  ? 'Stopping PRD generation cleanly without altering your feature hierarchy.'
                  : 'Structuring feature requirements into sections with priority traceability.'}
              </p>

              <div className="mt-5 flex justify-center">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={phase.status === 'cancelling'}
                  onClick={onCancelGeneration}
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
                {phase.canUpgrade ? <UsageLimitAction label="View usage options" /> : null}
                <Button
                  type="button"
                  variant={phase.canUpgrade ? 'secondary' : 'primary'}
                  onClick={onBackToCanvas}
                >
                  Back to Feature Canvas
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger-text">
                {phase.status === 'network-interrupted' ? (
                  <WifiOff className="size-5" aria-hidden="true" />
                ) : (
                  <AlertCircle className="size-5" aria-hidden="true" />
                )}
              </div>
              <h1 className="text-[17px] font-medium text-foreground">
                {phase.status === 'network-interrupted'
                  ? 'Connection interrupted'
                  : "Couldn't generate your PRD"}
              </h1>
              <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">
                {phase.message}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <Button
                  type="button"
                  variant="primary"
                  onClick={onRetryGeneration}
                  className="gap-1.5"
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  <span>Try again</span>
                </Button>
                <Button type="button" variant="secondary" onClick={onBackToCanvas}>
                  Back to Feature Canvas
                </Button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
