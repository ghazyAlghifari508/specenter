import { cn } from '@/lib/cn'
import type { TaskPriority } from '@/schemas/task'
import { getTaskPriorityLabel } from '../domain/task-selectors'

const PRIORITY_BARS: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
}

const ACTIVE_BAR_COLORS: Record<TaskPriority, string> = {
  high: '#F4511E',
  medium: '#E69A00',
  low: '#89929F',
}

const BAR_GEOMETRY = [
  { x: 1, y: 10, width: 3, height: 5 },
  { x: 6, y: 6, width: 3, height: 9 },
  { x: 11, y: 2, width: 3, height: 13 },
]

export function TaskPriorityIndicator({
  priority,
  className,
  showLabel = false,
}: {
  priority?: TaskPriority | null
  className?: string
  showLabel?: boolean
}) {
  const resolved = priority ?? 'medium'
  const activeBars = PRIORITY_BARS[resolved]
  const label = getTaskPriorityLabel(resolved)
  const activeColor = ACTIVE_BAR_COLORS[resolved]
  return (
    <span
      role="img"
      aria-label={`Priority: ${label}`}
      title={`Priority: ${label}`}
      className={cn('inline-flex items-center gap-1.5', className)}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        aria-hidden="true"
        focusable="false"
        className="shrink-0"
      >
        {BAR_GEOMETRY.map((bar, index) => (
          <rect
            key={bar.x}
            x={bar.x}
            y={bar.y}
            width={bar.width}
            height={bar.height}
            rx={0.5}
            fill={index < activeBars ? activeColor : 'var(--border-strong)'}
          />
        ))}
      </svg>
      {showLabel ? (
        <span className="text-[12px] leading-[16px] font-medium" style={{ color: activeColor }}>
          {label}
        </span>
      ) : null}
    </span>
  )
}
