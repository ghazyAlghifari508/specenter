import type { ImplementationTask, TaskPlanChange, TaskWorkspaceState } from '@/schemas/task'
import { allocateTaskIdentities } from '../task-commands'
import {
  validateAndBuildBuildPlan,
  validateCanonicalBuildTasks,
  type BuildPlanValidationSource,
} from './build-plan'
import type { BuildModelRevision, BuildModelTask } from './model-plan'

export type BuildRevisionResult =
  | { ok: true; changes: TaskPlanChange[] }
  | { ok: false; errors: string[] }

/** A saved task reduced to what a revised task needs in order to depend on it. */
function placeholder(task: ImplementationTask): BuildModelTask {
  return {
    key: task.id,
    phaseKey: task.phaseId ?? '',
    title: task.title,
    objective: task.description,
    implementationScope: [],
    verificationRequirements: [],
    featureIds: [],
    subfeatureIds: [],
    requirementIds: [],
    criterionIds: [],
    designScreenIds: [],
    dependsOn: [],
  }
}

function sameTask(left: ImplementationTask, right: ImplementationTask): boolean {
  return JSON.stringify({ ...left, updatedAt: '' }) === JSON.stringify({ ...right, updatedAt: '' })
}

/**
 * Turns an assistant revision into reviewable changes. Only tasks the revision
 * names are touched: saved tasks it leaves out stay exactly as they are, and a
 * task disappears only when its id is listed for removal.
 */
export function composeBuildRevision(input: {
  workspace: TaskWorkspaceState
  revision: BuildModelRevision
  source: BuildPlanValidationSource
  operationId: string
  nowIso: string
}): BuildRevisionResult {
  const { workspace, revision, source, operationId, nowIso } = input
  const phases = workspace.phases ?? []
  const phaseIds = new Set(phases.map((phase) => phase.id))
  const existingById = new Map(workspace.tasks.map((task) => [task.id, task]))
  const removed = new Set(revision.removeTaskIds)

  const errors: string[] = []
  for (const id of removed) {
    if (!existingById.has(id)) errors.push(`Cannot remove the unknown task "${id}".`)
  }
  for (const task of revision.tasks) {
    if (removed.has(task.key)) {
      errors.push(`Task "${task.title}" cannot be both changed and removed.`)
    }
    if (!phaseIds.has(task.phaseKey)) {
      errors.push(`Task "${task.title}" must use an existing phase id, not "${task.phaseKey}".`)
    }
  }
  if (errors.length > 0) return { ok: false, errors }

  const revisedKeys = new Set(revision.tasks.map((task) => task.key))
  const kept = workspace.tasks.filter((task) => !removed.has(task.id) && !revisedKeys.has(task.id))
  // Reference and dependency checks are the ones a generated plan goes through.
  const built = validateAndBuildBuildPlan(
    {
      summary: 'Revision',
      phases: phases.map((phase) => ({ key: phase.id, title: phase.title })),
      tasks: [...kept.map(placeholder), ...revision.tasks],
    },
    source,
    nowIso,
  )
  if (!built.ok) return { ok: false, errors: built.errors }

  const newCount = revision.tasks.filter((task) => !existingById.has(task.key)).length
  const identities = allocateTaskIdentities(workspace, newCount)
  let cursor = 0
  const assigned = revision.tasks.map((task) => {
    const existing = existingById.get(task.key)
    if (existing) return { id: existing.id, displayId: existing.displayId }
    const identity = { id: identities.ids[cursor]!, displayId: identities.displayIds[cursor]! }
    cursor += 1
    return identity
  })
  const realIds = [...kept.map((task) => task.id), ...assigned.map((identity) => identity.id)]
  const realIdByBuiltId = new Map(built.plan.tasks.map((task, index) => [task.id, realIds[index]!]))

  let order = Math.max(0, ...workspace.tasks.map((task) => task.order ?? 0))
  const revised = revision.tasks.map((modelTask, index): ImplementationTask => {
    const draft = built.plan.tasks[kept.length + index]!
    const existing = existingById.get(modelTask.key)
    const groupId =
      existing && existing.phaseId === modelTask.phaseKey
        ? existing.groupId
        : (workspace.tasks.find((task) => task.phaseId === modelTask.phaseKey)?.groupId ??
          draft.groupId)
    return {
      ...(existing ?? draft),
      ...assigned[index]!,
      projectId: workspace.projectId,
      title: draft.title,
      description: draft.description,
      phaseId: modelTask.phaseKey,
      groupId,
      featureIds: draft.featureIds,
      subfeatureIds: draft.subfeatureIds ?? [],
      sourceRequirementIds: draft.sourceRequirementIds,
      sourceCriterionIds: draft.sourceCriterionIds,
      // A revision that names no screen keeps the ones the task already has.
      ...(draft.designReferences ? { designReferences: draft.designReferences } : {}),
      prerequisiteTaskIds: draft.prerequisiteTaskIds.map((id) => realIdByBuiltId.get(id)!),
      priority: modelTask.priority ?? existing?.priority ?? 'medium',
      implementationScope: draft.implementationScope,
      verificationRequirements: draft.verificationRequirements,
      order: existing?.order ?? (order += 1),
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    }
  })

  const released = kept
    .filter((task) => task.prerequisiteTaskIds.some((id) => removed.has(id)))
    .map((task) => ({
      ...task,
      prerequisiteTaskIds: task.prerequisiteTaskIds.filter((id) => !removed.has(id)),
      updatedAt: nowIso,
    }))
  const nextById = new Map(
    [...kept, ...released, ...revised].map((task) => [task.id, task] as const),
  )
  const invalid = validateCanonicalBuildTasks([...nextById.values()], phases, source)
  if (invalid.length > 0) return { ok: false, errors: invalid }

  const changes: TaskPlanChange[] = []
  for (const task of workspace.tasks) {
    if (removed.has(task.id)) {
      changes.push({
        id: `${operationId}_remove_${task.id}`,
        kind: 'remove',
        targetTaskId: task.id,
        description: `Remove ${task.displayId} — ${task.title}.`,
      })
    }
  }
  for (const task of [...released, ...revised]) {
    const existing = existingById.get(task.id)
    if (existing && sameTask(existing, task)) continue
    const kind = existing ? 'modify' : 'add'
    changes.push({
      id: `${operationId}_${kind}_${task.id}`,
      kind,
      targetTaskId: task.id,
      task,
      description: `${existing ? 'Update' : 'Add'} ${task.displayId} — ${task.title}.`,
    })
  }
  return { ok: true, changes }
}
