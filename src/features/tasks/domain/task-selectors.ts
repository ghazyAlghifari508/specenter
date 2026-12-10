import type {
  ImplementationStatusCounts,
  ImplementationTask,
  TaskImplementationStatus,
  TaskPhase,
  TaskPriority,
  TaskWorkspaceState,
} from '@/schemas/task'
import { computeImplementationProgress, getStatusCounts } from './implementation-progress'
import { computeRecommendedOrder } from './topological-order'

const TASK_STATUSES: readonly TaskImplementationStatus[] = [
  'To do',
  'In progress',
  'In review',
  'Done',
]

/** Recommended order with cyclic leftovers appended deterministically. */
export function getRecommendedOrder(tasks: readonly ImplementationTask[]): ImplementationTask[] {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const order = computeRecommendedOrder(tasks)
  return [...order.taskIds, ...order.unresolvedIds].map((id) => byId.get(id)!)
}

export function getUnfinishedPrerequisiteIds(
  tasks: readonly ImplementationTask[],
  taskId: string,
): string[] {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const task = byId.get(taskId)
  if (!task) {
    return []
  }
  return task.prerequisiteTaskIds.filter((id) => byId.has(id) && byId.get(id)!.status !== 'Done')
}

export interface DependencyWarningInfo {
  taskId: string
  prerequisiteIds: string[]
}

export function getDependencyWarnings(
  tasks: readonly ImplementationTask[],
): DependencyWarningInfo[] {
  return tasks
    .map((task) => ({
      taskId: task.id,
      prerequisiteIds: getUnfinishedPrerequisiteIds(tasks, task.id),
    }))
    .filter((warning) => warning.prerequisiteIds.length > 0)
}

/** Excludes the task itself and any descendant that would create a cycle. */
export function getPrerequisiteOptions(
  state: TaskWorkspaceState,
  taskId: string,
): ImplementationTask[] {
  const descendants = new Set<string>([taskId])
  let changed = true
  while (changed) {
    changed = false
    for (const task of state.tasks) {
      if (!descendants.has(task.id) && task.prerequisiteTaskIds.some((id) => descendants.has(id))) {
        descendants.add(task.id)
        changed = true
      }
    }
  }
  return state.tasks.filter((task) => !descendants.has(task.id))
}

export type TaskKanbanGroupBy = 'status' | 'priority'

export interface TaskKanbanGroup {
  id: string
  label: string
  tasks: ImplementationTask[]
}

/** Builds a unique view over canonical tasks, repairing stale ordering entries in presentation only. */
export function getKanbanGroups(
  tasks: readonly ImplementationTask[],
  kanbanOrder: TaskWorkspaceState['kanbanOrder'],
  groupBy: TaskKanbanGroupBy,
): TaskKanbanGroup[] {
  const taskById = new Map(tasks.map((task) => [task.id, task]))
  const seen = new Set<string>()
  const addOnce = (group: ImplementationTask[], task: ImplementationTask) => {
    if (seen.has(task.id)) return
    seen.add(task.id)
    group.push(task)
  }

  if (groupBy === 'priority') {
    const groups = [
      { id: 'high', label: 'High', tasks: [] as ImplementationTask[] },
      { id: 'medium', label: 'Medium', tasks: [] as ImplementationTask[] },
      { id: 'low', label: 'Low', tasks: [] as ImplementationTask[] },
    ]
    const groupById = new Map(groups.map((group) => [group.id, group]))
    for (const task of [...tasks].sort((a, b) => a.order - b.order)) {
      const group = groupById.get(task.priority ?? 'medium')
      if (group) addOnce(group.tasks, task)
    }
    return groups
  }

  return TASK_STATUSES.map((status) => {
    const group: ImplementationTask[] = []
    for (const id of kanbanOrder[status] ?? []) {
      const task = taskById.get(id)
      if (task?.status === status) addOnce(group, task)
    }
    for (const task of [...tasks].sort((a, b) => a.order - b.order)) {
      if (task.status === status) addOnce(group, task)
    }
    return { id: status, label: status, tasks: group }
  })
}

/** Progress is derived exclusively from implementation statuses. */
export function getProgressSummary(tasks: readonly ImplementationTask[]): {
  total: number
  done: number
  percent: number
  needsReview: number
  active: number
  columns: ImplementationStatusCounts
} {
  const progress = computeImplementationProgress(tasks)
  return {
    total: progress.total,
    done: progress.done,
    percent: progress.percent,
    needsReview: progress.needsReview,
    active: progress.inProgress + progress.inReview,
    columns: getStatusCounts(tasks),
  }
}

export function getGroupLabel(groupId: string): string {
  const known: Record<string, string> = {
    foundation: 'Foundation',
    'core-services': 'Core services',
    features: 'Product features',
    verification: 'Verification',
  }
  return (
    known[groupId] ?? groupId.replace(/[-_]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
  )
}

export function getStatusTone(status: ImplementationTask['status']): string {
  const tones: Record<ImplementationTask['status'], string> = {
    'To do': 'neutral',
    'In progress': 'accent',
    'In review': 'warning',
    Done: 'success',
  }
  return tones[status] ?? TASK_STATUSES[0]!
}

const CANONICAL_GROUP_PHASE_ORDER = ['foundation', 'core-services', 'product-features', 'verification']

/** Legacy derivation (R38.17 §35): phases from groupId when none are stored. */
export function deriveTaskPhases(tasks: readonly ImplementationTask[]): TaskPhase[] {
  const present = [...new Set(tasks.map((task) => task.groupId))]
  const ordered = [
    ...CANONICAL_GROUP_PHASE_ORDER.filter((groupId) => present.includes(groupId)),
    ...present
      .filter((groupId) => !CANONICAL_GROUP_PHASE_ORDER.includes(groupId))
      .sort((a, b) => a.localeCompare(b)),
  ]
  return ordered.map((groupId, index) => ({
    id: `phase-${groupId}`,
    order: index + 1,
    title: getGroupLabel(groupId),
  }))
}

/** Stored phases win when they cover every referenced phaseId; otherwise derive. */
export function getTaskPhases(
  state: Pick<TaskWorkspaceState, 'phases' | 'tasks'>,
): TaskPhase[] {
  const stored = state.phases ?? []
  const storedIds = new Set(stored.map((phase) => phase.id))
  const covered = state.tasks.every((task) => !task.phaseId || storedIds.has(task.phaseId))
  return stored.length > 0 && covered ? stored : deriveTaskPhases(state.tasks)
}

export function resolveTaskPhase(
  task: ImplementationTask,
  phases: readonly TaskPhase[],
): TaskPhase | undefined {
  if (task.phaseId) {
    const byId = phases.find((phase) => phase.id === task.phaseId)
    if (byId) {
      return byId
    }
  }
  return phases.find((phase) => phase.id === `phase-${task.groupId}`) ?? deriveTaskPhases([task])[0]
}

export function getTaskPriorityLabel(priority: TaskPriority): string {
  const labels: Record<TaskPriority, string> = {
    high: 'Critical',
    medium: 'Important',
    low: 'Supporting',
  }
  return labels[priority]
}

/** Primary owner: first subfeature, else first feature, else project-level. */
export function getTaskPrimaryOwnerId(task: ImplementationTask): string | null {
  return task.subfeatureIds?.[0] ?? task.featureIds[0] ?? null
}

export function getTasksByFeature(
  tasks: readonly ImplementationTask[],
  featureId: string,
): ImplementationTask[] {
  return tasks.filter((task) => task.featureIds.includes(featureId))
}

export function getTasksBySubfeature(
  tasks: readonly ImplementationTask[],
  subfeatureId: string,
): ImplementationTask[] {
  return tasks.filter((task) => (task.subfeatureIds ?? []).includes(subfeatureId))
}

/** Foundation and verification tasks have no feature owner (R38.17 §14). */
export function getProjectLevelTasks(
  tasks: readonly ImplementationTask[],
): ImplementationTask[] {
  return tasks.filter((task) => getTaskPrimaryOwnerId(task) === null)
}

/** Counts each task once, under its primary owner only (R38.17 §12). */
export function getOwnerTaskCounts(
  tasks: readonly ImplementationTask[],
  ownerId: string,
): { total: number; done: number } {
  let total = 0
  let done = 0
  for (const task of tasks) {
    if (getTaskPrimaryOwnerId(task) !== ownerId) {
      continue
    }
    total += 1
    if (task.status === 'Done') {
      done += 1
    }
  }
  return { total, done }
}

/** Effective phase scope: a remembered id that no longer resolves means all phases. */
export function getActivePhaseId(
  phases: readonly TaskPhase[],
  phaseId: string | null,
): string | null {
  return phaseId && phases.some((phase) => phase.id === phaseId) ? phaseId : null
}

/** Presentation scope shared by List and Kanban; canonical tasks are never changed. */
export function getTasksByPhase(
  tasks: readonly ImplementationTask[],
  phases: readonly TaskPhase[],
  phaseId: string | null,
): ImplementationTask[] {
  if (!phaseId) {
    return [...tasks]
  }
  return tasks.filter((task) => resolveTaskPhase(task, phases)?.id === phaseId)
}

/** Display label only; the canonical status value stays `To do`. */
export function getTaskStatusLabel(status: ImplementationTask['status']): string {
  return status === 'To do' ? 'Not started' : status
}
