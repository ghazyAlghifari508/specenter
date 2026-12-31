import type { TaskImplementationStatus } from '@/schemas/task'
import { getTaskStatusLabel } from '../domain/task-selectors'

/**
 * Shared display label of a task status (R38.20 §9, §11, §21). The status is
 * said in words, without a colored dot; callers control typography via className.
 */
export function TaskStatusIndicator({
  status,
  className,
}: {
  status: TaskImplementationStatus
  className?: string
}) {
  return (
    <span className={className ? `shrink-0 ${className}` : 'shrink-0'}>
      {getTaskStatusLabel(status)}
    </span>
  )
}
