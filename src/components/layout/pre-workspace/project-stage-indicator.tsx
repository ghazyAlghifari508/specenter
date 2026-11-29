import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'

export type PreWorkspaceStage = 'idea' | 'discovery' | 'tech-stack' | 'features'

const STAGES: readonly { id: PreWorkspaceStage; code: string; label: string }[] = [
  { id: 'idea', code: '01', label: 'Idea' },
  { id: 'discovery', code: '02', label: 'Discovery' },
  { id: 'tech-stack', code: '03', label: 'Tech stack' },
  { id: 'features', code: '04', label: 'Features' },
]

export interface ProjectStageIndicatorProps {
  activeStage: PreWorkspaceStage
  completedStages?: readonly PreWorkspaceStage[]
  className?: string
}

export function ProjectStageIndicator({
  activeStage,
  completedStages = [],
  className,
}: ProjectStageIndicatorProps) {
  const completedSet = new Set(completedStages)

  return (
    <nav
      aria-label="Project planning stages"
      className={cn('w-full border-b border-border/60 bg-background', className)}
    >
      <div className="mx-auto flex max-w-[1040px] items-center justify-center px-4 py-2.5 sm:px-6">
        <ol className="hidden items-center gap-2 sm:flex">
          {STAGES.map((stage, index) => {
            const isCompleted = completedSet.has(stage.id)
            const isCurrent = stage.id === activeStage

            return (
              <li
                key={stage.id}
                aria-current={isCurrent ? 'step' : undefined}
                className="flex items-center gap-2"
              >
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-[6px] px-2 py-1 text-[12px] font-medium transition-colors',
                    isCurrent && 'text-foreground',
                    isCompleted && !isCurrent && 'text-foreground-secondary',
                    !isCurrent && !isCompleted && 'text-foreground-muted',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'inline-flex size-5 items-center justify-center rounded-[5px] border text-[11px] font-mono',
                      isCurrent &&
                        'border-accent bg-accent-subtle text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]',
                      isCompleted &&
                        !isCurrent &&
                        'border-border bg-surface-subtle text-foreground',
                      !isCurrent &&
                        !isCompleted &&
                        'border-border/80 bg-transparent text-foreground-muted',
                    )}
                  >
                    {isCompleted && !isCurrent ? (
                      <Check className="size-3" strokeWidth={2.2} />
                    ) : (
                      stage.code
                    )}
                  </span>
                  <span>{stage.label}</span>
                  <span className="sr-only">
                    {isCurrent ? ' (current step)' : isCompleted ? ' (completed)' : ' (upcoming)'}
                  </span>
                </div>

                {index < STAGES.length - 1 ? (
                  <span aria-hidden="true" className="h-px w-6 bg-border" />
                ) : null}
              </li>
            )
          })}
        </ol>

        <ol className="flex flex-wrap items-center justify-center gap-1.5 sm:hidden">
          {STAGES.map((stage, index) => {
            const isCompleted = completedSet.has(stage.id)
            const isCurrent = stage.id === activeStage

            return (
              <li
                key={stage.id}
                aria-current={isCurrent ? 'step' : undefined}
                className="flex items-center gap-1.5 text-[11px] font-medium"
              >
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5',
                    isCurrent &&
                      'bg-accent-subtle text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]',
                    isCompleted && !isCurrent && 'text-foreground-secondary',
                    !isCurrent && !isCompleted && 'text-foreground-muted',
                  )}
                >
                  {isCompleted && !isCurrent ? (
                    <Check className="size-3" aria-hidden="true" />
                  ) : null}
                  <span>{stage.label}</span>
                  <span className="sr-only">
                    {isCurrent ? ' (current step)' : isCompleted ? ' (completed)' : ' (upcoming)'}
                  </span>
                </span>
                {index < STAGES.length - 1 ? (
                  <span aria-hidden="true" className="text-foreground-muted/60">
                    /
                  </span>
                ) : null}
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}
