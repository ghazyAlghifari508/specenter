import { cn } from '@/lib/cn'
import type { TaskImplementationStatus } from '@/schemas/task'
import { getTaskStatusLabel } from '../domain/task-selectors'

const STATUS_DOT_COLORS: Record<TaskImplementationStatus, string> = {
  'To do': 'bg-foreground-muted',
  'In progress': 'bg-warning',
  'In review': 'bg-accent',
  Done: 'bg-success',
}

/**
 * Compact status dot + shared display label (R38.20 §9, §11, §21). Color is
 * always paired with readable text; callers control typography via className.
 */
export function TaskStatusIndicator({
  status,
  className,
  dotClassName,
}: {
  status: TaskImplementationStatus
  className?: string
  dotClassName?: string
}) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5', className)}>
      <span
        aria-hidden="true"
        className={cn('size-2 shrink-0 rounded-full', STATUS_DOT_COLORS[status], dotClassName)}
      />
      <span>{getTaskStatusLabel(status)}</span>
    </span>
  )
}
