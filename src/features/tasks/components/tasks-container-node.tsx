import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { Check, ChevronRight, ListChecks, Square } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'
import type { TaskContainerPreviewTask } from '../canvas/task-hierarchy-graph'

export interface TasksContainerNodeData extends Record<string, unknown> {
  containerId: string
  ownerId: string
  ownerTitle: string
  doneCount: number
  totalCount: number
  previewTasks: TaskContainerPreviewTask[]
  hasMore: boolean
  isSelected: boolean
  onOpenTask: (taskId: string) => void
  onViewAll: (containerId: string) => void
}

export type TasksContainerFlowNode = Node<TasksContainerNodeData, 'tasks-container'>

/**
 * Compact preview of the tasks owned by one hierarchy node. Completion
 * markers are truthful read-only indicators of canonical task status;
 * clicking a row opens the existing Task Detail inspector and never toggles
 * status. Internal fixed metrics mirror `measureTasksContainer`.
 */
export const TasksContainerNode = memo(function TasksContainerNode({
  data,
}: NodeProps<TasksContainerFlowNode>) {
  return (
    <div
      data-testid={`tasks-container-${data.ownerId}`}
      data-node-kind="tasks-container"
      aria-label={`Implementation tasks for ${data.ownerTitle}: ${data.doneCount} of ${data.totalCount} completed`}
      className={cn(
        'group relative flex h-full w-full flex-col rounded-[9px] border border-canvas-node-border bg-canvas-node px-2.5 py-2 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
        data.isSelected ? 'shadow-[0_0_0_1.5px_var(--accent)]' : '',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />

      <div className="flex h-[14px] items-center justify-between gap-1.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <ListChecks className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span className="truncate text-[10px] leading-[14px] font-semibold tracking-[0.04em] text-foreground-secondary uppercase">
            Implementation tasks
          </span>
        </span>
        <span className="shrink-0 text-[10px] leading-[14px] font-medium text-foreground-secondary tabular-nums">
          {data.doneCount}/{data.totalCount}
        </span>
      </div>

      <div className="mt-[6px] flex flex-col">
        {data.previewTasks.map((task) => (
          <button
            key={task.id}
            type="button"
            aria-label={`${task.displayId}: ${task.title} (${task.status})`}
            className="nodrag nopan nowheel flex h-[18px] w-full min-w-0 items-center gap-1.5 rounded-[5px] text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
            onClick={(event) => {
              event.stopPropagation()
              data.onOpenTask(task.id)
            }}
          >
            {task.done ? (
              <Check className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
            ) : (
              <Square className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate text-[11px] leading-[14px] text-foreground">
              {task.title}
            </span>
          </button>
        ))}
      </div>

      {data.hasMore ? (
        <div className="mt-[6px] border-t border-border-subtle pt-[6px]">
          <button
            type="button"
            aria-label={`View all ${data.totalCount} tasks for ${data.ownerTitle}`}
            className="nodrag nopan nowheel flex h-[14px] w-full items-center justify-end gap-0.5 text-[10px] leading-[14px] font-medium text-accent-text transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            onClick={(event) => {
              event.stopPropagation()
              data.onViewAll(data.containerId)
            }}
          >
            View all ({data.totalCount})
            <ChevronRight className="size-3" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  )
})
