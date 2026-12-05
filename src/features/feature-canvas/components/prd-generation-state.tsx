import { AlertCircle, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { GenerationState } from '@/components/brand'
import { ProjectHeader } from '@/components/layout/pre-workspace/project-header'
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
      <ProjectHeader
        projectLabel={projectName}
        mode="handoff"
        activeStage="features"
        completedStages={['idea', 'discovery', 'tech-stack']}
      />

      <main className="flex flex-1 items-center justify-center p-6">
        {phase.status === 'generating' || phase.status === 'cancelling' ? (
          <GenerationState
            heading={
              phase.status === 'cancelling' ? 'Cancelling PRD generation' : 'Generating your PRD'
            }
            description={
              phase.status === 'cancelling'
                ? 'Stopping generation without changing your feature hierarchy.'
                : 'Structuring feature requirements into clear sections.'
            }
            progressLabel={
              phase.status === 'cancelling' ? 'Cancelling generation' : 'Organizing requirements'
            }
            onCancel={phase.status === 'cancelling' ? undefined : onCancelGeneration}
            cancelLabel="Cancel"
          />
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
        )}
      </main>
    </div>
  )
}
