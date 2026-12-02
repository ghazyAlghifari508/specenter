// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: compact implementation board for the landing
// simulation. Cards keep a stable identity and move between columns with a
// layout animation; the working spinner is derived from the task status alone,
// so the board can never disagree with the agent transcript.
import { LoaderCircle } from 'lucide-react'
import { motion, MotionConfig } from 'motion/react'
import type { SimulationTask, SimulationTaskStatus } from './agent-simulation'
import { cn } from '@/lib/cn'
import { EASE_IN_OUT } from './primitives'

export interface BoardColumn {
  readonly status: SimulationTaskStatus
  readonly label: string
  readonly tasks: readonly SimulationTask[]
}

export function ImplementationBoard({ columns }: { columns: readonly BoardColumn[] }) {
  return (
    <MotionConfig reducedMotion="user">
      <div
        role="list"
        aria-label="Implementation task board"
        className="flex min-h-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {columns.map((column) => (
          <section
            key={column.status}
            aria-label={`${column.label}, ${column.tasks.length} tasks`}
            className="flex min-w-[128px] flex-1 flex-col rounded-[6px] bg-surface-subtle"
          >
            <div className="flex shrink-0 items-baseline justify-between gap-1 px-2 pt-1.5 pb-1">
              <span className="truncate text-[9px] font-medium text-foreground-muted">
                {column.label}
              </span>
              <span className="shrink-0 font-mono text-[9px] text-foreground-muted tabular-nums">
                {column.tasks.length}
              </span>
            </div>
            <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {column.tasks.map((task) => (
                <motion.li
                  key={task.id}
                  layout
                  layoutId={task.id}
                  transition={{ layout: { duration: 0.42, ease: EASE_IN_OUT } }}
                  className={cn(
                    'shrink-0 rounded-[6px] border border-border-subtle bg-canvas-node px-1.5 py-1',
                    column.status === 'failed' && 'border-danger/30',
                  )}
                >
                  <span className="line-clamp-2 text-[10px] leading-[13px] text-foreground">
                    {task.title}
                  </span>
                  {task.status === 'in_progress' ? (
                    <span className="mt-1 flex items-center gap-1">
                      <LoaderCircle
                        className="size-2.5 shrink-0 animate-spin text-accent motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      <span className="text-[8.5px] leading-none font-medium text-accent">
                        Working
                      </span>
                    </span>
                  ) : null}
                </motion.li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </MotionConfig>
  )
}
