import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import type { ImplementationTask } from '@/schemas/task'
import { getGroupLabel, getVisibleTasks } from '../domain/task-selectors'
import { computeRecommendedOrder } from '../domain/topological-order'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskPriorityIndicator } from './task-priority-indicator'

export function TaskListView() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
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
  const orderedIds = [...order.taskIds, ...order.unresolvedIds]
  const seen = new Set<string>()
  const ordered = orderedIds
    .filter((id) => {
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
    .map((id) => byId.get(id))
    .filter((task): task is ImplementationTask => Boolean(task))
  const visibleIds = new Set(getVisibleTasks(workspace).map((task) => task.id))
  const visibleOrdered = ordered.filter((task) => visibleIds.has(task.id))
  const groups = [...new Set(visibleOrdered.map((task) => task.groupId))]

  if (groups.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-[13px] text-foreground-secondary">
        {workspace.search || Object.values(workspace.filters).some(Boolean)
          ? 'No tasks match the current search and filters.'
          : 'No tasks in this plan yet.'}
      </div>
    )
  }

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-auto px-3 py-3 lg:px-5">
      <div className="mb-3 flex items-center gap-2 text-[11px] text-foreground-muted">
        <span>
          {order.hasCycle ? 'Dependency repair required' : 'Recommended implementation order'}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {visibleOrdered.length} of {workspace.tasks.length} tasks
        </span>
      </div>
      <div className="flex flex-col gap-5">
        {groups.map((groupId) => {
          const groupTasks = visibleOrdered.filter((task) => task.groupId === groupId)
          return (
            <section key={groupId} aria-label={getGroupLabel(groupId)}>
              <div className="mb-1.5 flex items-center justify-between px-1">
                <h2 className="text-[12px] font-medium text-foreground-secondary">
                  {getGroupLabel(groupId)}
                </h2>
                <span className="text-[10px] tabular-nums text-foreground-muted">
                  {groupTasks.length}
                </span>
              </div>
              <div className="divide-y divide-border-subtle border-y border-border-subtle">
                {groupTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    selected={workspace.selectedTaskId === task.id}
                    onSelect={() => selectTask(task.id)}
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

function TaskRow({
  task,
  selected,
  onSelect,
}: {
  task: ImplementationTask
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'grid min-h-11 w-full min-w-0 grid-cols-[20px_30px_minmax(0,1fr)_auto] items-center gap-2 px-2 text-left text-[12px] transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent sm:grid-cols-[24px_38px_minmax(0,1fr)_auto_auto] sm:gap-3',
        selected && 'bg-surface-selected',
      )}
    >
      <TaskPriorityIndicator priority={task.priority} />
      <span className="font-mono text-[10px] text-foreground-muted">{task.displayId}</span>
      <span className="min-w-0 truncate font-medium text-foreground">{task.title}</span>
      {task.reviewState.required ? (
        <span className="hidden text-[10px] text-warning-text sm:inline">Needs review</span>
      ) : null}
      <span className="whitespace-nowrap text-[10px] text-foreground-secondary">{task.status}</span>
    </button>
  )
}
