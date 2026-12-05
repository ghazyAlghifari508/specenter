import type { TaskPriority } from '@/schemas/task'

const PRIORITY_BARS: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
}

export function TaskPriorityIndicator({
  priority = 'medium',
  className = '',
}: {
  priority?: TaskPriority | null
  className?: string
}) {
  const activeCount = PRIORITY_BARS[priority ?? 'medium']
  const label = (priority ?? 'medium').replace(/^./, (letter) => letter.toUpperCase())
  return (
    <span
      role="img"
      aria-label={`Priority: ${label}`}
      title={`Priority: ${label}`}
      className={`inline-flex h-3.5 items-end gap-0.5 ${className}`}
    >
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          aria-hidden="true"
          className={`w-1 rounded-[1px] ${bar === 1 ? 'h-1.5' : bar === 2 ? 'h-2.5' : 'h-3.5'} ${bar <= activeCount ? 'bg-foreground-secondary' : 'bg-border-strong'}`}
        />
      ))}
    </span>
  )
}
