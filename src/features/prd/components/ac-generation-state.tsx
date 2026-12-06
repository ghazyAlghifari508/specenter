import { AlertCircle, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GenerationState } from '@/components/brand'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'

export type AcGenerationUiPhase =
  | { status: 'generating' }
  | { status: 'failed'; message: string }
  | { status: 'offline'; message: string }
  | { status: 'insufficient-usage'; message: string; canUpgrade: boolean }

export function AcGenerationStageView({
  phase,
  onRetry,
  onBackToPrd,
}: {
  phase: AcGenerationUiPhase
  onRetry: () => void
  onBackToPrd: () => void
}) {
  return (
    <div
      data-testid="ac-generation-stage"
      className="flex min-h-0 flex-1 items-center justify-center p-6"
    >
      {phase.status === 'generating' ? (
        <GenerationState operation="acceptance-criteria" />
      ) : (
        <div className="w-full max-w-[460px] rounded-[16px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
          {phase.status === 'insufficient-usage' ? (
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
      )}
    </div>
  )
}
