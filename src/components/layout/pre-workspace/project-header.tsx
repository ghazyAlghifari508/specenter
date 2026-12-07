import { AlertCircle, ArrowLeft, Check, Loader2, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { SpecenterLogo } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

export type PersistenceStatus = 'idle' | 'saving' | 'saved' | 'dirty' | 'error' | 'offline'

export type PlanningStage = 'idea' | 'discovery' | 'tech-stack' | 'features'

const STAGES: readonly { id: PlanningStage; label: string }[] = [
  { id: 'idea', label: 'Idea' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'tech-stack', label: 'Tech stack' },
  { id: 'features', label: 'Features' },
]

export interface PlanningNavStepsProps {
  activeStage?: PlanningStage
  completedStages?: readonly PlanningStage[]
  onNavigateStage?: (stage: PlanningStage) => void
  className?: string
}

/**
 * Shared planning step indicator. Neutral styling: completed steps carry a small
 * checkmark, the current step uses stronger foreground, upcoming steps are muted,
 * and simple separators sit between steps. No numbered badges or cyan-tinted pads.
 */
export function PlanningNavSteps({
  activeStage,
  completedStages = [],
  onNavigateStage,
  className,
}: PlanningNavStepsProps) {
  const completedSet = new Set(completedStages)

  return (
    <nav aria-label="Project planning stages" className={cn('min-w-0', className)}>
      <ol className="flex items-center gap-0 sm:gap-1.5">
        {STAGES.map((stage, index) => {
          const isCompleted = completedSet.has(stage.id)
          const isCurrent = stage.id === activeStage
          const labelClass = cn(
            'inline-flex items-center gap-0.5 rounded-full px-1.5 py-1 text-[11px] font-medium transition-colors sm:gap-1 sm:px-2 sm:text-[12px]',
            isCurrent && 'text-foreground',
            isCompleted && !isCurrent && 'text-foreground-secondary',
            !isCurrent && !isCompleted && 'text-foreground-muted',
          )
          const content = (
            <>
              {isCompleted && !isCurrent ? (
                <Check className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
              ) : null}
              <span>{stage.label}</span>
              <span className="sr-only">
                {isCurrent ? ' (current step)' : isCompleted ? ' (completed)' : ' (upcoming)'}
              </span>
            </>
          )

          return (
            <li key={stage.id} className="flex items-center">
              {onNavigateStage ? (
                <button
                  type="button"
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => onNavigateStage(stage.id)}
                  className={cn(
                    labelClass,
                    'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  )}
                >
                  {content}
                </button>
              ) : (
                <span aria-current={isCurrent ? 'step' : undefined} className={labelClass}>
                  {content}
                </span>
              )}
              {index < STAGES.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="hidden h-3 w-px shrink-0 bg-border sm:inline-block"
                />
              ) : null}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export interface ProjectHeaderProps {
  projectLabel: string
  mode: 'composer' | 'discovery' | 'tech-stack' | 'generation' | 'handoff' | 'features'
  activeStage?: PlanningStage
  completedStages?: readonly PlanningStage[]
  hideStageIndicator?: boolean
  persistenceStatus?: PersistenceStatus
  onExit?: () => void
  onSaveAndExit?: () => void
  isSavingExit?: boolean
  onNavigateStage?: (stage: PlanningStage) => void
  stageClassName?: string
  persistenceNearProject?: boolean
  onRetrySave?: () => void
  workspaceNavigation?: { label: string; onBack: () => void }
  rightExtra?: ReactNode
  className?: string
}

export function ProjectHeader({
  projectLabel,
  mode,
  activeStage,
  completedStages = [],
  hideStageIndicator = false,
  persistenceStatus = 'idle',
  onExit,
  onSaveAndExit,
  isSavingExit = false,
  onNavigateStage,
  stageClassName,
  persistenceNearProject = false,
  onRetrySave,
  workspaceNavigation,
  rightExtra,
  className,
}: ProjectHeaderProps) {
  const showSaveAndExit =
    !workspaceNavigation && (mode === 'discovery' || mode === 'tech-stack' || mode === 'features')
  const showPersistenceStatus =
    (showSaveAndExit || mode === 'generation') && persistenceStatus !== 'idle'
  const showExit = !showSaveAndExit && mode !== 'handoff'

  return (
    <header
      className={cn(
        'sticky top-0 z-40 flex h-[56px] shrink-0 items-center border-b border-border bg-background px-3 sm:px-5',
        className,
      )}
    >
      <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        {/* Left: brand + project label */}
        <div className="flex min-w-0 items-center gap-2 text-[14px] font-medium">
          {workspaceNavigation ? (
            <button
              type="button"
              onClick={workspaceNavigation.onBack}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
              {workspaceNavigation.label}
            </button>
          ) : (
            <>
              <span className="hidden shrink-0 items-center sm:inline-flex" aria-hidden="true">
                <SpecenterLogo kind="lockup" size={96} decorative />
              </span>
              <span className="inline-flex shrink-0 items-center sm:hidden" aria-hidden="true">
                <SpecenterLogo kind="mark" size={28} decorative />
              </span>
            </>
          )}
          {!workspaceNavigation ? (
            <span aria-hidden="true" className="hidden text-foreground-muted sm:inline">
              /
            </span>
          ) : null}
          <span className="min-w-0 truncate text-foreground-secondary">{projectLabel}</span>
          {showPersistenceStatus && persistenceNearProject ? (
            <PersistenceIndicator
              status={persistenceStatus}
              nearProject
              onRetrySave={onRetrySave}
            />
          ) : null}
        </div>

        {/* Center: shared planning steps */}
        {!hideStageIndicator ? (
          <PlanningNavSteps
            activeStage={activeStage}
            completedStages={completedStages}
            onNavigateStage={onNavigateStage}
            className={stageClassName}
          />
        ) : null}

        {/* Right: contextual actions */}
        <div className="flex min-w-0 shrink-0 items-center justify-end gap-2 sm:gap-3">
          {showPersistenceStatus && !persistenceNearProject ? (
            <PersistenceIndicator status={persistenceStatus} onRetrySave={onRetrySave} />
          ) : null}

          {showSaveAndExit ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 text-[13px]"
              onClick={onSaveAndExit}
              disabled={isSavingExit}
            >
              {isSavingExit ? 'Saving...' : 'Save & exit'}
            </Button>
          ) : showExit ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 text-[13px]"
              onClick={onExit}
            >
              Exit
            </Button>
          ) : null}

          {rightExtra}
        </div>
      </div>
    </header>
  )
}

function PersistenceIndicator({
  status,
  nearProject = false,
  onRetrySave,
}: {
  status: PersistenceStatus
  nearProject?: boolean
  onRetrySave?: () => void
}) {
  if (status === 'idle') {
    return null
  }

  const label =
    status === 'saved'
      ? 'Saved.'
      : status === 'saving'
        ? 'Saving...'
        : status === 'dirty'
          ? 'Unsaved changes'
          : status === 'error'
            ? "Couldn't save"
            : 'Offline'
  const icon =
    status === 'saved' ? (
      <Check className="size-3.5 shrink-0" aria-hidden="true" />
    ) : status === 'saving' ? (
      <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
    ) : status === 'error' ? (
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
    ) : status === 'offline' ? (
      <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />
    ) : status === 'dirty' ? (
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
    ) : null

  return (
    <span
      role={status === 'error' || status === 'offline' ? 'status' : undefined}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium',
        nearProject ? 'max-w-[18px] sm:max-w-none' : 'hidden sm:inline-flex',
        status === 'saved' && 'text-foreground-muted',
        status === 'saving' && 'text-foreground-secondary',
        status === 'dirty' && 'text-foreground-secondary',
        status === 'error' && 'text-red-600 dark:text-red-400',
        status === 'offline' && 'text-amber-600 dark:text-amber-400',
      )}
    >
      {icon}
      <span className={nearProject ? 'hidden sm:inline' : undefined}>{label}</span>
      {status === 'error' && onRetrySave ? (
        <button
          type="button"
          onClick={onRetrySave}
          className="hidden text-[12px] font-medium underline underline-offset-2 sm:inline"
        >
          Retry
        </button>
      ) : null}
    </span>
  )
}
