import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { AlertTriangle, GitBranch } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { ImplementationTask } from '@/schemas/task'
import { getGroupLabel } from '../domain/task-selectors'

export interface TaskNodeData extends Record<string, unknown> {
  task: ImplementationTask
  dimmed: boolean
  warning: boolean
  prerequisiteCount: number
  dependentCount: number
  selected: boolean
  onOpenMenu: (taskId: string, clientX: number, clientY: number) => void
}

export type TaskFlowNode = Node<TaskNodeData, 'task'>

const STATUS_STYLES: Record<ImplementationTask['status'], string> = {
  'To do': 'bg-surface-hover text-foreground-secondary border-border-strong',
  'In progress': 'bg-accent-subtle text-accent-text border-accent/30',
  'In review': 'bg-warning-subtle text-warning-text border-warning/30',
  Done: 'bg-success-subtle text-success-text border-success/30',
}

export const TaskNode = memo(function TaskNode({ data }: NodeProps<TaskFlowNode>) {
  const { task, dimmed, warning, prerequisiteCount, dependentCount, selected, onOpenMenu } = data
  return (
    <div
      role="group"
      aria-label={`${task.displayId} — ${task.title}. ${task.status}${
        task.reviewState.required ? '. Needs review' : ''
      }`}
      className={cn(
        'group w-[224px] rounded-[10px] border bg-surface-elevated p-3 text-foreground shadow-[var(--shadow-composer)] transition-opacity',
        selected ? 'border-accent ring-2 ring-accent/25' : 'border-border-strong',
        dimmed && 'opacity-35',
      )}
      data-task-id={task.id}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2.5 !border-2 !border-surface !bg-accent opacity-0 transition-opacity group-hover:opacity-100"
        aria-label={`Prerequisites for ${task.displayId}`}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] tracking-[0.06em] text-foreground-muted">
          {task.displayId}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              const rect = event.currentTarget.getBoundingClientRect()
              onOpenMenu(task.id, rect.right, rect.bottom)
            }}
            className="rounded-[4px] px-1 py-0.5 text-[10px] text-foreground-muted hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            Actions
          </button>
          <span
            className={cn(
              'rounded-full border px-2 py-0.5 text-[10px] font-medium',
              STATUS_STYLES[task.status],
            )}
          >
            {task.status}
          </span>
        </div>
      </div>
      <p className="mt-2 line-clamp-3 text-[12px] leading-[17px] font-medium text-foreground">
        {task.title}
      </p>
      <p className="mt-1 truncate text-[10px] text-foreground-muted">
        {getGroupLabel(task.groupId)}
      </p>
      <div className="mt-2 flex items-center justify-between border-t border-border-subtle pt-2 text-[10px] text-foreground-muted">
        <span className="inline-flex items-center gap-1">
          <GitBranch className="size-3" aria-hidden="true" />
          {prerequisiteCount} in · {dependentCount} out
        </span>
        {warning ? (
          <span className="inline-flex items-center gap-1 text-warning-text">
            <AlertTriangle className="size-3" aria-hidden="true" />
            Review
          </span>
        ) : null}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2.5 !border-2 !border-surface !bg-accent opacity-0 transition-opacity group-hover:opacity-100"
        aria-label={`Dependents of ${task.displayId}`}
      />
    </div>
  )
})
