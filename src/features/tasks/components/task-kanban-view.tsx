import { useMemo } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/cn'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ImplementationTask, TaskPhase } from '@/schemas/task'
import { getTaskOwnerTitle, getTaskSelectionState } from '../domain/task-list-groups'
import {
  getActivePhaseId,
  getKanbanGroups,
  getTaskPhases,
  getTaskStatusLabel,
  getTasksByPhase,
  resolveTaskPhase,
  type TaskKanbanGroup,
} from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskPriorityIndicator } from './task-priority-indicator'
import { TaskStatusIndicator } from './task-status-indicator'

/**
 * Status-based Kanban over the canonical task artifact (R38.20). Columns are
 * always the canonical execution statuses; phase scoping and multi-selection
 * are the shared presentation state from R38.19, and card clicks open the
 * shared Task Detail inspector. No drag interaction is advertised: Kanban has
 * no existing drag-and-drop implementation to preserve.
 */
export function TaskKanbanView({
  hierarchyNodes = [],
}: {
  hierarchyNodes?: readonly FeatureHierarchyNode[]
}) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const phaseId = useTaskWorkspaceStore((state) => state.phaseId)
  const selectedTaskIds = useTaskWorkspaceStore((state) => state.selectedTaskIds)
  const toggleTaskSelected = useTaskWorkspaceStore((state) => state.toggleTaskSelected)
  const setTasksSelected = useTaskWorkspaceStore((state) => state.setTasksSelected)

  const phases = useMemo(() => (workspace ? getTaskPhases(workspace) : []), [workspace])
  const scopedTasks = useMemo(() => {
    if (!workspace) return []
    return getTasksByPhase(
      workspace.tasks,
      phases,
      getActivePhaseId(phases, phaseId),
    )
  }, [workspace, phases, phaseId])

  const groups = useMemo(
    () => (workspace ? getKanbanGroups(scopedTasks, workspace.kanbanOrder) : []),
    [workspace, scopedTasks],
  )

  if (!workspace) return null

  const scopedIds = scopedTasks.map((task) => task.id)
  const selectedInScope = scopedIds.filter((id) => selectedTaskIds.includes(id)).length

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3 py-3 lg:px-5">
      <div className="mb-2 flex h-7 shrink-0 items-center justify-end gap-3 text-[12px] text-foreground-secondary">
        {selectedInScope > 0 ? (
          <>
            <span>{selectedInScope} selected</span>
            <button
              type="button"
              onClick={() => setTasksSelected(scopedIds, false)}
              className="font-medium text-foreground hover:text-accent-text focus-visible:outline-2 focus-visible:outline-accent"
            >
              Deselect all
            </button>
          </>
        ) : null}
        {scopedIds.length > 0 ? (
          <button
            type="button"
            onClick={() => setTasksSelected(scopedIds, true)}
            className="font-medium text-foreground hover:text-accent-text focus-visible:outline-2 focus-visible:outline-accent"
          >
            Select all
          </button>
        ) : null}
      </div>

      <div className="task-kanban-scroll flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden pb-1">
        {groups.map((group) => (
          <KanbanColumn
            key={group.id}
            group={group}
            phases={phases}
            hierarchyNodes={hierarchyNodes}
            selectedTaskIds={selectedTaskIds}
            inspectedTaskId={workspace.selectedTaskId}
            onOpenTask={selectTask}
            onToggleTask={toggleTaskSelected}
            onSetColumnSelected={(selected) =>
              setTasksSelected(
                group.tasks.map((task) => task.id),
                selected,
              )
            }
          />
        ))}
      </div>
    </div>
  )
}

function KanbanColumn({
  group,
  phases,
  hierarchyNodes,
  selectedTaskIds,
  inspectedTaskId,
  onOpenTask,
  onToggleTask,
  onSetColumnSelected,
}: {
  group: TaskKanbanGroup
  phases: readonly TaskPhase[]
  hierarchyNodes: readonly FeatureHierarchyNode[]
  selectedTaskIds: readonly string[]
  inspectedTaskId: string | null
  onOpenTask: (taskId: string) => void
  onToggleTask: (taskId: string) => void
  onSetColumnSelected: (selected: boolean) => void
}) {
  const displayLabel = getTaskStatusLabel(group.status)
  const columnIds = group.tasks.map((task) => task.id)
  const selection = getTaskSelectionState(selectedTaskIds, columnIds)

  return (
    <section
      aria-label={`${displayLabel} tasks`}
      className="flex min-h-0 w-[272px] min-w-[260px] shrink-0 flex-col rounded-[12px] border border-border bg-surface-hover/50 p-2.5 xl:flex-1"
    >
      <header className="flex shrink-0 items-center gap-2 px-1 pb-2.5 pt-0.5">
        <TaskStatusIndicator
          status={group.status}
          className="text-[14px] font-medium text-foreground"
        />
        <span className="ml-auto text-[13px] tabular-nums text-foreground-muted">
          {group.tasks.length}
        </span>
        {group.tasks.length > 0 ? (
          <Checkbox
            aria-label={`Select ${displayLabel} tasks`}
            checked={selection === 'all'}
            indeterminate={selection === 'some'}
            onCheckedChange={onSetColumnSelected}
          />
        ) : null}
      </header>
      <div className="task-kanban-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto">
        {group.tasks.length === 0 ? (
          <EmptyState size="inline" title="No tasks" className="px-1 pt-1" />
        ) : null}
        {group.tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            ownerTitle={getTaskOwnerTitle(task, hierarchyNodes)}
            phaseTitle={resolveTaskPhase(task, phases)?.title ?? null}
            checked={selectedTaskIds.includes(task.id)}
            inspected={inspectedTaskId === task.id}
            onOpen={() => onOpenTask(task.id)}
            onToggleSelected={() => onToggleTask(task.id)}
          />
        ))}
      </div>
    </section>
  )
}

function TaskCard({
  task,
  ownerTitle,
  phaseTitle,
  checked,
  inspected,
  onOpen,
  onToggleSelected,
}: {
  task: ImplementationTask
  ownerTitle: string
  phaseTitle: string | null
  checked: boolean
  inspected: boolean
  onOpen: () => void
  onToggleSelected: () => void
}) {
  return (
    <article
      className={cn(
        'rounded-[10px] border border-border bg-surface p-3.5 transition-colors hover:border-border-strong',
        checked && 'bg-surface-selected',
        inspected && 'border-foreground-muted',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-pressed={inspected}
        aria-label={`View task details: ${task.title}`}
        className="block w-full rounded-[4px] text-left focus-visible:outline-2 focus-visible:outline-accent"
      >
        <h3 className="line-clamp-2 text-[15px] font-medium leading-[21px] text-foreground">
          {task.title}
        </h3>
      </button>
      <div className="mt-1 flex items-center gap-2">
        <p
          className="min-w-0 truncate text-[13px] leading-[18px] text-foreground-secondary"
          title={ownerTitle}
        >
          {ownerTitle}
        </p>
        {task.reviewState.required ? (
          <span className="shrink-0 text-[11px] text-warning-text">Needs review</span>
        ) : null}
      </div>
      <div className="mt-3 flex items-center gap-2.5">
        <TaskStatusIndicator
          status={task.status}
          className="text-[12px] font-medium text-foreground-secondary"
        />
        {phaseTitle ? (
          <span className="min-w-0 truncate text-[12px] text-foreground-muted">{phaseTitle}</span>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <TaskPriorityIndicator priority={task.priority} />
          <Checkbox
            aria-label={`Select ${task.title}`}
            checked={checked}
            onCheckedChange={onToggleSelected}
          />
        </span>
      </div>
    </article>
  )
}
