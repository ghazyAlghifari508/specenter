import type {
  ImplementationTask,
  TaskPlanChange,
  TaskPlanProposal,
  TaskWorkspaceState,
} from '@/schemas/task'
import { applyProposalChanges, allocateTaskIdentities } from './task-commands'

function summarize(changes: readonly TaskPlanChange[]): TaskPlanProposal['summary'] {
  return {
    added: changes.filter((change) => change.kind === 'add').length,
    modified: changes.filter((change) => change.kind === 'modify').length,
    removed: changes.filter((change) => change.kind === 'remove').length,
    replaced: changes.filter((change) => change.kind === 'replace').length,
    dependencyChanges: changes.filter(
      (change) => change.kind === 'add-dependency' || change.kind === 'remove-dependency',
    ).length,
  }
}

function cloneForProposal(task: ImplementationTask): ImplementationTask {
  return {
    ...task,
    featureIds: [...task.featureIds],
    sourceRequirementIds: [...task.sourceRequirementIds],
    sourceCriterionIds: [...task.sourceCriterionIds],
    prerequisiteTaskIds: [...task.prerequisiteTaskIds],
    implementationScope: [...task.implementationScope],
    verificationRequirements: [...task.verificationRequirements],
    reviewState: { ...task.reviewState, reasons: [...task.reviewState.reasons] },
    lastStatusUpdate: task.lastStatusUpdate ? { ...task.lastStatusUpdate } : null,
  }
}

/** Deterministic split proposal matching the source Graph Diff example. */
export function buildSplitProposal(
  state: TaskWorkspaceState,
  taskId: string,
  instruction: string,
  proposalId: string,
  nowIso = new Date().toISOString(),
): TaskPlanProposal | null {
  const original = state.tasks.find((task) => task.id === taskId)
  if (!original) {
    return null
  }
  const identity = allocateTaskIdentities(state, 2)
  const service: ImplementationTask = {
    ...cloneForProposal(original),
    id: identity.ids[0]!,
    displayId: identity.displayIds[0]!,
    title: `${original.title} — service & validation`,
    description: `Define and validate the service boundary for ${original.title}.`,
    prerequisiteTaskIds: [...original.prerequisiteTaskIds],
    status: 'To do',
    lastStatusUpdate: null,
    reviewState: { required: false, reasons: [] },
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  const ui: ImplementationTask = {
    ...cloneForProposal(original),
    id: identity.ids[1]!,
    displayId: identity.displayIds[1]!,
    title: `${original.title} — UI`,
    description: `Implement the interface for ${original.title}.`,
    prerequisiteTaskIds: [service.id],
    status: 'To do',
    lastStatusUpdate: null,
    reviewState: { required: false, reasons: [] },
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  const dependents = state.tasks.filter((task) => task.prerequisiteTaskIds.includes(taskId))
  const changes: TaskPlanChange[] = [
    {
      id: `${proposalId}_replace`,
      kind: 'replace',
      targetTaskId: original.id,
      task: cloneForProposal(original),
      description: `Replace ${original.displayId} with two focused tasks.`,
    },
    {
      id: `${proposalId}_add_1`,
      kind: 'add',
      targetTaskId: service.id,
      task: service,
      description: `Add ${service.displayId} — ${service.title}.`,
    },
    {
      id: `${proposalId}_add_2`,
      kind: 'add',
      targetTaskId: ui.id,
      task: ui,
      description: `Add ${ui.displayId} — ${ui.title}.`,
    },
  ]
  for (const dependent of dependents) {
    changes.push({
      id: `${proposalId}_dep_remove_${dependent.id}`,
      kind: 'remove-dependency',
      targetTaskId: dependent.id,
      prerequisiteTaskId: original.id,
      description: `${dependent.displayId} no longer depends on ${original.displayId}.`,
    })
    changes.push({
      id: `${proposalId}_dep_add_${dependent.id}`,
      kind: 'add-dependency',
      targetTaskId: dependent.id,
      prerequisiteTaskId: ui.id,
      description: `${dependent.displayId} now depends on ${ui.displayId}.`,
    })
  }

  return {
    id: proposalId,
    projectId: state.projectId,
    target: 'tasks',
    artifactId: state.artifactId,
    basePlanRevision: state.planRevision,
    sourceRevisionFingerprint: `${state.source.prdRevision}|${state.source.acRevision}|${state.source.featureRevision}|${state.source.stackRevision}`,
    instruction,
    changes,
    summary: summarize(changes),
    status: 'ready',
    createdAt: nowIso,
  }
}

export interface ProposalValidation {
  valid: boolean
  reason?: string
  nextState?: TaskWorkspaceState
}

/** Validation runs the same transaction used by Apply, so they cannot diverge. */
export function validateTaskPlanProposal(
  state: TaskWorkspaceState,
  proposal: TaskPlanProposal,
  nowIso = new Date().toISOString(),
): ProposalValidation {
  if (proposal.status !== 'ready') {
    return { valid: false, reason: 'Only a current proposal can be applied.' }
  }
  if (proposal.basePlanRevision !== state.planRevision) {
    return { valid: false, reason: 'The plan changed since this proposal was created.' }
  }
  const result = applyProposalChanges(state, proposal, nowIso)
  if (!result.changed) {
    return { valid: false, reason: result.error ?? 'The proposed graph was rejected.' }
  }
  return { valid: true, nextState: result.state }
}

export interface TaskDetailDiffRow {
  taskId: string
  displayId: string
  title: string
  kind: TaskPlanChange['kind']
  fields: Array<{ field: string; before: string; after: string }>
}

const DIFF_FIELDS = [
  'title',
  'description',
  'groupId',
  'priority',
  'implementationScope',
  'verificationRequirements',
  'sourceRequirementIds',
  'sourceCriterionIds',
  'prerequisiteTaskIds',
] as const

function fieldText(task: ImplementationTask, field: (typeof DIFF_FIELDS)[number]): string {
  const value = task[field]
  return Array.isArray(value) ? value.join(', ') : String(value)
}

/** Task details review includes non-graph content, not only the graph shape. */
export function computeTaskDetailsDiff(
  state: TaskWorkspaceState,
  proposal: TaskPlanProposal,
): TaskDetailDiffRow[] {
  const beforeById = new Map(state.tasks.map((task) => [task.id, task]))
  return proposal.changes
    .filter((change) => change.task || beforeById.has(change.targetTaskId))
    .map((change) => {
      const before = beforeById.get(change.targetTaskId)
      const after = change.task ?? before
      const fields: TaskDetailDiffRow['fields'] = []
      if (before && after) {
        for (const field of DIFF_FIELDS) {
          const beforeText = fieldText(before, field)
          const afterText = fieldText(after, field)
          if (beforeText !== afterText) {
            fields.push({ field, before: beforeText, after: afterText })
          }
        }
      }
      return {
        taskId: change.targetTaskId,
        displayId: after?.displayId ?? before?.displayId ?? change.targetTaskId,
        title: after?.title ?? before?.title ?? 'Removed task',
        kind: change.kind,
        fields,
      }
    })
}

export interface GraphReviewNode {
  id: string
  displayId: string
  title: string
  state: 'added' | 'removed' | 'retained' | 'modified'
}

export interface GraphReviewEdge {
  source: string
  target: string
  state: 'added' | 'removed' | 'retained'
}

export interface GraphReview {
  nodes: GraphReviewNode[]
  edges: GraphReviewEdge[]
}

/** Scoped affected subgraph: only incident relationships of changed tasks. */
export function computeGraphReview(
  state: TaskWorkspaceState,
  proposal: TaskPlanProposal,
): GraphReview {
  const validation = validateTaskPlanProposal(state, proposal)
  if (!validation.valid || !validation.nextState) {
    return { nodes: [], edges: [] }
  }
  const after = validation.nextState
  const beforeById = new Map(state.tasks.map((task) => [task.id, task]))
  const afterById = new Map(after.tasks.map((task) => [task.id, task]))
  const changedIds = new Set(proposal.changes.map((change) => change.targetTaskId))
  for (const change of proposal.changes) {
    if (change.prerequisiteTaskId) {
      changedIds.add(change.prerequisiteTaskId)
    }
  }
  const affected = new Set(changedIds)
  for (const task of [...state.tasks, ...after.tasks]) {
    for (const id of task.prerequisiteTaskIds) {
      if (changedIds.has(id) || changedIds.has(task.id)) {
        affected.add(id)
        affected.add(task.id)
      }
    }
  }
  const nodes: GraphReviewNode[] = [...affected].flatMap((id) => {
    const before = beforeById.get(id)
    const updated = afterById.get(id)
    const reference = updated ?? before
    if (!reference) {
      return []
    }
    const stateLabel: GraphReviewNode['state'] = !before
      ? 'added'
      : !updated
        ? 'removed'
        : changedIds.has(id) && JSON.stringify(before) !== JSON.stringify(updated)
          ? 'modified'
          : 'retained'
    return [
      {
        id,
        displayId: reference.displayId,
        title: reference.title,
        state: stateLabel,
      },
    ]
  })
  const beforeEdges = new Set(
    state.tasks.flatMap((task) => task.prerequisiteTaskIds.map((id) => `${id}>${task.id}`)),
  )
  const afterEdges = new Set(
    after.tasks.flatMap((task) => task.prerequisiteTaskIds.map((id) => `${id}>${task.id}`)),
  )
  const edges: GraphReviewEdge[] = [...new Set([...beforeEdges, ...afterEdges])]
    .filter((key) => {
      const [source, target] = key.split('>')
      return affected.has(source!) && affected.has(target!)
    })
    .map((key) => {
      const [source, target] = key.split('>')
      const retained = beforeEdges.has(key) && afterEdges.has(key)
      return {
        source: source!,
        target: target!,
        state: retained ? 'retained' : afterEdges.has(key) ? 'added' : 'removed',
      }
    })
  return { nodes, edges }
}
