import { useMemo } from 'react'
import { Check, ChevronDown, ChevronRight, ClipboardCopy, Download, Waypoints } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import type { ImplementationTask, TaskImplementationStatus } from '@/schemas/task'
import { setTaskStatus } from '../domain/task-commands'
import { getTaskSelectionState, resolveTaskOwner } from '../domain/task-list-groups'
import {
  buildTaskPhaseGroups,
  getActivePhaseId,
  getTaskPhases,
  getTaskStatusLabel,
  type TaskPhaseGroup,
} from '../domain/task-selectors'
import { computeRecommendedOrder } from '../domain/topological-order'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskPriorityIndicator } from './task-priority-indicator'

const STATUS_OPTIONS: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

/**
 * Phase-oriented Build presentation (R39.1): canonical phases in dependency-
 * aware recommended order, with the shared selection, status and inspector
 * interactions inherited from the retired List view. Presentation only —
 * expansion and filtering never mutate the canonical artifact.
 */
export interface TaskPhasesViewProps {
  hierarchyNodes?: readonly FeatureHierarchyNode[]
  onCopyPhaseInstructions?: (phaseId: string) => void
  onExportPhase?: (phaseId: string) => void
  phaseActionsPendingId?: string | null
}

export function TaskPhasesView({
  hierarchyNodes = [],
  onCopyPhaseInstructions,
  onExportPhase,
  phaseActionsPendingId = null,
}: TaskPhasesViewProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const phaseId = useTaskWorkspaceStore((state) => state.phaseId)
  const selectedTaskIds = useTaskWorkspaceStore((state) => state.selectedTaskIds)
  const toggleTaskSelected = useTaskWorkspaceStore((state) => state.toggleTaskSelected)
  const setTasksSelected = useTaskWorkspaceStore((state) => state.setTasksSelected)
  const clearTaskSelection = useTaskWorkspaceStore((state) => state.clearTaskSelection)
  const expandedPhaseIds = useTaskWorkspaceStore((state) => state.expandedPhaseIds)
  const setExpandedPhaseIds = useTaskWorkspaceStore((state) => state.setExpandedPhaseIds)

  const tasks = workspace?.tasks
  const order = useMemo(
    () =>
      tasks ? computeRecommendedOrder(tasks) : { taskIds: [], hasCycle: false, unresolvedIds: [] },
    [tasks],
  )

  const phases = useMemo(() => (workspace ? getTaskPhases(workspace) : []), [workspace])
  const activePhaseId = getActivePhaseId(phases, phaseId)

  // Dependency order is computed over the complete canonical collection, then
  // projected into phase groups — never over only the visible subset (§10).
  const allGroups = useMemo(() => {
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
    return buildTaskPhaseGroups(ordered, workspace.tasks, phases)
  }, [workspace, order, phases])

  const groups = useMemo(
    () =>
      activePhaseId ? allGroups.filter((group) => group.phase.id === activePhaseId) : allGroups,
    [allGroups, activePhaseId],
  )

  if (!workspace) {
    return null
  }

  const visibleIds = groups.flatMap((group) => group.tasks.map((task) => task.id))
  const visibleSelection = getTaskSelectionState(selectedTaskIds, visibleIds)
  const selectedInScope = visibleIds.filter((id) => selectedTaskIds.includes(id)).length
  const firstNonEmptyPhaseId = allGroups[0]?.phase.id ?? null

  const isExpanded = (phaseId: string) => {
    // A filtered phase is always shown open so its tasks stay accessible (§9).
    if (activePhaseId && phaseId === activePhaseId) return true
    if (expandedPhaseIds === null) return phaseId === firstNonEmptyPhaseId
    return expandedPhaseIds.includes(phaseId)
  }

  const togglePhase = (phaseId: string) => {
    const current = expandedPhaseIds ?? (firstNonEmptyPhaseId ? [firstNonEmptyPhaseId] : [])
    setExpandedPhaseIds(
      current.includes(phaseId) ? current.filter((id) => id !== phaseId) : [...current, phaseId],
    )
  }

  if (workspace.tasks.length === 0) {
    return (
      <EmptyState
        size="full"
        className="min-h-0 flex-1 px-6"
        title="No tasks in this build plan yet."
      />
    )
  }
  const phasePositions = new Map(allGroups.map((group, i) => [group.phase.id, i + 1]))
  if (groups.length === 0) {
    return (
      <EmptyState
        size="compact"
        className="min-h-0 flex-1 px-6"
        title="No tasks in this phase yet."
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
      <div className="task-phases-scroll min-h-0 min-w-0 flex-1 overflow-auto px-3 pb-6 pt-4 lg:px-5">
        <div className="mx-auto w-full max-w-[880px]">
          <div className="flex items-center gap-2 pb-1">
            <Checkbox
              aria-label="Select all visible tasks"
              checked={visibleSelection === 'all'}
              indeterminate={visibleSelection === 'some'}
              onCheckedChange={(checked) => setTasksSelected(visibleIds, checked)}
            />
            <h2 className="text-[15px] font-semibold text-foreground">Build plan</h2>
            <span className="text-[12px] text-foreground-muted">
              {allGroups.length} phases · {workspace.tasks.length} implementation tasks
            </span>
          </div>
          <ol className="relative mt-2">
            {groups.map((group, index) => (
              <TaskPhaseSection
                key={group.phase.id}
                group={group}
                number={phasePositions.get(group.phase.id) ?? index + 1}
                isLast={index === groups.length - 1}
                expanded={isExpanded(group.phase.id)}
                hierarchyNodes={hierarchyNodes}
                selectedTaskIds={selectedTaskIds}
                inspectedTaskId={workspace.selectedTaskId}
                onToggle={() => togglePhase(group.phase.id)}
                onToggleTask={toggleTaskSelected}
                onSetPhaseSelected={(selected) =>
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
                onCopyPhaseInstructions={onCopyPhaseInstructions}
                onExportPhase={onExportPhase}
                actionsPending={phaseActionsPendingId === group.phase.id}
              />
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

function TaskPhaseSection({
  group,
  number,
  isLast,
  expanded,
  hierarchyNodes,
  selectedTaskIds,
  inspectedTaskId,
  onToggle,
  onToggleTask,
  onSetPhaseSelected,
  onOpenTask,
  onChangeStatus,
  onCopyPhaseInstructions,
  onExportPhase,
  actionsPending = false,
}: {
  group: TaskPhaseGroup
  number: number
  isLast: boolean
  expanded: boolean
  hierarchyNodes: readonly FeatureHierarchyNode[]
  selectedTaskIds: readonly string[]
  inspectedTaskId: string | null
  onToggle: () => void
  onToggleTask: (taskId: string) => void
  onSetPhaseSelected: (selected: boolean) => void
  onOpenTask: (taskId: string) => void
  onChangeStatus: (task: ImplementationTask, status: TaskImplementationStatus) => void
  onCopyPhaseInstructions?: (phaseId: string) => void
  onExportPhase?: (phaseId: string) => void
  actionsPending?: boolean
}) {
  const Chevron = expanded ? ChevronDown : ChevronRight
  const phase = group.phase
  const selection = getTaskSelectionState(
    selectedTaskIds,
    group.tasks.map((task) => task.id),
  )
  const regionId = `phase-tasks-${phase.id}`
  const titleId = `phase-title-${phase.id}`

  return (
    <li className="relative pb-6 last:pb-0">
      {!isLast ? (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-[13px] top-8 w-px bg-border-subtle"
        />
      ) : null}
      <div className="relative flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-[27px] shrink-0 items-center justify-center rounded-full border border-border bg-surface text-[11px] font-semibold tabular-nums text-foreground-secondary"
        >
          {String(number).padStart(2, '0')}
        </span>
        <Checkbox
          aria-label={`Select all tasks in ${phase.title}`}
          checked={selection === 'all'}
          indeterminate={selection === 'some'}
          onCheckedChange={onSetPhaseSelected}
          className="mt-1.5 shrink-0"
        />
        <button
          type="button"
          id={titleId}
          aria-expanded={expanded}
          aria-controls={regionId}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${phase.title}`}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-start gap-2 rounded-[6px] text-left focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-5 text-foreground">
              {phase.title}
            </span>
            {phase.description ? (
              <span className="mt-0.5 block text-[12.5px] leading-[18px] text-foreground-secondary">
                {phase.description}
              </span>
            ) : null}
            {group.prerequisitePhases.length > 0 ? (
              <span className="mt-1 flex flex-wrap items-center gap-1 text-[12px] text-foreground-muted">
                <Waypoints className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Prerequisites from:{' '}
                  {group.prerequisitePhases
                    .map(
                      (entry) =>
                        `${entry.phase.title} · ${entry.taskCount} task${entry.taskCount === 1 ? '' : 's'}`,
                    )
                    .join(' · ')}
                </span>
              </span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-1 pt-0.5 text-[12px] tabular-nums text-foreground-muted">
            {group.doneCount}/{group.totalCount}
            <Chevron className="size-4" aria-hidden="true" />
          </span>
        </button>
      </div>
      {expanded ? (
        <div
          id={regionId}
          role="region"
          aria-labelledby={titleId}
          className="ml-[62px] mt-2.5 overflow-hidden rounded-[8px] border border-border bg-surface"
        >
          {group.tasks.map((task) => (
            <TaskPhaseRow
              key={task.id}
              task={task}
              ownerTitle={ownerLabel(task, hierarchyNodes)}
              selected={selectedTaskIds.includes(task.id)}
              inspected={inspectedTaskId === task.id}
              onToggleSelected={() => onToggleTask(task.id)}
              onOpen={() => onOpenTask(task.id)}
              onChangeStatus={(status) => onChangeStatus(task, status)}
            />
          ))}
          {onCopyPhaseInstructions || onExportPhase ? (
            <div
              className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-3 py-2"
              aria-busy={actionsPending}
            >
              {onCopyPhaseInstructions ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={actionsPending}
                  aria-label={`Copy instructions for ${phase.title}`}
                  onClick={() => onCopyPhaseInstructions(phase.id)}
                >
                  <ClipboardCopy className="size-3.5" aria-hidden="true" />
                  Copy instructions
                </Button>
              ) : null}
              {onExportPhase ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={actionsPending}
                  aria-label={`Export phase ${phase.title} as ZIP`}
                  onClick={() => onExportPhase(phase.id)}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Export phase
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

function ownerLabel(
  task: ImplementationTask,
  hierarchyNodes: readonly FeatureHierarchyNode[],
): string | null {
  const owner = resolveTaskOwner(task, hierarchyNodes)
  return owner.isProjectLevel ? null : owner.ownerTitle
}

function TaskPhaseRow({
  task,
  ownerTitle,
  selected,
  inspected,
  onToggleSelected,
  onOpen,
  onChangeStatus,
}: {
  task: ImplementationTask
  ownerTitle: string | null
  selected: boolean
  inspected: boolean
  onToggleSelected: () => void
  onOpen: () => void
  onChangeStatus: (status: TaskImplementationStatus) => void
}) {
  return (
    <div
      className={cn(
        'flex min-h-[44px] items-center gap-2.5 border-b border-border-subtle px-3 py-1.5 transition-colors last:border-b-0 hover:bg-surface-hover',
        selected && 'bg-surface-selected',
        inspected && 'bg-surface-selected',
      )}
    >
      <Checkbox
        aria-label={`Select ${task.title}`}
        checked={selected}
        onCheckedChange={onToggleSelected}
      />
      <span className="hidden w-[52px] shrink-0 text-[12px] tabular-nums text-foreground-muted sm:block">
        {task.displayId}
      </span>
      <button
        type="button"
        onClick={onOpen}
        aria-current={inspected ? 'true' : undefined}
        className="min-w-0 flex-1 truncate text-left text-[13.5px] font-medium leading-5 text-foreground transition-colors hover:text-accent-text focus-visible:outline-2 focus-visible:outline-accent"
        title={task.title}
      >
        {task.title}
      </button>
      {task.reviewState.required ? (
        <span className="shrink-0 text-[11px] text-warning-text">Needs review</span>
      ) : null}
      {ownerTitle ? (
        <span className="hidden max-w-[160px] shrink-0 truncate text-[12px] text-foreground-muted lg:block">
          {ownerTitle}
        </span>
      ) : null}
      <span className="hidden shrink-0 md:block">
        <TaskPriorityIndicator priority={task.priority} showLabel />
      </span>
      <span className="shrink-0 md:hidden">
        <TaskPriorityIndicator priority={task.priority} />
      </span>
      <TaskStatusMenu task={task} onChange={onChangeStatus} />
    </div>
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
      <DropdownMenuContent align="end">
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
