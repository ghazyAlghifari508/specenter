import { cn } from '@/lib/cn'
import { LogoLoader } from './LogoLoader'

export type GenerationOperation =
  | 'project-analysis'
  | 'discovery'
  | 'tech-stack'
  | 'features'
  | 'prd'
  | 'acceptance-criteria'
  | 'design'
  | 'tasks'

export const GENERATION_STATE_VISIBILITY_DELAY_MS = 400

const GENERATION_OPERATION_LABELS = {
  'project-analysis': 'Analyzing your project',
  discovery: 'Preparing your questions',
  'tech-stack': 'Preparing your tech stack',
  features: 'Generating your features',
  prd: 'Generating your Spec',
  'acceptance-criteria': 'Generating acceptance criteria',
  design: 'Generating your design',
  tasks: 'Generating implementation tasks',
} satisfies Record<GenerationOperation, string>

export interface GenerationStateProps {
  operation?: GenerationOperation
  label?: string
  /** Optional concise, real progress detail appended after the label (for example "2 of 6"). */
  detail?: string | null
  /**
   * Measurable progress from real operation events. When absent the bar stays
   * explicitly indeterminate; when present it advances monotonically.
   */
  progress?: { value: number; max: number } | null
  className?: string
}

export function GenerationState({
  operation,
  label: labelProp,
  detail = null,
  progress = null,
  className,
}: GenerationStateProps) {
  const label = labelProp ?? (operation ? GENERATION_OPERATION_LABELS[operation] : 'Loading')
  const statusText = detail ? `${label} · ${detail}` : label
  const progressInput =
    progress !== null &&
    Number.isFinite(progress.max) &&
    progress.max > 0 &&
    Number.isFinite(progress.value)
      ? {
          value: Math.min(Math.max(0, Math.floor(progress.value)), Math.floor(progress.max)),
          max: Math.floor(progress.max),
        }
      : null
  const percent = progressInput ? (progressInput.value / progressInput.max) * 100 : 0

  return (
    <section
      role="status"
      aria-atomic="true"
      data-testid="shared-generation-state"
      className={cn('flex w-full max-w-[324px] items-center gap-5', className)}
    >
      <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center">
        <LogoLoader size={44} label={label} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium leading-5 text-foreground sm:whitespace-nowrap sm:text-sm">
          {statusText}
        </p>
        <div
          role="progressbar"
          aria-label={operation ? 'Generation progress' : 'Loading progress'}
          aria-valuemin={progressInput ? 0 : undefined}
          aria-valuemax={progressInput?.max}
          aria-valuenow={progressInput?.value}
          aria-valuetext={
            progressInput ? `${progressInput.value} of ${progressInput.max}` : 'In progress'
          }
          className="generation-progress mt-[10px] h-[3px] w-full max-w-[260px] overflow-hidden rounded-full bg-border"
        >
          {progressInput ? (
            <span
              className="generation-progress-value block h-full rounded-full bg-accent"
              style={{ width: `${percent}%` }}
            />
          ) : (
            <span className="generation-progress-indicator block h-full w-[34%] rounded-full bg-accent" />
          )}
        </div>
      </div>
    </section>
  )
}

export interface GenerationStateScreenProps {
  operation?: GenerationOperation
  label?: string
  className?: string
}

/**
 * Centered presentation of `GenerationState` for page-level loading:
 * the same animated logo, label, and progress bar used while generating
 * PRD, acceptance criteria, or design. Pass `label` for ordinary page
 * loading; generation flows keep passing `operation`. The default
 * sizing fills the viewport; callers inside an already-sized layout
 * pass `className` (for example `h-full` or `min-h-0 flex-1`) instead.
 */
export function GenerationStateScreen({ operation, label, className }: GenerationStateScreenProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-center px-5',
        className ?? 'min-h-screen bg-background',
      )}
    >
      <GenerationState operation={operation} label={label} />
    </div>
  )
}
