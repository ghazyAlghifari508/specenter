import { AlertCircle, Check, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { SpecenterLogo } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

export type PersistenceStatus = 'idle' | 'saving' | 'saved' | 'error' | 'offline'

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
      <ol className="flex items-center gap-1 sm:gap-1.5">
        {STAGES.map((stage, index) => {
          const isCompleted = completedSet.has(stage.id)
          const isCurrent = stage.id === activeStage
          const labelClass = cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium transition-colors',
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
                <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />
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
  rightExtra,
  className,
}: ProjectHeaderProps) {
  const showSaveAndExit =
    mode === 'discovery' || mode === 'tech-stack' || mode === 'features'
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
          <SpecenterLogo
            kind="lockup"
            size={96}
            decorative
            className="hidden sm:inline-flex"
          />
          <SpecenterLogo kind="mark" size={52} decorative className="sm:hidden" />
          <span aria-hidden="true" className="hidden text-foreground-muted sm:inline">
            /
          </span>
          <span className="truncate text-foreground-secondary">{projectLabel}</span>
        </div>

        {/* Center: shared planning steps */}
        {!hideStageIndicator ? (
          <PlanningNavSteps
            activeStage={activeStage}
            completedStages={completedStages}
            onNavigateStage={onNavigateStage}
          />
        ) : null}

        {/* Right: contextual actions */}
        <div className="flex min-w-0 shrink-0 items-center justify-end gap-2 sm:gap-3">
          {showPersistenceStatus ? (
            <span
              role={
                persistenceStatus === 'error' || persistenceStatus === 'offline'
                  ? 'status'
                  : undefined
              }
              className={cn(
                'hidden items-center gap-1.5 text-[12px] font-medium sm:inline-flex',
                persistenceStatus === 'saved' && 'text-foreground-muted',
                persistenceStatus === 'saving' && 'text-foreground-secondary',
                persistenceStatus === 'error' && 'text-red-600 dark:text-red-400',
                persistenceStatus === 'offline' && 'text-amber-600 dark:text-amber-400',
              )}
            >
              {persistenceStatus === 'saved' ? (
                <>
                  <Check className="size-3.5" aria-hidden="true" />
                  <span>Saved.</span>
                </>
              ) : persistenceStatus === 'saving' ? (
                <span>Saving...</span>
              ) : persistenceStatus === 'error' ? (
                <>
                  <AlertCircle className="size-3.5" aria-hidden="true" />
                  <span>Couldn&apos;t save</span>
                </>
              ) : (
                <>
                  <WifiOff className="size-3.5" aria-hidden="true" />
                  <span>Offline</span>
                </>
              )}
            </span>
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
