import type {
  ImplementationTask,
  TaskNodePosition,
  TaskVersion,
  TaskWorkspaceState,
} from '@/schemas/task'
import { type TaskHistoryKind } from './task-commands'
import { isValidDependencyGraph } from './dependency-validation'
import { getGroupLabel } from './task-selectors'

export interface TaskHistorySnapshot {
  tasks: ImplementationTask[]
  positions: Record<string, TaskNodePosition>
  planRevision: string
}

export interface TaskHistoryEntry {
  id: string
  label: string
  kind: TaskHistoryKind
  before: TaskHistorySnapshot
  after: TaskHistorySnapshot
  createdAt: string
}

export interface TaskHistoryState {
  entries: TaskHistoryEntry[]
  /** Index of the next undoable entry. */
  cursor: number
  sequence: number
}

export const MAX_TASK_HISTORY = 60

export function createEmptyTaskHistory(): TaskHistoryState {
  return { entries: [], cursor: 0, sequence: 0 }
}

export function captureTaskSnapshot(state: TaskWorkspaceState): TaskHistorySnapshot {
  return {
    tasks: state.tasks.map((task) => ({
      ...task,
      featureIds: [...task.featureIds],
      subfeatureIds: [...(task.subfeatureIds ?? [])],
      sourceRequirementIds: [...task.sourceRequirementIds],
      sourceCriterionIds: [...task.sourceCriterionIds],
      prerequisiteTaskIds: [...task.prerequisiteTaskIds],
      implementationScope: [...task.implementationScope],
      verificationRequirements: [...task.verificationRequirements],
      reviewState: { ...task.reviewState, reasons: [...task.reviewState.reasons] },
      lastStatusUpdate: task.lastStatusUpdate ? { ...task.lastStatusUpdate } : null,
    })),
    positions: Object.fromEntries(
      Object.entries(state.positions).map(([id, position]) => [id, { ...position }]),
    ),
    planRevision: state.planRevision,
  }
}

function equivalentTaskScope(left: ImplementationTask, right: ImplementationTask): boolean {
  const scope = (task: ImplementationTask) =>
    JSON.stringify({
      title: task.title,
      description: task.description,
      implementationScope: task.implementationScope,
      verificationRequirements: task.verificationRequirements,
      featureIds: [...task.featureIds].sort(),
      sourceRequirementIds: [...task.sourceRequirementIds].sort(),
      phaseId: task.phaseId ?? null,
      subfeatureIds: [...(task.subfeatureIds ?? [])].sort(),
      sourceCriterionIds: [...task.sourceCriterionIds].sort(),
      prerequisiteTaskIds: [...task.prerequisiteTaskIds].sort(),
    })
  return scope(left) === scope(right)
}

function bumpRevision(revision: string, prefix: string): string {
  const match = revision.match(new RegExp(`^${prefix}-(\\d+)$`))
  return match ? `${prefix}-${Number(match[1]) + 1}` : `${prefix}-1`
}

function clonePlanTask(task: ImplementationTask): ImplementationTask {
  return {
    ...task,
    featureIds: [...task.featureIds],
    subfeatureIds: [...(task.subfeatureIds ?? [])],
    sourceRequirementIds: [...task.sourceRequirementIds],
    sourceCriterionIds: [...task.sourceCriterionIds],
    prerequisiteTaskIds: [...task.prerequisiteTaskIds],
    implementationScope: [...task.implementationScope],
    verificationRequirements: [...task.verificationRequirements],
    reviewState: { ...task.reviewState, reasons: [...task.reviewState.reasons] },
    lastStatusUpdate: task.lastStatusUpdate ? { ...task.lastStatusUpdate } : null,
  }
}

function workspaceMatchesVersionForArchive(
  state: TaskWorkspaceState,
  version: TaskVersion,
): boolean {
  if (state.planRevision !== version.planRevision || state.tasks.length !== version.tasks.length) {
    return false
  }
  const currentById = new Map(state.tasks.map((task) => [task.id, task]))
  const tasksMatch = version.tasks.every((task) => {
    const current = currentById.get(task.id)
    return (
      current !== undefined &&
      taskPlanIdentity(current) === taskPlanIdentity(task) &&
      current.order === task.order &&
      current.status === task.status &&
      JSON.stringify(current.lastStatusUpdate) === JSON.stringify(task.lastStatusUpdate) &&
      JSON.stringify(current.reviewState) === JSON.stringify(task.reviewState)
    )
  })
  if (!tasksMatch) return false

  const positionIds = new Set([...Object.keys(state.positions), ...Object.keys(version.positions)])
  return [...positionIds].every((id) => {
    const current = state.positions[id]
    const archived = version.positions[id]
    return current?.x === archived?.x && current?.y === archived?.y
  })
}

export function getTaskRestoreProgressImpact(
  state: TaskWorkspaceState,
  version: TaskVersion,
): { resetCount: number; removedCount: number } {
  const currentById = new Map(state.tasks.map((task) => [task.id, task]))
  const restoredById = new Map(version.tasks.map((task) => [task.id, task]))
  const restoredStatusById = new Map(
    version.tasks.map((task) => {
      const current = currentById.get(task.id)
      return [
        task.id,
        current && equivalentTaskScope(current, task) ? current.status : 'To do',
      ] as const
    }),
  )
  let changed = true
  while (changed) {
    changed = false
    for (const task of version.tasks) {
      if (
        restoredStatusById.get(task.id) === 'Done' &&
        task.prerequisiteTaskIds.some((id) => restoredStatusById.get(id) !== 'Done')
      ) {
        restoredStatusById.set(task.id, 'To do')
        changed = true
      }
    }
  }
  let resetCount = 0
  let removedCount = 0

  for (const task of version.tasks) {
    const current = currentById.get(task.id)
    if (
      current &&
      (current.status === 'Done' ||
        current.status === 'In progress' ||
        current.status === 'In review') &&
      restoredStatusById.get(task.id) === 'To do'
    ) {
      resetCount += 1
    }
  }
  for (const task of state.tasks) {
    if (
      !restoredById.has(task.id) &&
      (task.status === 'Done' || task.status === 'In progress' || task.status === 'In review')
    ) {
      removedCount += 1
    }
  }
  return { resetCount, removedCount }
}

/** Creates a new task-plan revision while keeping compatible current execution progress. */
export function restoreTaskVersion(
  state: TaskWorkspaceState,
  version: TaskVersion,
  nowIso = new Date().toISOString(),
): TaskWorkspaceState | null {
  if (
    !state.versions.some((candidate) => candidate.id === version.id) ||
    version.tasks.some((task) => task.projectId !== state.projectId) ||
    !isValidDependencyGraph(version.tasks, state.projectId)
  ) {
    return null
  }

  const currentById = new Map(state.tasks.map((task) => [task.id, task]))
  let tasks = version.tasks.map((snapshotTask) => {
    const current = currentById.get(snapshotTask.id)
    const restored = clonePlanTask(snapshotTask)
    if (current && equivalentTaskScope(current, snapshotTask)) {
      return {
        ...restored,
        status: current.status,
        lastStatusUpdate: current.lastStatusUpdate ? { ...current.lastStatusUpdate } : null,
        reviewState: { ...current.reviewState, reasons: [...current.reviewState.reasons] },
        updatedAt: nowIso,
      }
    }
    return {
      ...restored,
      status: 'To do' as const,
      lastStatusUpdate: null,
      reviewState: {
        required: true,
        reasons: ['Restored task scope needs review against current implementation progress.'],
      },
      updatedAt: nowIso,
    }
  })

  const restoredIds = new Set(tasks.map((task) => task.id))
  let dependencyChanged = true
  while (dependencyChanged) {
    dependencyChanged = false
    const byId = new Map(tasks.map((task) => [task.id, task]))
    tasks = tasks.map((task) => {
      const hasIncompletePrerequisite = task.prerequisiteTaskIds.some((id) => {
        const prerequisite = byId.get(id)
        return !prerequisite || prerequisite.status !== 'Done'
      })
      if (task.status !== 'Done' || !hasIncompletePrerequisite) return task
      dependencyChanged = true
      return {
        ...task,
        status: 'To do',
        lastStatusUpdate: null,
        reviewState: {
          required: true,
          reasons: [
            ...new Set([
              ...task.reviewState.reasons,
              'A prerequisite needs validation after the task-plan restore.',
            ]),
          ],
        },
      }
    })
  }

  const kanbanOrder: TaskWorkspaceState['kanbanOrder'] = {
    'To do': [],
    'In progress': [],
    'In review': [],
    Done: [],
  }
  for (const task of tasks) {
    kanbanOrder[task.status].push(task.id)
  }

  const nextPlanRevision = bumpRevision(state.planRevision, 'plan')
  const nextProgressRevision =
    tasks.some((task) => task.status !== currentById.get(task.id)?.status) ||
    state.tasks.some((task) => !restoredIds.has(task.id))
      ? bumpRevision(state.progressRevision, 'progress')
      : state.progressRevision
  const positions: Record<string, TaskNodePosition> = {}
  for (const task of tasks) {
    const currentPosition = state.positions[task.id]
    const snapshotPosition = version.positions[task.id]
    const position = currentPosition ?? snapshotPosition
    if (position) positions[task.id] = { ...position }
  }

  const archivedCurrent = state.versions.some((candidate) =>
    workspaceMatchesVersionForArchive(state, candidate),
  )
    ? []
    : [
        {
          id: `taskver_${state.projectId}_before_restore_${Date.parse(nowIso)}`,
          label: 'Before restore',
          source: 'manual' as const,
          createdAt: nowIso,
          planRevision: state.planRevision,
          tasks: state.tasks.map(clonePlanTask),
          positions: Object.fromEntries(
            Object.entries(state.positions).map(([id, position]) => [id, { ...position }]),
          ),
        },
      ]

  return {
    ...state,
    planRevision: nextPlanRevision,
    progressRevision: nextProgressRevision,
    tasks,
    kanbanOrder,
    positions,
    selectedTaskId: null,
    proposals: state.proposals.map((proposal) =>
      proposal.status === 'ready' ? { ...proposal, status: 'outdated' } : proposal,
    ),
    versions: [
      ...state.versions,
      ...archivedCurrent,
      {
        id: `taskver_${state.projectId}_restore_${Date.parse(nowIso)}`,
        label: `Restored ${version.label}`,
        source: 'restored',
        createdAt: nowIso,
        planRevision: nextPlanRevision,
        tasks: tasks.map(clonePlanTask),
        positions: Object.fromEntries(
          Object.entries(positions).map(([id, position]) => [id, { ...position }]),
        ),
      },
    ],
    updatedAt: nowIso,
  }
}

export interface TaskPlanDiffChange {
  id: string
  kind: 'added' | 'removed' | 'modified'
  before: string[]
  after: string[]
}

export interface TaskPlanDiffSection {
  id: string
  heading: string
  changes: TaskPlanDiffChange[]
}

type TaskPlanField =
  | 'displayId'
  | 'title'
  | 'groupId'
  | 'priority'
  | 'description'
  | 'implementationScope'
  | 'verificationRequirements'
  | 'featureIds'
  | 'phaseId'
  | 'subfeatureIds'
  | 'sourceRequirementIds'
  | 'sourceCriterionIds'
  | 'prerequisiteTaskIds'

const TASK_PLAN_FIELDS: ReadonlyArray<{ field: TaskPlanField; label: string }> = [
  { field: 'displayId', label: 'Task ID' },
  { field: 'title', label: 'Title' },
  { field: 'groupId', label: 'Phase' },
  { field: 'priority', label: 'Priority' },
  { field: 'description', label: 'Objective' },
  { field: 'implementationScope', label: 'Implementation scope' },
  { field: 'verificationRequirements', label: 'Verification' },
  { field: 'featureIds', label: 'Features' },
  { field: 'phaseId', label: 'Implementation phase' },
  { field: 'subfeatureIds', label: 'Subfeatures' },
  { field: 'sourceRequirementIds', label: 'Requirements' },
  { field: 'sourceCriterionIds', label: 'Acceptance criteria' },
  { field: 'prerequisiteTaskIds', label: 'Prerequisites' },
]

function taskFieldValue(
  task: ImplementationTask,
  field: TaskPlanField,
  tasksById?: ReadonlyMap<string, ImplementationTask>,
): string {
  if (field === 'groupId') return getGroupLabel(task.groupId)
  if (field === 'prerequisiteTaskIds') {
    if (!tasksById) return [...task.prerequisiteTaskIds].sort().join(', ')
    return task.prerequisiteTaskIds
      .map((id) => {
        const prerequisite = tasksById.get(id)
        return prerequisite
          ? `${prerequisite.displayId} — ${prerequisite.title}`
          : 'Unavailable prerequisite'
      })
      .sort()
      .join(', ')
  }
  const value = task[field]
  if (!Array.isArray(value)) return String(value ?? '')
  const entries = value.map(String)
  if (
    field === 'featureIds' ||
    field === 'subfeatureIds' ||
    field === 'sourceRequirementIds' ||
    field === 'sourceCriterionIds'
  ) {
    return entries.sort().join(', ')
  }
  return entries.join('; ')
}

function taskPlanIdentity(task: ImplementationTask): string {
  return TASK_PLAN_FIELDS.map(({ field }) => {
    return `${field}=${taskFieldIdentity(task, field)}`
  }).join('\u001e')
}

function taskFieldIdentity(task: ImplementationTask, field: TaskPlanField): string {
  if (field === 'groupId') return task.groupId
  if (field === 'prerequisiteTaskIds') return [...task.prerequisiteTaskIds].sort().join(',')
  return taskFieldValue(task, field)
}

function taskSummary(
  task: ImplementationTask,
  tasksById: ReadonlyMap<string, ImplementationTask>,
): string[] {
  return TASK_PLAN_FIELDS.filter(({ field }) => field !== 'displayId' && field !== 'title')
    .map(({ field, label }) => ({ label, value: taskFieldValue(task, field, tasksById) }))
    .filter(({ value }) => value.length > 0)
    .map(({ label, value }) => `${label}: ${value}`)
}

function taskLabel(task: ImplementationTask): string {
  return `${task.displayId} — ${task.title}`
}

export function computeTaskPlanDiff(
  before: readonly ImplementationTask[],
  after: readonly ImplementationTask[],
): TaskPlanDiffSection[] {
  const beforeById = new Map(before.map((task) => [task.id, task]))
  const afterById = new Map(after.map((task) => [task.id, task]))
  const sections: TaskPlanDiffSection[] = []

  for (const task of before) {
    const current = afterById.get(task.id)
    if (!current) {
      sections.push({
        id: `task-${task.id}`,
        heading: taskLabel(task),
        changes: [
          {
            id: task.id,
            kind: 'removed',
            before: taskSummary(task, beforeById),
            after: [],
          },
        ],
      })
      continue
    }

    if (taskPlanIdentity(task) === taskPlanIdentity(current)) continue
    const changes: TaskPlanDiffChange[] = TASK_PLAN_FIELDS.flatMap(({ field, label }) => {
      if (taskFieldIdentity(task, field) === taskFieldIdentity(current, field)) return []
      const oldValue = taskFieldValue(task, field, beforeById)
      const newValue = taskFieldValue(current, field, afterById)
      return [
        {
          id: `${task.id}-${field}`,
          kind: 'modified' as const,
          before: [`${label}: ${oldValue || 'Not specified'}`],
          after: [`${label}: ${newValue || 'Not specified'}`],
        },
      ]
    })
    sections.push({ id: `task-${task.id}`, heading: taskLabel(current), changes })
  }

  for (const task of after) {
    if (beforeById.has(task.id)) continue
    sections.push({
      id: `task-${task.id}`,
      heading: taskLabel(task),
      changes: [
        {
          id: task.id,
          kind: 'added',
          before: [],
          after: taskSummary(task, afterById),
        },
      ],
    })
  }

  const commonIds = new Set([...beforeById.keys()].filter((id) => afterById.has(id)))
  const oldOrder = [...before]
    .filter((task) => commonIds.has(task.id))
    .sort((left, right) => left.order - right.order)
    .map((task) => task.id)
  const newOrder = [...after]
    .filter((task) => commonIds.has(task.id))
    .sort((left, right) => left.order - right.order)
    .map((task) => task.id)
  if (oldOrder.join('\u001f') !== newOrder.join('\u001f')) {
    const describeOrder = (
      ids: readonly string[],
      tasksById: ReadonlyMap<string, ImplementationTask>,
    ) => ids.map((id) => taskLabel(tasksById.get(id)!)).join(' → ')
    sections.push({
      id: 'implementation-order',
      heading: 'Implementation order',
      changes: [
        {
          id: 'implementation-order',
          kind: 'modified',
          before: [describeOrder(oldOrder, beforeById)],
          after: [describeOrder(newOrder, afterById)],
        },
      ],
    })
  }

  return sections
}

export function pushTaskHistory(
  history: TaskHistoryState,
  entry: Omit<TaskHistoryEntry, 'id' | 'createdAt'>,
  nowIso = new Date().toISOString(),
): TaskHistoryState {
  const sequence = history.sequence + 1
  const entries = [
    ...history.entries.slice(0, history.cursor),
    { ...entry, id: `taskhist_${sequence}`, createdAt: nowIso },
  ].slice(-MAX_TASK_HISTORY)
  return {
    entries,
    cursor: entries.length,
    sequence,
  }
}

function reconcileSnapshot(
  current: TaskWorkspaceState,
  snapshot: TaskHistorySnapshot,
  kind: TaskHistoryKind,
): TaskWorkspaceState {
  if (kind === 'presentation') {
    return { ...current, positions: snapshot.positions, updatedAt: new Date().toISOString() }
  }
  const currentById = new Map(current.tasks.map((task) => [task.id, task]))
  const restoredTasks = snapshot.tasks.map((task) => {
    const latest = currentById.get(task.id)
    if (!latest || kind === 'progress') {
      return task
    }
    // A planning/layout undo never rewinds a newer manual or CLI status update
    // for a task that still exists.
    return {
      ...task,
      status: latest.status,
      lastStatusUpdate: latest.lastStatusUpdate,
    }
  })
  const restoredIds = new Set(restoredTasks.map((task) => task.id))
  const kanbanOrder: TaskWorkspaceState['kanbanOrder'] = {
    'To do': [],
    'In progress': [],
    'In review': [],
    Done: [],
  }
  for (const task of restoredTasks) {
    kanbanOrder[task.status].push(task.id)
  }
  return {
    ...current,
    tasks: restoredTasks,
    positions: snapshot.positions,
    planRevision: snapshot.planRevision,
    kanbanOrder,
    selectedTaskId:
      current.selectedTaskId && restoredIds.has(current.selectedTaskId)
        ? current.selectedTaskId
        : null,
    updatedAt: new Date().toISOString(),
  }
}

export interface HistoryStep {
  state: TaskWorkspaceState
  history: TaskHistoryState
  label: string
}

export function undoTaskHistory(
  state: TaskWorkspaceState,
  history: TaskHistoryState,
): HistoryStep | null {
  if (history.cursor <= 0) {
    return null
  }
  const entry = history.entries[history.cursor - 1]!
  return {
    state: reconcileSnapshot(state, entry.before, entry.kind),
    history: { ...history, cursor: history.cursor - 1 },
    label: entry.label,
  }
}

export function redoTaskHistory(
  state: TaskWorkspaceState,
  history: TaskHistoryState,
): HistoryStep | null {
  if (history.cursor >= history.entries.length) {
    return null
  }
  const entry = history.entries[history.cursor]!
  return {
    state: reconcileSnapshot(state, entry.after, entry.kind),
    history: { ...history, cursor: history.cursor + 1 },
    label: entry.label,
  }
}

export function canUndoTaskHistory(history: TaskHistoryState): boolean {
  return history.cursor > 0
}
