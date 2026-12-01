import { motion, MotionConfig } from 'motion/react'
import type { SimulationTask, SimulationTaskStatus } from './agent-simulation'
import { cn } from '@/lib/cn'
import { EASE_IN_OUT } from './primitives'

export interface BoardColumn {
  readonly status: SimulationTaskStatus
  readonly label: string
  readonly tasks: readonly SimulationTask[]
}

/**
 * Compact implementation board for the landing simulation. Cards keep a stable
 * identity and move between columns with a layout animation; nothing here is
 * draggable, and the counts come from the shared simulation state.
 */
export function ImplementationBoard({ columns }: { columns: readonly BoardColumn[] }) {
  return (
    <MotionConfig reducedMotion="user">
      <div
        role="list"
        aria-label="Implementation task board"
        className="mt-1 flex h-[100px] gap-1 sm:h-[112px]"
      >
        {columns.map((column) => (
          <section
            key={column.status}
            aria-label={`${column.label}, ${column.tasks.length} tasks`}
            className="flex min-w-0 flex-1 flex-col rounded-[5px] bg-surface-subtle"
          >
            <div className="flex shrink-0 items-baseline justify-between gap-1 px-1.5 pt-1 pb-0.5">
              <span className="truncate text-[8px] font-medium text-foreground-muted">
                {column.label}
              </span>
              <span className="shrink-0 font-mono text-[8px] text-foreground-muted tabular-nums">
                {column.tasks.length}
              </span>
            </div>
            <ul className="flex min-h-0 flex-1 flex-col gap-[2px] overflow-y-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {column.tasks.map((task) => (
                <motion.li
                  key={task.id}
                  layout
                  layoutId={task.id}
                  transition={{ layout: { duration: 0.42, ease: EASE_IN_OUT } }}
                  className={cn(
                    'shrink-0 rounded-[4px] border border-border-subtle bg-canvas-node px-1 py-[3px]',
                    column.status === 'failed' && 'border-danger/30',
                  )}
                >
                  <span className="line-clamp-2 text-[8.5px] leading-[10.5px] text-foreground">
                    {task.title}
                  </span>
                </motion.li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </MotionConfig>
  )
}
