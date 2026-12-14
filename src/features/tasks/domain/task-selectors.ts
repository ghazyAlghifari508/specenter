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

export interface TaskKanbanGroup {
  id: string
  status: TaskImplementationStatus
  label: string
  tasks: ImplementationTask[]
}

/**
 * Builds the status columns over canonical tasks, repairing stale ordering
 * entries in presentation only. Kanban grouping is always by canonical
 * execution status (R38.20 §6); the `kanbanOrder` artifact field is consumed
 * read-only here and maintained by task commands.
 */
export function getKanbanGroups(
  tasks: readonly ImplementationTask[],
  kanbanOrder: TaskWorkspaceState['kanbanOrder'],
): TaskKanbanGroup[] {
  const taskById = new Map(tasks.map((task) => [task.id, task]))
  const seen = new Set<string>()
  const addOnce = (group: ImplementationTask[], task: ImplementationTask) => {
    if (seen.has(task.id)) return
    seen.add(task.id)
    group.push(task)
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
    return { id: status, status, label: status, tasks: group }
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

const CANONICAL_GROUP_PHASE_ORDER = [
  'foundation',
  'core-services',
  'product-features',
  'verification',
]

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

/**
 * Stored phases win when present, sorted by canonical order. Tasks whose
 * phase reference does not resolve against the stored collection (missing
 * `phaseId`, stale reference, or legacy group ownership) fall back to their
 * group-derived phase, which is appended to the collection — so every task
 * resolves to a phase that is actually represented, exactly once (R39.1 §7).
 */
export function getTaskPhases(state: Pick<TaskWorkspaceState, 'phases' | 'tasks'>): TaskPhase[] {
  const stored = [...(state.phases ?? [])].sort(
    (a, b) => a.order - b.order || a.title.localeCompare(b.title),
  )
  if (stored.length === 0) {
    return deriveTaskPhases(state.tasks)
  }
  const byId = new Map(stored.map((phase) => [phase.id, phase]))
  const extraIds = new Set<string>()
  for (const task of state.tasks) {
    const resolved = resolveTaskPhase(task, stored)
    if (resolved && byId.has(resolved.id)) {
      continue
    }
    extraIds.add(deriveTaskPhases([task])[0]!.id)
  }
  const groupOrder = (phaseId: string) => {
    const index = CANONICAL_GROUP_PHASE_ORDER.indexOf(phaseId.replace(/^phase-/, ''))
    return index === -1 ? CANONICAL_GROUP_PHASE_ORDER.length : index
  }
  let nextOrder = stored.reduce((max, phase) => Math.max(max, phase.order), 0) + 1
  const extras = [...extraIds]
    .sort((a, b) => groupOrder(a) - groupOrder(b) || a.localeCompare(b))
    .map((id) => {
      const groupId = id.replace(/^phase-/, '')
      return { id, order: nextOrder++, title: getGroupLabel(groupId) }
    })
  return [...stored, ...extras]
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
export function getProjectLevelTasks(tasks: readonly ImplementationTask[]): ImplementationTask[] {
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

/** Presentation scope shared by Phases and Board; canonical tasks are never changed. */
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

export interface TaskPhasePrerequisite {
  phase: TaskPhase
  /** Distinct prerequisite tasks in this phase that the grouped phase needs. */
  taskCount: number
}

export interface TaskPhaseGroup {
  phase: TaskPhase
  tasks: ImplementationTask[]
  doneCount: number
  totalCount: number
  /** Cross-phase prerequisites derived from actual task dependencies (R39.1 §11). */
  prerequisitePhases: TaskPhasePrerequisite[]
}

/**
 * Groups tasks into their primary phases (R39.1 §7). Input tasks are expected
 * in recommended (dependency-aware) order; that order is preserved inside each
 * phase. Every task appears exactly once under its resolved phase. Cross-phase
 * prerequisites are resolved against the complete canonical collection, never
 * the visible/filtered subset.
 */
export function buildTaskPhaseGroups(
  orderedTasks: readonly ImplementationTask[],
  allTasks: readonly ImplementationTask[],
  phases: readonly TaskPhase[],
): TaskPhaseGroup[] {
  const phaseById = new Map(phases.map((phase) => [phase.id, phase]))
  const allById = new Map(allTasks.map((task) => [task.id, task]))
  const buckets = new Map<string, ImplementationTask[]>()
  for (const task of orderedTasks) {
    const phaseId = resolveTaskPhase(task, phases)?.id
    if (!phaseId) {
      continue
    }
    const bucket = buckets.get(phaseId) ?? []
    bucket.push(task)
    buckets.set(phaseId, bucket)
  }
  return phases
    .filter((phase) => buckets.has(phase.id))
    .map((phase) => {
      const tasks = buckets.get(phase.id)!
      const prerequisiteTaskIds = new Set<string>()
      for (const task of tasks) {
        for (const prerequisiteId of task.prerequisiteTaskIds) {
          if (allById.has(prerequisiteId)) {
            prerequisiteTaskIds.add(prerequisiteId)
          }
        }
      }
      const countsByPhase = new Map<string, number>()
      for (const prerequisiteId of prerequisiteTaskIds) {
        const prerequisitePhase = resolveTaskPhase(allById.get(prerequisiteId)!, phases)
        if (!prerequisitePhase || prerequisitePhase.id === phase.id) {
          continue
        }
        countsByPhase.set(prerequisitePhase.id, (countsByPhase.get(prerequisitePhase.id) ?? 0) + 1)
      }
      const prerequisitePhases = [...countsByPhase.entries()]
        .flatMap(([phaseId, taskCount]) => {
          const prerequisitePhase = phaseById.get(phaseId)
          return prerequisitePhase ? [{ phase: prerequisitePhase, taskCount }] : []
        })
        .sort((a, b) => a.phase.order - b.phase.order || a.phase.title.localeCompare(b.phase.title))
      return {
        phase,
        tasks,
        doneCount: tasks.filter((task) => task.status === 'Done').length,
        totalCount: tasks.length,
        prerequisitePhases,
      }
    })
}

/** Display label only; the canonical status value stays `To do`. */
export function getTaskStatusLabel(status: ImplementationTask['status']): string {
  return status === 'To do' ? 'Not started' : status
}
