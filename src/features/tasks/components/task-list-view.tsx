import { useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ImplementationTask, TaskImplementationStatus, TaskPhase } from '@/schemas/task'
import { setTaskStatus } from '../domain/task-commands'
import {
  buildTaskListGroups,
  getTaskSelectionState,
  type TaskListGroup,
} from '../domain/task-list-groups'
import {
  getActivePhaseId,
  getTaskPhases,
  getTaskStatusLabel,
  getTasksByPhase,
  resolveTaskPhase,
} from '../domain/task-selectors'
import { computeRecommendedOrder } from '../domain/topological-order'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskPriorityIndicator } from './task-priority-indicator'

const STATUS_OPTIONS: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

export function TaskListView({
  hierarchyNodes = [],
}: {
  hierarchyNodes?: readonly FeatureHierarchyNode[]
}) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const phaseId = useTaskWorkspaceStore((state) => state.phaseId)
  const selectedTaskIds = useTaskWorkspaceStore((state) => state.selectedTaskIds)
  const toggleTaskSelected = useTaskWorkspaceStore((state) => state.toggleTaskSelected)
  const setTasksSelected = useTaskWorkspaceStore((state) => state.setTasksSelected)
  const clearTaskSelection = useTaskWorkspaceStore((state) => state.clearTaskSelection)
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set())

  const tasks = workspace?.tasks
  const order = useMemo(
    () =>
      tasks ? computeRecommendedOrder(tasks) : { taskIds: [], hasCycle: false, unresolvedIds: [] },
    [tasks],
  )

  const phases = useMemo(() => (workspace ? getTaskPhases(workspace) : []), [workspace])
  const activePhaseId = getActivePhaseId(phases, phaseId)

  const scopedTasks = useMemo(() => {
    if (!workspace) return []
    const byId = new Map(workspace.tasks.map((task) => [task.id, task]))
    const seen = new Set<string>()
    const ordered = [...order.taskIds, ...order.unresolvedIds]
      .filter((id) => {
        if (seen.has(id)) return false
        seen.add(id)
        return true
      })
      .map((id) => byId.get(id))
      .filter((task): task is ImplementationTask => Boolean(task))
    return getTasksByPhase(ordered, phases, activePhaseId)
  }, [workspace, order, phases, activePhaseId])

  const groups = useMemo(
    () => buildTaskListGroups(scopedTasks, hierarchyNodes),
    [scopedTasks, hierarchyNodes],
  )

  if (!workspace) {
    return null
  }

  const scopedIds = scopedTasks.map((task) => task.id)
  const headerSelection = getTaskSelectionState(selectedTaskIds, scopedIds)
  const selectedInScope = scopedIds.filter((id) => selectedTaskIds.includes(id)).length

  const toggleGroup = (key: string) => {
    setCollapsedGroups((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  if (scopedTasks.length === 0) {
    return (
      <EmptyState
        size={workspace.tasks.length === 0 ? 'full' : 'compact'}
        className="min-h-0 flex-1 px-6"
        title={
          workspace.tasks.length === 0
            ? 'No tasks in this plan yet.'
            : 'No tasks in this phase yet.'
        }
      />
    )
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {order.hasCycle || selectedInScope > 0 ? (
        <div className="shrink-0 px-3 pt-3 lg:px-5">
          <div className="flex flex-col gap-2">
            {order.hasCycle ? (
              <p className="text-[12px] text-warning-text" role="status">
                Dependency repair required — recommended order is unavailable.
              </p>
            ) : null}
            {selectedInScope > 0 ? (
              <div className="flex items-center gap-3 text-[12px] text-foreground-secondary">
                <span>{selectedInScope} selected</span>
                <button
                  type="button"
                  onClick={clearTaskSelection}
                  className="font-medium text-foreground hover:text-accent-text focus-visible:outline-2 focus-visible:outline-accent"
                >
                  Deselect all
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="task-list-scroll min-h-0 min-w-0 flex-1 overflow-auto px-3 pb-3 lg:px-5">
        <div className="min-w-[680px]">
          <table className="w-full border-collapse border-spacing-0 text-left">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="sticky top-0 z-10 w-10 bg-surface px-3 py-2.5">
                  <Checkbox
                    aria-label="Select all tasks"
                    checked={headerSelection === 'all'}
                    indeterminate={headerSelection === 'some'}
                    onCheckedChange={(checked) => setTasksSelected(scopedIds, checked)}
                  />
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 bg-surface px-3 py-2.5 text-[13px] font-medium text-foreground-secondary"
                >
                  Task
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 hidden w-[140px] bg-surface px-3 py-2.5 text-[13px] font-medium text-foreground-secondary md:table-cell"
                >
                  Phase
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 w-[168px] bg-surface px-3 py-2.5 text-[13px] font-medium text-foreground-secondary"
                >
                  Status
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-10 w-[168px] bg-surface px-3 py-2.5 text-[13px] font-medium text-foreground-secondary"
                >
                  Priority
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <TaskGroupRows
                  key={group.key}
                  group={group}
                  collapsed={collapsedGroups.has(group.key)}
                  phases={phases}
                  selectedTaskIds={selectedTaskIds}
                  onToggleGroup={() => toggleGroup(group.key)}
                  onToggleTask={toggleTaskSelected}
                  onSetGroupSelected={(selected) =>
                    setTasksSelected(
                      group.tasks.map((task) => task.id),
                      selected,
                    )
                  }
                  onOpenTask={selectTask}
                  onChangeStatus={(task, status) =>
                    runCommand('Update task status', (current) =>
                      setTaskStatus(current, task.id, status),
                    )
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function TaskGroupRows({
  group,
  collapsed,
  phases,
  selectedTaskIds,
  onToggleGroup,
  onToggleTask,
  onSetGroupSelected,
  onOpenTask,
  onChangeStatus,
}: {
  group: TaskListGroup
  collapsed: boolean
  phases: readonly TaskPhase[]
  selectedTaskIds: readonly string[]
  onToggleGroup: () => void
  onToggleTask: (taskId: string) => void
  onSetGroupSelected: (selected: boolean) => void
  onOpenTask: (taskId: string) => void
  onChangeStatus: (task: ImplementationTask, status: TaskImplementationStatus) => void
}) {
  const groupIds = group.tasks.map((task) => task.id)
  const selection = getTaskSelectionState(selectedTaskIds, groupIds)
  const Chevron = collapsed ? ChevronRight : ChevronDown

  return (
    <>
      <tr
        className="cursor-pointer bg-surface-hover/60 hover:bg-surface-hover"
        onClick={onToggleGroup}
      >
        <td colSpan={5} className="px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <span onClick={(event) => event.stopPropagation()}>
              <Checkbox
                aria-label={`Select all tasks in ${group.title}`}
                checked={selection === 'all'}
                indeterminate={selection === 'some'}
                onCheckedChange={(checked) => onSetGroupSelected(checked)}
              />
            </span>
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${group.title}`}
              onClick={(event) => {
                event.stopPropagation()
                onToggleGroup()
              }}
              className="inline-flex size-6 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-selected hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Chevron className="size-4" aria-hidden="true" />
            </button>
            <span className="text-[15px] leading-5 font-semibold text-foreground">
              {group.title}
            </span>
            <span className="ml-auto text-[12px] leading-4 font-normal text-foreground-muted">
              {group.doneCount}/{group.totalCount} done
            </span>
          </div>
        </td>
      </tr>
      {collapsed
        ? null
        : group.tasks.map((task) => {
            const selected = selectedTaskIds.includes(task.id)
            const phase = resolveTaskPhase(task, phases)
            return (
              <tr
                key={task.id}
                className={cn(
                  'border-b border-border-subtle transition-colors hover:bg-surface-hover',
                  selected && 'bg-surface-selected',
                )}
              >
                <td className="px-3 py-3.5 align-middle">
                  <Checkbox
                    aria-label={`Select ${task.title}`}
                    checked={selected}
                    onCheckedChange={() => onToggleTask(task.id)}
                  />
                </td>
                <td className="px-3 py-3.5 align-middle">
                  <button
                    type="button"
                    onClick={() => onOpenTask(task.id)}
                    className="text-left text-[14px] leading-5 font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    {task.title}
                  </button>
                </td>
                <td className="hidden px-3 py-3.5 align-middle text-[13px] text-foreground-secondary md:table-cell">
                  {phase?.title ?? ''}
                </td>
                <td className="px-3 py-3.5 align-middle">
                  <TaskStatusMenu task={task} onChange={(status) => onChangeStatus(task, status)} />
                </td>
                <td className="px-3 py-3.5 align-middle">
                  <TaskPriorityIndicator priority={task.priority} showLabel />
                </td>
              </tr>
            )
          })}
    </>
  )
}

function TaskStatusMenu({
  task,
  onChange,
}: {
  task: ImplementationTask
  onChange: (status: TaskImplementationStatus) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Status for ${task.title}: ${getTaskStatusLabel(task.status)}`}
        className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2.5 text-[13px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
      >
        {getTaskStatusLabel(task.status)}
        <ChevronDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {STATUS_OPTIONS.map((status) => (
          <DropdownMenuItem key={status} onClick={() => onChange(status)}>
            {status === task.status ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <span className="inline-block size-3.5" aria-hidden="true" />
            )}
            {getTaskStatusLabel(status)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
