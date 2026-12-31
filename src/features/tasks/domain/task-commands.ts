import type {
  ImplementationTask,
  TaskDesignReference,
  TaskImplementationStatus,
  TaskPhase,
  TaskPlanProposal,
  TaskProgressEvent,
  TaskPriority,
  TaskWorkspaceState,
} from '@/schemas/task'
import { normalizeTaskViewId, TASK_LAYOUT_VERSION } from '@/schemas/task'
import { collectDependencyIssues, isValidDependencyGraph } from './dependency-validation'
import { deriveTaskPhases } from './task-selectors'
import { runTaskDagreLayout } from '../canvas/dagre-layout'

export type TaskHistoryKind = 'semantic' | 'presentation' | 'progress'

export interface TaskDraft {
  title: string
  groupId: string
  description: string
  implementationScope: string[]
  verificationRequirements: string[]
  featureIds: string[]
  subfeatureIds?: string[]
  phaseId?: string
  sourceRequirementIds: string[]
  sourceCriterionIds: string[]
  prerequisiteTaskIds: string[]
}

export interface DependencyWarning {
  kind?: 'status' | 'delete'
  taskId: string
  unfinishedPrerequisiteIds: string[]
  message: string
}

export interface TaskCommandResult {
  state: TaskWorkspaceState
  changed: boolean
  historyKind?: TaskHistoryKind
  warning?: DependencyWarning
  error?: string
}

const STATUS_ORDER: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

function unchanged(state: TaskWorkspaceState, error?: string): TaskCommandResult {
  return { state, changed: false, error }
}

function bumpRevision(revision: string, prefix: string): string {
  const match = revision.match(new RegExp(`^${prefix}-(\\d+)$`))
  return match ? `${prefix}-${Number(match[1]) + 1}` : `${prefix}-1`
}

function cloneTask(task: ImplementationTask, nowIso: string): ImplementationTask {
  return {
    ...task,
    featureIds: [...task.featureIds],
    subfeatureIds: [...(task.subfeatureIds ?? [])],
    sourceRequirementIds: [...task.sourceRequirementIds],
    sourceCriterionIds: [...task.sourceCriterionIds],
    prerequisiteTaskIds: [...task.prerequisiteTaskIds],
    implementationScope: [...task.implementationScope],
    verificationRequirements: [...task.verificationRequirements],
    ...(task.designReferences
      ? { designReferences: task.designReferences.map((reference) => ({ ...reference })) }
      : {}),
    reviewState: { ...task.reviewState, reasons: [...task.reviewState.reasons] },
    lastStatusUpdate: task.lastStatusUpdate ? { ...task.lastStatusUpdate } : null,
    updatedAt: nowIso,
  }
}

export function allocateTaskIdentities(
  state: TaskWorkspaceState,
  count: number,
): { ids: string[]; displayIds: string[]; nextDisplayNumber: number } {
  const ids: string[] = []
  const displayIds: string[] = []
  let cursor = state.nextDisplayNumber
  const usedIds = new Set(state.tasks.map((task) => task.id))
  const usedDisplayIds = new Set(state.tasks.map((task) => task.displayId))
  while (ids.length < count) {
    const displayId = `T-${String(cursor).padStart(3, '0')}`
    const id = `task_${String(cursor).padStart(3, '0')}`
    cursor += 1
    if (usedDisplayIds.has(displayId) || usedIds.has(id)) {
      continue
    }
    usedDisplayIds.add(displayId)
    usedIds.add(id)
    ids.push(id)
    displayIds.push(displayId)
  }
  return { ids, displayIds, nextDisplayNumber: cursor }
}

function rebuildKanbanOrder(
  state: TaskWorkspaceState,
  tasks: readonly ImplementationTask[],
): TaskWorkspaceState['kanbanOrder'] {
  const order: TaskWorkspaceState['kanbanOrder'] = {
    'To do': [],
    'In progress': [],
    'In review': [],
    Done: [],
  }
  const previous = state.kanbanOrder
  const ranked = new Map<string, number>()
  for (const status of STATUS_ORDER) {
    previous[status].forEach((id, index) => ranked.set(id, index))
  }
  for (const task of tasks) {
    order[task.status].push(task.id)
  }
  for (const status of STATUS_ORDER) {
    order[status].sort((a, b) => (ranked.get(a) ?? 0) - (ranked.get(b) ?? 0))
  }
  return order
}

type ImportTaskSeed = {
  id: string
  displayId: string
  title: string
  description: string
  groupId: string
  featureIds: string[]
  sourceRequirementIds: string[]
  sourceCriterionIds: string[]
  phaseId?: string
  subfeatureIds?: string[]
  implementationScope?: string[]
  verificationRequirements?: string[]
  designReferences?: TaskDesignReference[]
  prerequisiteTaskIds: string[]
  status: TaskImplementationStatus
  priority?: TaskPriority
}

function fromSeed(
  seed: ImportTaskSeed,
  projectId: string,
  order: number,
  nowIso: string,
): ImplementationTask {
  return {
    ...seed,
    priority: seed.priority ?? 'medium',
    projectId,
    title: seed.title,
    description: seed.description,
    status: 'To do',
    ...(seed.phaseId ? { phaseId: seed.phaseId } : {}),
    subfeatureIds: [...(seed.subfeatureIds ?? [])],
    implementationScope: [...(seed.implementationScope ?? [])],
    verificationRequirements: [...(seed.verificationRequirements ?? [])],
    ...(seed.designReferences
      ? { designReferences: seed.designReferences.map((reference) => ({ ...reference })) }
      : {}),
    order,
    reviewState: { required: false, reasons: [] },
    lastStatusUpdate: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

export function initializeTaskWorkspace(
  projectId: string,
  generation: {
    operationId: string
    projectId: string
    sourcePrdRevision: string
    sourceAcRevision: string
    sourceFeatureRevision: string
    sourceStackRevision: string
    sourceDesignRevision?: string
    generatedAt: string
    tasks: ImportTaskSeed[]
    phases?: TaskPhase[]
  },
  nowIso = new Date().toISOString(),
): TaskWorkspaceState {
  const tasks = generation.tasks.map((seed, index) => fromSeed(seed, projectId, index + 1, nowIso))
  const maxDisplay = tasks.reduce((max, task) => {
    const parsed = Number.parseInt(task.displayId.replace(/\D/g, ''), 10)
    return Number.isFinite(parsed) ? Math.max(max, parsed) : max
  }, 0)
  const initialLayout = runTaskDagreLayout(tasks, projectId)
  const initialPositions = initialLayout.ok ? initialLayout.positions : {}
  const state: TaskWorkspaceState = {
    projectId,
    artifactId: `tasks:${projectId}`,
    planRevision: 'plan-1',
    layoutVersion: TASK_LAYOUT_VERSION,
    progressRevision: 'progress-1',
    nextDisplayNumber: maxDisplay + 1,
    tasks,
    phases: generation.phases,
    positions: initialPositions,
    viewport: { x: 0, y: 0, zoom: 1 },
    viewportInitialized: false,
    selectedTaskId: null,
    activeView: 'phases',
    kanbanOrder: { 'To do': [], 'In progress': [], 'In review': [], Done: [] },
    source: {
      prdRevision: generation.sourcePrdRevision,
      acRevision: generation.sourceAcRevision,
      featureRevision: generation.sourceFeatureRevision,
      stackRevision: generation.sourceStackRevision,
      ...(generation.sourceDesignRevision
        ? { designRevision: generation.sourceDesignRevision }
        : {}),
      generationOperationId: generation.operationId,
      generatedAt: generation.generatedAt,
    },
    conversations: [
      {
        id: `taskconv_${projectId}_1`,
        projectId,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [],
      },
    ],
    activeConversationId: `taskconv_${projectId}_1`,
    proposals: [],
    versions: [
      {
        id: `taskver_${projectId}_1`,
        label: 'Generated build plan',
        source: 'generated',
        createdAt: nowIso,
        planRevision: 'plan-1',
        tasks: tasks.map((task) => cloneTask(task, nowIso)),
        positions: initialPositions,
      },
    ],
    cli: {
      status: 'disconnected',
      lastEventId: null,
      lastSequence: 0,
      failureMessage: null,
      incomingNotice: null,
    },
    processedEventIds: [],
    updatedAt: nowIso,
  }
  return { ...state, kanbanOrder: rebuildKanbanOrder(state, tasks) }
}

/** Repairs stored state without overwriting meaningful user-authored content. */
export function normalizeTaskWorkspace(
  state: TaskWorkspaceState,
  projectId: string,
  nowIso = new Date().toISOString(),
): TaskWorkspaceState {
  const tasks = state.tasks
    .filter((task) => task.projectId === projectId)
    .map((task) => {
      const clone = cloneTask(task, nowIso)
      clone.status = STATUS_ORDER.includes(clone.status) ? clone.status : 'To do'
      clone.priority = clone.priority ?? 'medium'
      if (clone.phaseId && !state.phases?.length) {
        clone.phaseId = `phase-${clone.groupId}`
      }
      clone.prerequisiteTaskIds = clone.prerequisiteTaskIds.filter(
        (id, index, all) => id !== clone.id && all.indexOf(id) === index,
      )
      return clone
    })
  const ids = new Set(tasks.map((task) => task.id))
  for (const task of tasks) {
    task.prerequisiteTaskIds = task.prerequisiteTaskIds.filter((id) => ids.has(id))
  }
  const displayIds = new Set(tasks.map((task) => task.displayId))
  const savedPositions = Object.fromEntries(
    Object.entries(state.positions).filter(([id]) => ids.has(id)),
  )
  const missingInitialLayout = tasks.length > 0 && Object.keys(savedPositions).length === 0
  const needsLayoutRefresh = tasks.length > 0 && (state.layoutVersion ?? 0) < TASK_LAYOUT_VERSION
  const recoveredLayout =
    missingInitialLayout || needsLayoutRefresh ? runTaskDagreLayout(tasks, projectId) : null
  return {
    ...state,
    projectId,
    artifactId: state.artifactId || `tasks:${projectId}`,
    layoutVersion: TASK_LAYOUT_VERSION,
    // R39.1 §18: legacy `list` persists as canonical `phases` on load.
    activeView: normalizeTaskViewId(state.activeView),
    tasks,
    phases: state.phases?.length
      ? state.phases
      : tasks.some((task) => task.phaseId)
        ? deriveTaskPhases(tasks)
        : state.phases,
    // A plan without card positions gets them here; the view a user already
    // chose for it stays. Only a changed layout makes that view meaningless.
    viewportInitialized: needsLayoutRefresh ? false : (state.viewportInitialized ?? false),
    positions: recoveredLayout?.ok ? recoveredLayout.positions : savedPositions,
    kanbanOrder: rebuildKanbanOrder(state, tasks),
    selectedTaskId:
      state.selectedTaskId && ids.has(state.selectedTaskId) ? state.selectedTaskId : null,
    nextDisplayNumber:
      Math.max(
        state.nextDisplayNumber,
        ...tasks.map((task) => Number.parseInt(task.displayId.replace(/\D/g, ''), 10) || 0),
        0,
      ) + (displayIds.size === 0 ? 1 : 0),
    updatedAt: state.updatedAt || nowIso,
  }
}

export function needsTaskWorkspaceNormalization(state: TaskWorkspaceState): boolean {
  return (
    state.layoutVersion !== TASK_LAYOUT_VERSION ||
    (state.activeView as string) === 'list' ||
    (state.tasks.length > 0 && Object.keys(state.positions).length === 0) ||
    (state.tasks.some((task) => task.phaseId) && !state.phases?.length) ||
    state.tasks.some((task) => !task.priority)
  )
}

function commitSemantic(
  state: TaskWorkspaceState,
  tasks: ImplementationTask[],
  nowIso: string,
  options: { history?: TaskHistoryKind; positions?: TaskWorkspaceState['positions'] } = {},
): TaskCommandResult {
  if (!isValidDependencyGraph(tasks, state.projectId)) {
    return unchanged(state, 'The proposed task graph is invalid.')
  }
  return {
    state: {
      ...state,
      tasks,
      positions: options.positions ?? state.positions,
      planRevision: bumpRevision(state.planRevision, 'plan'),
      kanbanOrder: rebuildKanbanOrder(state, tasks),
      updatedAt: nowIso,
    },
    changed: true,
    historyKind: options.history ?? 'semantic',
  }
}

export function addTask(
  state: TaskWorkspaceState,
  draft: TaskDraft,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  if (!draft.title.trim()) {
    return unchanged(state, 'Task title is required.')
  }
  const identity = allocateTaskIdentities(state, 1)
  const task: ImplementationTask = {
    id: identity.ids[0]!,
    displayId: identity.displayIds[0]!,
    projectId: state.projectId,
    title: draft.title.trim(),
    description: draft.description.trim(),
    groupId: draft.groupId,
    featureIds: [...draft.featureIds],
    subfeatureIds: [...(draft.subfeatureIds ?? [])],
    ...(draft.phaseId ? { phaseId: draft.phaseId } : {}),
    sourceRequirementIds: [...draft.sourceRequirementIds],
    sourceCriterionIds: [...draft.sourceCriterionIds],
    prerequisiteTaskIds: [...new Set(draft.prerequisiteTaskIds)],
    priority: 'medium',
    implementationScope: [...draft.implementationScope],
    verificationRequirements: [...draft.verificationRequirements],
    status: 'To do',
    reviewState: { required: false, reasons: [] },
    order: state.tasks.length + 1,
    lastStatusUpdate: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  const next = commitSemantic(state, [...state.tasks, task], nowIso, {
    positions: { ...state.positions, [task.id]: nextFreePosition(state) },
  })
  if (!next.changed) {
    return next
  }
  return { ...next, state: { ...next.state, nextDisplayNumber: identity.nextDisplayNumber } }
}

function nextFreePosition(state: TaskWorkspaceState): { x: number; y: number } {
  const positions = Object.values(state.positions)
  if (positions.length === 0) {
    return { x: 0, y: 0 }
  }
  const maxX = Math.max(...positions.map((position) => position.x))
  return { x: maxX + 280, y: 0 }
}

export function updateTask(
  state: TaskWorkspaceState,
  taskId: string,
  patch: Partial<Pick<TaskDraft, keyof TaskDraft>>,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  const index = state.tasks.findIndex((task) => task.id === taskId)
  if (index === -1) {
    return unchanged(state, 'Task no longer exists.')
  }
  const title = patch.title === undefined ? undefined : patch.title.trim()
  if (title !== undefined && !title) {
    return unchanged(state, 'Task title is required.')
  }
  const tasks = state.tasks.map((task, currentIndex) => {
    if (currentIndex !== index) {
      return task
    }
    const next = cloneTask(task, nowIso)
    if (title !== undefined) {
      next.title = title
    }
    if (patch.description !== undefined) {
      next.description = patch.description.trim()
    }
    if (patch.groupId !== undefined) {
      next.groupId = patch.groupId
    }
    if (patch.implementationScope !== undefined) {
      next.implementationScope = [...patch.implementationScope]
    }
    if (patch.verificationRequirements !== undefined) {
      next.verificationRequirements = [...patch.verificationRequirements]
    }
    for (const field of [
      'featureIds',
      'subfeatureIds',
      'sourceRequirementIds',
      'sourceCriterionIds',
      'prerequisiteTaskIds',
    ] as const) {
      if (patch[field] !== undefined) {
        next[field] = [...(patch[field] ?? [])]
      }
    }
    if (patch.phaseId !== undefined) {
      next.phaseId = patch.phaseId
    }
    return next
  })
  return commitSemantic(state, tasks, nowIso)
}

export function setTaskPrerequisites(
  state: TaskWorkspaceState,
  taskId: string,
  prerequisiteIds: readonly string[],
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  if (!state.tasks.some((task) => task.id === taskId)) {
    return unchanged(state, 'Task no longer exists.')
  }
  const unique = [...new Set(prerequisiteIds)]
  const tasks = state.tasks.map((task) =>
    task.id === taskId ? { ...cloneTask(task, nowIso), prerequisiteTaskIds: unique } : task,
  )
  return commitSemantic(state, tasks, nowIso)
}

export function addDependency(
  state: TaskWorkspaceState,
  taskId: string,
  prerequisiteId: string,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  const task = state.tasks.find((item) => item.id === taskId)
  if (!task) {
    return unchanged(state, 'Task no longer exists.')
  }
  return setTaskPrerequisites(state, taskId, [...task.prerequisiteTaskIds, prerequisiteId], nowIso)
}

export function removeDependency(
  state: TaskWorkspaceState,
  taskId: string,
  prerequisiteId: string,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  const task = state.tasks.find((item) => item.id === taskId)
  if (!task) {
    return unchanged(state, 'Task no longer exists.')
  }
  return setTaskPrerequisites(
    state,
    taskId,
    task.prerequisiteTaskIds.filter((id) => id !== prerequisiteId),
    nowIso,
  )
}

export function duplicateTask(
  state: TaskWorkspaceState,
  taskId: string,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  const original = state.tasks.find((task) => task.id === taskId)
  if (!original) {
    return unchanged(state, 'Task no longer exists.')
  }
  const identity = allocateTaskIdentities(state, 1)
  const copy: ImplementationTask = {
    ...cloneTask(original, nowIso),
    id: identity.ids[0]!,
    displayId: identity.displayIds[0]!,
    title: `${original.title} (copy)`,
    status: 'To do',
    // Incoming prerequisites are preserved; outgoing relationships are not
    // redirected to the copy and no new outgoing edges are created.
    prerequisiteTaskIds: [...original.prerequisiteTaskIds],
    reviewState: { required: false, reasons: [] },
    lastStatusUpdate: null,
    order: state.tasks.length + 1,
    createdAt: nowIso,
  }
  const next = commitSemantic(state, [...state.tasks, copy], nowIso, {
    positions: { ...state.positions, [copy.id]: nextFreePosition(state) },
  })
  if (!next.changed) {
    return next
  }
  return { ...next, state: { ...next.state, nextDisplayNumber: identity.nextDisplayNumber } }
}

export interface SplitReplacement {
  title: string
  description: string
  groupId?: string
  implementationScope?: string[]
  verificationRequirements?: string[]
}

export function splitTask(
  state: TaskWorkspaceState,
  taskId: string,
  replacements: readonly SplitReplacement[],
  nowIso = new Date().toISOString(),
  arrangement: 'sequential' | 'independent' = 'sequential',
): TaskCommandResult {
  const original = state.tasks.find((task) => task.id === taskId)
  if (!original || replacements.length < 2) {
    return unchanged(state, 'A split needs at least two replacement tasks.')
  }
  if (replacements.some((item) => !item.title.trim())) {
    return unchanged(state, 'Every replacement task needs a meaningful title.')
  }
  const identity = allocateTaskIdentities(state, replacements.length)
  const created = replacements.map((item, index): ImplementationTask => ({
    id: identity.ids[index]!,
    displayId: identity.displayIds[index]!,
    projectId: state.projectId,
    title: item.title.trim(),
    description: item.description.trim(),
    groupId: item.groupId ?? original.groupId,
    featureIds: [...original.featureIds],
    subfeatureIds: [...(original.subfeatureIds ?? [])],
    ...(original.phaseId ? { phaseId: original.phaseId } : {}),
    sourceRequirementIds: [...original.sourceRequirementIds],
    sourceCriterionIds: [...original.sourceCriterionIds],
    priority: original.priority ?? 'medium',
    implementationScope: [...(item.implementationScope ?? [])],
    verificationRequirements: [...(item.verificationRequirements ?? [])],
    // Sequential default: original prerequisites -> first -> ... -> last ->
    // original dependents. Independent keeps every replacement on the original
    // prerequisite set; the user selects this explicitly in the split dialog.
    prerequisiteTaskIds:
      arrangement === 'independent'
        ? [...original.prerequisiteTaskIds]
        : index === 0
          ? [...original.prerequisiteTaskIds]
          : [identity.ids[index - 1]!],
    status: 'To do',
    reviewState: { required: false, reasons: [] },
    order: original.order + index,
    lastStatusUpdate: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  }))
  const replacementIds =
    arrangement === 'independent'
      ? created.map((task) => task.id)
      : [created[created.length - 1]!.id]
  const tasks = state.tasks.flatMap((task) => {
    if (task.id === taskId) {
      return created
    }
    if (task.prerequisiteTaskIds.includes(taskId)) {
      return [
        {
          ...cloneTask(task, nowIso),
          prerequisiteTaskIds: [
            ...new Set(
              task.prerequisiteTaskIds.flatMap((id) => (id === taskId ? replacementIds : [id])),
            ),
          ],
        },
      ]
    }
    return [task]
  })
  const positions = { ...state.positions }
  delete positions[taskId]
  created.forEach((task, index) => {
    positions[task.id] = {
      x: (state.positions[taskId]?.x ?? 0) + index * 280,
      y: state.positions[taskId]?.y ?? 0,
    }
  })
  const next = commitSemantic(state, tasks, nowIso, { positions })
  if (!next.changed) {
    return next
  }
  return { ...next, state: { ...next.state, nextDisplayNumber: identity.nextDisplayNumber } }
}

export function deleteTask(
  state: TaskWorkspaceState,
  taskId: string,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  const target = state.tasks.find((task) => task.id === taskId)
  if (!target) {
    return unchanged(state, 'Task no longer exists.')
  }
  const dependents = state.tasks.filter((task) => task.prerequisiteTaskIds.includes(taskId))
  const tasks = state.tasks
    .filter((task) => task.id !== taskId)
    .map((task) => {
      if (!task.prerequisiteTaskIds.includes(taskId)) {
        return task
      }
      const next = cloneTask(task, nowIso)
      next.prerequisiteTaskIds = next.prerequisiteTaskIds.filter((id) => id !== taskId)
      next.reviewState = {
        required: true,
        reasons: [
          ...next.reviewState.reasons,
          `Prerequisite ${target.displayId} was removed; review its replacement.`,
        ],
      }
      return next
    })
  const positions = { ...state.positions }
  delete positions[taskId]
  const next = commitSemantic(state, tasks, nowIso, { positions })
  return {
    ...next,
    state: {
      ...next.state,
      selectedTaskId: next.state.selectedTaskId === taskId ? null : next.state.selectedTaskId,
    },
    warning: dependents.length
      ? {
          kind: 'delete',
          taskId,
          unfinishedPrerequisiteIds: dependents.map((task) => task.id),
          message: `Removing ${target.displayId} affects ${dependents.length} dependent task(s).`,
        }
      : undefined,
  }
}

function getUnfinishedPrerequisites(
  state: TaskWorkspaceState,
  taskId: string,
): ImplementationTask[] {
  const task = state.tasks.find((item) => item.id === taskId)
  if (!task) {
    return []
  }
  const byId = new Map(state.tasks.map((item) => [item.id, item]))
  return task.prerequisiteTaskIds
    .map((id) => byId.get(id))
    .filter((item): item is ImplementationTask => item !== undefined && item.status !== 'Done')
}

export interface SetStatusOptions {
  source?: 'manual' | 'cli'
  eventId?: string
  acknowledgeWarning?: boolean
  /** Agent-reported evidence (CLI source only). */
  evidence?: string
  /** Blocked reason when the CLI returns a task to Not started. */
  blockedReason?: string
}

export function setTaskStatus(
  state: TaskWorkspaceState,
  taskId: string,
  status: TaskImplementationStatus,
  options: SetStatusOptions = {},
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  const task = state.tasks.find((item) => item.id === taskId)
  if (!task) {
    return unchanged(state, 'Task no longer exists.')
  }
  if (task.status === status) {
    return unchanged(state)
  }
  const source = options.source ?? 'manual'
  const unfinished = status === 'Done' ? getUnfinishedPrerequisites(state, taskId) : []
  if (unfinished.length > 0 && !options.acknowledgeWarning && source === 'manual') {
    return {
      state,
      changed: false,
      warning: {
        kind: 'status',
        taskId,
        unfinishedPrerequisiteIds: unfinished.map((item) => item.id),
        message: `${task.displayId} has incomplete prerequisites (${unfinished
          .map((item) => item.displayId)
          .join(', ')}). Review before marking Done.`,
      },
    }
  }
  const tasks = state.tasks.map((item) => {
    if (item.id !== taskId) {
      return item
    }
    const next = cloneTask(item, nowIso)
    next.status = status
    next.lastStatusUpdate = {
      source,
      updatedAt: nowIso,
      ...(options.eventId ? { eventId: options.eventId } : {}),
      ...(options.evidence ? { evidence: options.evidence.slice(0, 2000) } : {}),
      ...(options.blockedReason ? { blockedReason: options.blockedReason.slice(0, 500) } : {}),
    }
    if (source === 'cli' && unfinished.length > 0) {
      next.reviewState = {
        required: true,
        reasons: [
          ...next.reviewState.reasons,
          'CLI reported Done while direct prerequisites were unfinished.',
        ],
      }
    } else if (source === 'manual' && unfinished.length > 0) {
      next.reviewState = {
        required: true,
        reasons: [
          ...next.reviewState.reasons,
          `Marked Done with unfinished prerequisites: ${unfinished
            .map((item) => item.displayId)
            .join(', ')}.`,
        ],
      }
    }
    return next
  })
  return {
    state: {
      ...state,
      tasks,
      progressRevision: bumpRevision(state.progressRevision, 'progress'),
      kanbanOrder: rebuildKanbanOrder(state, tasks),
      updatedAt: nowIso,
    },
    changed: true,
    historyKind: 'progress',
    warning:
      unfinished.length > 0
        ? {
            kind: 'status',
            taskId,
            unfinishedPrerequisiteIds: unfinished.map((item) => item.id),
            message: `${task.displayId} was marked Done while prerequisites remain unfinished.`,
          }
        : undefined,
  }
}

export interface TaskSourceRevisions {
  prdRevision: string
  acRevision: string
  featureRevision: string
  stackRevision: string
}

/**
 * Keeps the task artifact's source fingerprint aligned with current project
 * artifacts. R38.36: `designRevision` is intentionally NOT part of this sync —
 * it records the Design version the plan was generated against, and syncing it
 * forward would hide a later Design change (mismatch is shown, never repaired).
 */
export function syncTaskSourceRevisions(
  state: TaskWorkspaceState,
  revisions: TaskSourceRevisions,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  if (
    state.source.prdRevision === revisions.prdRevision &&
    state.source.acRevision === revisions.acRevision &&
    state.source.featureRevision === revisions.featureRevision &&
    state.source.stackRevision === revisions.stackRevision
  ) {
    return unchanged(state)
  }
  return {
    state: {
      ...state,
      source: { ...state.source, ...revisions },
      updatedAt: nowIso,
    },
    changed: true,
  }
}

export function markRequirementsChanged(
  state: TaskWorkspaceState,
  affectedRequirementIds: readonly string[],
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  if (affectedRequirementIds.length === 0) {
    return unchanged(state)
  }
  const affected = new Set(affectedRequirementIds)
  const tasks = state.tasks.map((task) => {
    const matches = [
      ...task.sourceRequirementIds,
      ...task.sourceCriterionIds,
      ...task.featureIds,
    ].some((id) => affected.has(id))
    if (!matches || task.reviewState.required) {
      return task
    }
    const next = cloneTask(task, nowIso)
    next.reviewState = {
      required: true,
      reasons: ['A source requirement changed after this task was planned.'],
      acknowledgedSourceRevision: null,
    }
    return next
  })
  if (!tasks.some((task, index) => task !== state.tasks[index])) {
    return unchanged(state)
  }
  return commitSemantic(state, tasks, nowIso)
}

export function acknowledgeTaskReview(
  state: TaskWorkspaceState,
  taskId: string,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  const task = state.tasks.find((item) => item.id === taskId)
  if (!task) {
    return unchanged(state, 'Task no longer exists.')
  }
  const tasks = state.tasks.map((item) =>
    item.id === taskId
      ? {
          ...cloneTask(item, nowIso),
          reviewState: {
            required: false,
            reasons: [],
            acknowledgedSourceRevision: `${state.source.prdRevision}|${state.source.acRevision}|${state.source.featureRevision}|${state.source.stackRevision}`,
          },
        }
      : item,
  )
  return commitSemantic(state, tasks, nowIso)
}

export function commitTaskPositions(
  state: TaskWorkspaceState,
  positions: TaskWorkspaceState['positions'],
  historyKind: 'presentation' | 'semantic' = 'presentation',
): TaskCommandResult {
  const valid = Object.fromEntries(
    Object.entries(positions).filter(([id]) => state.tasks.some((task) => task.id === id)),
  )
  if (JSON.stringify(valid) === JSON.stringify(state.positions)) {
    return unchanged(state)
  }
  return {
    state: { ...state, positions: valid, updatedAt: new Date().toISOString() },
    changed: true,
    historyKind,
  }
}

export function applyCliProgressEvent(
  state: TaskWorkspaceState,
  event: TaskProgressEvent,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  if (event.projectId !== state.projectId) {
    return unchanged(state, 'CLI event belongs to another project.')
  }
  if (state.processedEventIds.includes(event.eventId)) {
    return unchanged(state, 'Duplicate CLI event ignored.')
  }
  if (
    event.sequence !== undefined &&
    (event.sequence <= 0 || event.sequence <= state.cli.lastSequence)
  ) {
    return unchanged(state, 'Obsolete CLI event ignored.')
  }
  const updated = setTaskStatus(
    state,
    event.taskId,
    event.status,
    { source: 'cli', eventId: event.eventId },
    nowIso,
  )
  if (!updated.changed && !updated.error) {
    // Same status still counts as an accepted event: record provenance only.
    const tasks = state.tasks.map((task) =>
      task.id === event.taskId
        ? {
            ...cloneTask(task, nowIso),
            lastStatusUpdate: { source: 'cli' as const, updatedAt: nowIso, eventId: event.eventId },
          }
        : task,
    )
    const target = state.tasks.find((task) => task.id === event.taskId)!
    return {
      state: {
        ...state,
        tasks,
        progressRevision: bumpRevision(state.progressRevision, 'progress'),
        processedEventIds: [...state.processedEventIds, event.eventId],
        cli: {
          ...state.cli,
          status: 'connected',
          lastEventId: event.eventId,
          lastSequence: Math.max(state.cli.lastSequence, event.sequence ?? 0),
          failureMessage: null,
          incomingNotice: {
            eventId: event.eventId,
            taskId: event.taskId,
            displayId: target.displayId,
            title: target.title,
            status: event.status,
          },
        },
      },
      changed: true,
      historyKind: 'progress',
    }
  }
  if (updated.error) {
    return updated
  }
  const target = state.tasks.find((task) => task.id === event.taskId)!
  return {
    ...updated,
    state: {
      ...updated.state,
      processedEventIds: [...state.processedEventIds, event.eventId],
      cli: {
        ...state.cli,
        status: 'connected',
        lastEventId: event.eventId,
        lastSequence: Math.max(state.cli.lastSequence, event.sequence ?? 0),
        failureMessage: null,
        incomingNotice: {
          eventId: event.eventId,
          taskId: event.taskId,
          displayId: target.displayId,
          title: target.title,
          status: event.status,
        },
      },
    },
  }
}

export function applyProposalChanges(
  state: TaskWorkspaceState,
  proposal: TaskPlanProposal,
  nowIso = new Date().toISOString(),
): TaskCommandResult {
  if (proposal.status !== 'ready') {
    return unchanged(state, 'Only a current proposal can be applied.')
  }
  if (proposal.projectId !== state.projectId) {
    return unchanged(state, 'Proposal belongs to another project.')
  }
  if (proposal.basePlanRevision !== state.planRevision) {
    return unchanged(state, 'Proposal is outdated.')
  }
  if (
    proposal.sourceRevisionFingerprint !==
    `${state.source.prdRevision}|${state.source.acRevision}|${state.source.featureRevision}|${state.source.stackRevision}`
  ) {
    return unchanged(state, 'Source requirements changed since this proposal was created.')
  }
  const removed = new Set(
    proposal.changes
      .filter((change) => change.kind === 'remove' || change.kind === 'replace')
      .map((change) => change.targetTaskId),
  )
  const modified = new Map(
    proposal.changes
      .filter((change) => (change.kind === 'modify' || change.kind === 'add') && change.task)
      .map((change) => [change.targetTaskId, change.task!]),
  )
  const tasks = state.tasks.flatMap((task) => {
    if (removed.has(task.id)) {
      return []
    }
    const replacement = modified.get(task.id)
    if (!replacement) {
      return [task]
    }
    // Semantic proposals never overwrite newer implementation progress.
    return [
      {
        ...cloneTask(replacement, nowIso),
        status: task.status,
        lastStatusUpdate: task.lastStatusUpdate,
      },
    ]
  })
  for (const change of proposal.changes) {
    if (
      change.kind === 'add' &&
      change.task &&
      !tasks.some((task) => task.id === change.task!.id)
    ) {
      tasks.push(cloneTask(change.task, nowIso))
    }
  }
  for (const change of proposal.changes) {
    if (change.kind === 'add-dependency' || change.kind === 'remove-dependency') {
      const targetIndex = tasks.findIndex((task) => task.id === change.targetTaskId)
      if (targetIndex === -1) {
        return unchanged(state, 'Proposal references a missing task.')
      }
      const target = tasks[targetIndex]!
      const prerequisiteIds = new Set(target.prerequisiteTaskIds)
      if (change.kind === 'add-dependency') {
        prerequisiteIds.add(change.prerequisiteTaskId!)
      } else {
        prerequisiteIds.delete(change.prerequisiteTaskId!)
      }
      tasks[targetIndex] = {
        ...cloneTask(target, nowIso),
        prerequisiteTaskIds: [...prerequisiteIds],
      }
    }
  }
  const progressedRemoved = new Set(
    state.tasks
      .filter((task) => removed.has(task.id) && task.status !== 'To do')
      .map((task) => task.id),
  )
  const affectedDependentIds = new Set(
    state.tasks
      .filter(
        (task) =>
          task.prerequisiteTaskIds.some((id) => progressedRemoved.has(id)) && !removed.has(task.id),
      )
      .map((task) => task.id),
  )
  const reviewedTasks = tasks.map((task) => {
    if (!affectedDependentIds.has(task.id)) {
      return task
    }
    return {
      ...cloneTask(task, nowIso),
      reviewState: {
        required: true,
        reasons: [
          ...task.reviewState.reasons,
          'A completed prerequisite was replaced by a planning proposal.',
        ],
      },
    }
  })
  if (!isValidDependencyGraph(reviewedTasks, state.projectId)) {
    return unchanged(state, 'The proposed graph is invalid.')
  }
  const positions = Object.fromEntries(
    Object.entries(state.positions).filter(([id]) => reviewedTasks.some((task) => task.id === id)),
  )
  for (const task of reviewedTasks) {
    if (!positions[task.id]) {
      positions[task.id] = nextFreePosition({ ...state, positions })
    }
  }
  return {
    state: {
      ...state,
      tasks: reviewedTasks,
      positions,
      planRevision: bumpRevision(state.planRevision, 'plan'),
      kanbanOrder: rebuildKanbanOrder(state, reviewedTasks),
      proposals: state.proposals.map((item) =>
        item.id === proposal.id
          ? { ...item, status: 'applied' as const }
          : item.status === 'ready'
            ? { ...item, status: 'outdated' as const }
            : item,
      ),
      versions: [
        ...state.versions,
        {
          id: `taskver_${proposal.id}`,
          label: `Applied: ${proposal.instruction.slice(0, 48)}`,
          source: 'ai-assisted',
          createdAt: nowIso,
          planRevision: state.planRevision,
          tasks: state.tasks.map((task) => cloneTask(task, nowIso)),
          positions: { ...state.positions },
        },
      ],
      updatedAt: nowIso,
    },
    changed: true,
    historyKind: 'semantic',
  }
}

export function invalidateStaleProposals(state: TaskWorkspaceState): TaskWorkspaceState {
  return {
    ...state,
    proposals: state.proposals.map((proposal) =>
      proposal.status === 'ready' ? { ...proposal, status: 'outdated' } : proposal,
    ),
  }
}

export function markProposalStatus(
  state: TaskWorkspaceState,
  proposalId: string,
  status: TaskPlanProposal['status'],
): TaskWorkspaceState {
  return {
    ...state,
    proposals: state.proposals.map((proposal) =>
      proposal.id === proposalId ? { ...proposal, status } : proposal,
    ),
  }
}

export function validateProposalForApply(
  state: TaskWorkspaceState,
  proposal: TaskPlanProposal,
): string | null {
  if (proposal.status !== 'ready') {
    return 'Only a current proposal can be applied.'
  }
  if (proposal.projectId !== state.projectId) {
    return 'Proposal belongs to another project.'
  }
  if (proposal.basePlanRevision !== state.planRevision) {
    return 'Planning changes occurred since this proposal was created.'
  }
  if (
    proposal.sourceRevisionFingerprint !==
    `${state.source.prdRevision}|${state.source.acRevision}|${state.source.featureRevision}|${state.source.stackRevision}`
  ) {
    return 'Source requirements changed since this proposal was created.'
  }
  if (collectDependencyIssues(state.tasks, state.projectId).length > 0) {
    return 'The current graph needs repair before applying changes.'
  }
  return null
}
