import type {
  ImplementationStatusCounts,
  ImplementationTask,
  TaskImplementationStatus,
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

export function getVisibleTasks(state: TaskWorkspaceState): ImplementationTask[] {
  const query = state.search.trim().toLowerCase()
  const byId = new Map(state.tasks.map((task) => [task.id, task]))
  return state.tasks.filter((task) => {
    if (state.filters.status && task.status !== state.filters.status) {
      return false
    }
    if (state.filters.priority && (task.priority ?? 'medium') !== state.filters.priority) {
      return false
    }
    if (state.filters.groupId && task.groupId !== state.filters.groupId) {
      return false
    }
    if (state.filters.needsReview && !task.reviewState.required) {
      return false
    }
    if (
      state.filters.unfinishedPrerequisites &&
      getUnfinishedPrerequisiteIds(state.tasks, task.id).length === 0
    ) {
      return false
    }
    if (!query) {
      return true
    }
    const haystack = [
      task.displayId,
      task.title,
      task.description,
      task.groupId,
      getGroupLabel(task.groupId),
      ...task.featureIds,
      ...task.implementationScope,
      ...task.verificationRequirements,
      ...task.sourceRequirementIds,
      ...task.sourceCriterionIds,
      ...task.prerequisiteTaskIds.map((id) => byId.get(id)?.displayId ?? id),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(query)
  })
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

export function getGroupOptions(tasks: readonly ImplementationTask[]): string[] {
  return [...new Set(tasks.map((task) => task.groupId))].sort((a, b) => a.localeCompare(b))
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
