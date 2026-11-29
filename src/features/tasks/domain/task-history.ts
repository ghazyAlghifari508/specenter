import type { ImplementationTask, TaskNodePosition, TaskWorkspaceState } from '@/schemas/task'
import { type TaskHistoryKind } from './task-commands'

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
