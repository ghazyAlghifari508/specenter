import { useMemo } from 'react'
import { AlertTriangle, ChevronRight, Copy, GitBranch, Pencil, Split, Trash2 } from 'lucide-react'
import { IconButton } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import type { ImplementationTask, TaskImplementationStatus } from '@/schemas/task'
import { duplicateTask, setTaskStatus } from '../domain/task-commands'
import {
  getGroupLabel,
  getUnfinishedPrerequisiteIds,
  getVisibleTasks,
} from '../domain/task-selectors'
import { computeRecommendedOrder } from '../domain/topological-order'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskListViewProps {
  onEditTask: (taskId: string) => void
  onPrerequisites: (taskId: string) => void
  onSplitTask: (taskId: string) => void
  onDeleteTask: (taskId: string) => void
}

const STATUSES: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

export function TaskListView({
  onEditTask,
  onPrerequisites,
  onSplitTask,
  onDeleteTask,
}: TaskListViewProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const tasks = workspace?.tasks
  const order = useMemo(
    () =>
      tasks ? computeRecommendedOrder(tasks) : { taskIds: [], hasCycle: false, unresolvedIds: [] },
    [tasks],
  )
  if (!workspace) {
    return null
  }
  const byId = new Map(workspace.tasks.map((task) => [task.id, task]))
  const ordered = [...order.taskIds, ...order.unresolvedIds]
    .map((id) => byId.get(id))
    .filter((task): task is NonNullable<typeof task> => Boolean(task))
  const visibleIds = new Set(getVisibleTasks(workspace).map((task) => task.id))
  const visibleOrdered = ordered.filter((task) => visibleIds.has(task.id))
  const groups = [...new Set(visibleOrdered.map((task) => task.groupId))]
  if (groups.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-[13px] text-foreground-secondary">
        {workspace.search || Object.values(workspace.filters).some(Boolean)
          ? 'No tasks match the current search and filters.'
          : 'No tasks yet. Add a task to start implementation planning.'}
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto px-3 py-3 lg:px-5">
      <div className="mb-3 flex items-center gap-2 text-[11px] text-foreground-muted">
        <span className="rounded-full border border-border-subtle px-2 py-0.5">
          {order.hasCycle ? 'Dependency repair required' : 'Recommended implementation order'}
        </span>
        <span>
          {visibleOrdered.length} of {workspace.tasks.length} tasks
        </span>
        {order.hasCycle ? (
          <span className="text-warning-text">
            Unresolved tasks are listed last and are not part of a valid order.
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-5">
        {groups.map((groupId) => {
          const groupTasks = visibleOrdered.filter((task) => task.groupId === groupId)
          return (
            <section key={groupId} aria-label={getGroupLabel(groupId)}>
              <div className="mb-2 flex items-center gap-2">
                <h2 className="text-[12px] font-semibold text-foreground">
                  {getGroupLabel(groupId)}
                </h2>
                <span className="rounded-full bg-surface-hover px-1.5 py-0.5 text-[10px] text-foreground-muted">
                  {groupTasks.length}
                </span>
              </div>
              <div
                role="table"
                aria-label={`${getGroupLabel(groupId)} tasks`}
                className="overflow-hidden rounded-[10px] border border-border bg-surface-elevated"
              >
                <div
                  role="row"
                  className="hidden grid-cols-[64px_1fr_140px_110px_120px_150px] gap-3 border-b border-border-subtle bg-surface-hover px-3 py-2 text-[10px] font-medium uppercase tracking-[0.06em] text-foreground-muted md:grid"
                >
                  <span role="columnheader">Order</span>
                  <span role="columnheader">Task</span>
                  <span role="columnheader">Prerequisites</span>
                  <span role="columnheader">Status</span>
                  <span role="columnheader">Requirements</span>
                  <span role="columnheader" className="text-right">
                    Actions
                  </span>
                </div>
                {groupTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    orderNumber={visibleOrdered.indexOf(task) + 1}
                    prerequisiteLabels={task.prerequisiteTaskIds.map(
                      (id) => byId.get(id)?.displayId ?? id,
                    )}
                    warning={getUnfinishedPrerequisiteIds(workspace.tasks, task.id).length > 0}
                    selected={workspace.selectedTaskId === task.id}
                    onSelect={() => selectTask(task.id)}
                    onEdit={() => onEditTask(task.id)}
                    onPrerequisites={() => onPrerequisites(task.id)}
                    onSplit={() => onSplitTask(task.id)}
                    onDelete={() => onDeleteTask(task.id)}
                    onStatus={(status) =>
                      runCommand('Change status', (current) =>
                        setTaskStatus(current, task.id, status),
                      )
                    }
                    onDuplicate={() =>
                      runCommand('Duplicate task', (current) => duplicateTask(current, task.id))
                    }
                  />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

interface TaskRowProps {
  task: ImplementationTask
  orderNumber: number
  prerequisiteLabels: string[]
  warning: boolean
  selected: boolean
  onSelect: () => void
  onEdit: () => void
  onPrerequisites: () => void
  onSplit: () => void
  onDelete: () => void
  onStatus: (status: TaskImplementationStatus) => void
  onDuplicate: () => void
}

function TaskRow({
  task,
  orderNumber,
  prerequisiteLabels,
  warning,
  selected,
  onSelect,
  onEdit,
  onPrerequisites,
  onSplit,
  onDelete,
  onStatus,
  onDuplicate,
}: TaskRowProps) {
  return (
    <div
      role="row"
      className={cn(
        'grid grid-cols-[1fr] gap-2 border-b border-border-subtle px-3 py-2.5 text-[12px] last:border-b-0 hover:bg-surface-hover md:grid-cols-[64px_1fr_140px_110px_120px_150px] md:items-center md:gap-3',
        selected && 'bg-accent-subtle/60',
      )}
    >
      <div role="cell">
        <button
          type="button"
          onClick={onSelect}
          aria-label={`Select ${task.displayId} ${task.title}`}
          className="flex items-center gap-2 rounded-[4px] text-left focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span className="w-5 font-mono text-[10px] text-foreground-muted">{orderNumber}</span>
          <span className="font-mono text-[10px] text-foreground-secondary">{task.displayId}</span>
        </button>
      </div>
      <div role="cell" className="min-w-0">
        <span className="line-clamp-2 font-medium text-foreground">{task.title}</span>
        <span className="mt-0.5 block truncate text-[10px] text-foreground-muted">
          {task.description}
        </span>
      </div>
      <div role="cell" className="flex flex-wrap gap-1">
        {prerequisiteLabels.length === 0 ? (
          <span className="text-foreground-muted">—</span>
        ) : (
          prerequisiteLabels.slice(0, 3).map((label) => (
            <span
              key={label}
              className="rounded border border-border-subtle px-1.5 py-0.5 font-mono text-[10px] text-foreground-secondary"
            >
              {label}
            </span>
          ))
        )}
      </div>
      <div role="cell" className="flex items-center gap-1.5">
        <span className="text-foreground-secondary">{task.status}</span>
        {warning ? (
          <span title="A prerequisite is not Done" className="text-warning-text">
            <AlertTriangle className="size-3.5" aria-label="Dependency warning" />
          </span>
        ) : null}
        {task.reviewState.required ? (
          <span className="rounded-full bg-warning-subtle px-1.5 py-0.5 text-[10px] text-warning-text">
            Review
          </span>
        ) : null}
      </div>
      <div role="cell" className="flex flex-wrap gap-1 text-[10px] text-foreground-secondary">
        {task.sourceRequirementIds.slice(0, 2).map((id) => (
          <span key={`r-${id}`} className="rounded bg-surface-hover px-1.5 py-0.5">
            {id}
          </span>
        ))}
        {task.sourceCriterionIds.slice(0, 2).map((id) => (
          <span key={`c-${id}`} className="rounded bg-surface-hover px-1.5 py-0.5">
            {id}
          </span>
        ))}
        {task.sourceRequirementIds.length + task.sourceCriterionIds.length === 0 ? '—' : null}
      </div>
      <div role="cell" className="flex items-center justify-end gap-0.5">
        <IconButton label={`Edit ${task.displayId}`} size={26} tone="ghost" onClick={onEdit}>
          <Pencil className="size-3.5" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={`Prerequisites for ${task.displayId}`}
          size={26}
          tone="ghost"
          onClick={onPrerequisites}
        >
          <GitBranch className="size-3.5" aria-hidden="true" />
        </IconButton>
        <IconButton label={`Split ${task.displayId}`} size={26} tone="ghost" onClick={onSplit}>
          <Split className="size-3.5" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={`Duplicate ${task.displayId}`}
          size={26}
          tone="ghost"
          onClick={onDuplicate}
        >
          <Copy className="size-3.5" aria-hidden="true" />
        </IconButton>
        <IconButton label={`Delete ${task.displayId}`} size={26} tone="ghost" onClick={onDelete}>
          <Trash2 className="size-3.5 text-danger-text" aria-hidden="true" />
        </IconButton>
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex h-[26px] items-center gap-1 rounded-[6px] bg-transparent px-1.5 text-[11px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent">
            Status <ChevronRight className="size-3" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Set implementation status</DropdownMenuLabel>
            {STATUSES.map((status) => (
              <DropdownMenuItem key={status} onClick={() => onStatus(status)}>
                {status}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
