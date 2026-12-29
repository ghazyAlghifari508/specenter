import { z } from 'zod'
import {
  TaskImplementationStatusSchema,
  TaskViewIdSchema,
  TaskViewportSchema,
  type ImplementationTask,
  type TaskWorkspaceState,
} from '@/schemas/task'
import { initializeTaskWorkspace, setTaskStatus } from '../task-commands'
import type { BuildProvisionalDocument } from './provisional-plan'

/**
 * What the user changed on a plan that is still being generated. It is kept
 * apart from the generated draft, so a later snapshot can never overwrite it,
 * and is written through the ordinary Build mutations once the plan is accepted.
 */
export const BuildDraftChangesSchema = z.object({
  statuses: z.record(
    z.string(),
    z.object({ status: TaskImplementationStatusSchema, updatedAt: z.string().min(1) }),
  ),
  activeView: TaskViewIdSchema.optional(),
  selectedTaskId: z.string().nullable().optional(),
  viewport: TaskViewportSchema.optional(),
})
export type BuildDraftChanges = z.infer<typeof BuildDraftChangesSchema>

export const EMPTY_BUILD_DRAFT_CHANGES: BuildDraftChanges = { statuses: {} }

/** Records the current state of the draft workspace; unknown tasks keep their entry. */
export function recordBuildDraftChanges(
  changes: BuildDraftChanges,
  workspace: TaskWorkspaceState,
): BuildDraftChanges {
  const statuses = { ...changes.statuses }
  for (const task of workspace.tasks) {
    if (task.status === 'To do' || !task.lastStatusUpdate) delete statuses[task.id]
    else {
      statuses[task.id] = {
        status: task.status,
        updatedAt: task.lastStatusUpdate.updatedAt,
      }
    }
  }
  return {
    statuses,
    activeView: workspace.activeView,
    selectedTaskId: workspace.selectedTaskId,
    ...(workspace.viewportInitialized ? { viewport: workspace.viewport } : {}),
  }
}

/** Status changes for the given tasks, in the order the user made them. */
export function listDraftStatusChanges(
  changes: BuildDraftChanges,
  tasks: readonly ImplementationTask[],
): Array<{ taskId: string; status: ImplementationTask['status'] }> {
  return tasks
    .flatMap((task) => {
      const change = changes.statuses[task.id]
      return change && change.status !== task.status ? [{ taskId: task.id, ...change }] : []
    })
    .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
    .map(({ taskId, status }) => ({ taskId, status }))
}

/** Applies draft changes to an accepted plan that does not contain them yet. */
export function applyBuildDraftChanges(
  accepted: TaskWorkspaceState,
  changes: BuildDraftChanges,
): TaskWorkspaceState {
  const withStatuses = listDraftStatusChanges(changes, accepted.tasks).reduce(
    (state, { taskId, status }) =>
      setTaskStatus(state, taskId, status, { source: 'manual', acknowledgeWarning: true }).state,
    accepted,
  )
  const selected = changes.selectedTaskId
  return {
    ...withStatuses,
    ...(changes.activeView ? { activeView: changes.activeView } : {}),
    ...(selected === undefined ||
    (selected !== null && !accepted.tasks.some((task) => task.id === selected))
      ? {}
      : { selectedTaskId: selected }),
    ...(changes.viewport ? { viewport: changes.viewport, viewportInitialized: true } : {}),
  }
}

function withStatus(
  task: ImplementationTask,
  previous: ImplementationTask | undefined,
  changes: BuildDraftChanges,
): ImplementationTask {
  const change = changes.statuses[task.id]
  const current = previous ?? {
    status: change?.status ?? task.status,
    lastStatusUpdate: change ? { source: 'manual' as const, updatedAt: change.updatedAt } : null,
    reviewState: task.reviewState,
  }
  if (current.status === 'To do' && !current.lastStatusUpdate) return task
  const next: ImplementationTask = {
    ...task,
    status: current.status,
    lastStatusUpdate: current.lastStatusUpdate,
    reviewState: current.reviewState,
  }
  return previous &&
    JSON.stringify({ ...previous, updatedAt: '' }) === JSON.stringify({ ...next, updatedAt: '' })
    ? previous
    : next
}

/**
 * Workspace of a plan that is not accepted yet, so the canvas and every other
 * Build view work on generated tasks before the plan is complete. Whatever the
 * user already did (`previous`, or `changes` after a reload) wins over the
 * snapshot, and a task that did not change keeps its object.
 */
export function composeDraftTaskWorkspace(input: {
  projectId: string
  document: BuildProvisionalDocument | undefined
  changes: BuildDraftChanges
  previous: TaskWorkspaceState | null
}): TaskWorkspaceState {
  const { projectId, document, changes, previous } = input
  const base =
    previous ??
    initializeTaskWorkspace(projectId, {
      operationId: `draft_${projectId}`,
      projectId,
      sourcePrdRevision: 'draft',
      sourceAcRevision: 'draft',
      sourceFeatureRevision: document?.featureRevision ?? 'draft',
      sourceStackRevision: 'draft',
      generatedAt: document?.updatedAt ?? new Date(0).toISOString(),
      tasks: [],
      phases: [],
    })
  const previousById = new Map(previous?.tasks.map((task) => [task.id, task]) ?? [])
  const composed = (document?.tasks ?? []).map((task) =>
    withStatus(task, previousById.get(task.id), changes),
  )
  const tasks =
    previous?.tasks.length === composed.length &&
    composed.every((task, index) => task === previous.tasks[index])
      ? previous.tasks
      : composed
  // New cards join the end of their column; the others keep their place.
  const orderOf = (status: ImplementationTask['status']): string[] => {
    const ids = tasks.filter((task) => task.status === status).map((task) => task.id)
    const kept = (previous?.kanbanOrder[status] ?? []).filter((id) => ids.includes(id))
    return [...kept, ...ids.filter((id) => !kept.includes(id))]
  }
  const kanbanOrder: TaskWorkspaceState['kanbanOrder'] = {
    'To do': orderOf('To do'),
    'In progress': orderOf('In progress'),
    'In review': orderOf('In review'),
    Done: orderOf('Done'),
  }
  const wantedSelection = previous ? previous.selectedTaskId : (changes.selectedTaskId ?? null)
  return {
    ...base,
    tasks,
    phases: document?.phases ?? [],
    kanbanOrder,
    activeView: previous?.activeView ?? changes.activeView ?? 'canvas',
    selectedTaskId: tasks.some((task) => task.id === wantedSelection) ? wantedSelection : null,
    ...(!previous && changes.viewport
      ? { viewport: changes.viewport, viewportInitialized: true }
      : {}),
    versions: [],
  }
}
