import type { AcceptanceCriterion } from '@/schemas/ac'
import type { AcModelCriterion } from './generation/model-criteria'

/** A criterion the assistant adds, or changes when `ref` names a saved one. */
export type AcRevisionItem = AcModelCriterion & { ref?: string | undefined }

export type AcRevisionResult =
  | { ok: true; criteria: AcceptanceCriterion[] }
  | { ok: false; errors: string[] }

/**
 * The criteria list an assistant revision asks for. Saved criteria it does not
 * name stay exactly as they are; one disappears only when listed for removal.
 */
export function composeAcRevision(input: {
  current: readonly AcceptanceCriterion[]
  criteria: readonly AcRevisionItem[]
  removeRefs: readonly string[]
  projectId: string
  nextDisplayNumber: number
  operationId: string
  sourcePrdRevision: string
  moduleTitleFor: (featureRef: string | null) => string
  nowIso: string
}): AcRevisionResult {
  const existingById = new Map(input.current.map((criterion) => [criterion.id, criterion]))
  const removed = new Set(input.removeRefs)
  for (const ref of removed) {
    if (!existingById.has(ref)) {
      return { ok: false, errors: [`Criterion reference "${ref}" does not exist.`] }
    }
  }

  const usedDisplayIds = new Set(input.current.map((criterion) => criterion.displayId))
  const revised = new Map<string, AcceptanceCriterion>()
  let nextNumber = input.nextDisplayNumber
  let order = Math.max(-1, ...input.current.map((criterion) => criterion.order))
  for (const [index, model] of input.criteria.entries()) {
    const existing = model.ref ? existingById.get(model.ref) : undefined
    if (model.ref && !existing) {
      return { ok: false, errors: [`Criterion reference "${model.ref}" does not exist.`] }
    }
    const id = existing?.id ?? `ac_${input.operationId}_${index + 1}`
    if (revised.has(id)) return { ok: false, errors: [`Duplicate criterion reference "${id}".`] }
    if (removed.has(id)) {
      return { ok: false, errors: [`Criterion "${id}" cannot be both changed and removed.`] }
    }
    let displayId = existing?.displayId
    while (!displayId) {
      const candidate = `AC-${String(nextNumber).padStart(3, '0')}`
      nextNumber += 1
      if (!usedDisplayIds.has(candidate)) displayId = candidate
    }
    usedDisplayIds.add(displayId)
    revised.set(id, {
      id,
      displayId,
      projectId: input.projectId,
      featureId: model.featureRef,
      moduleTitle: existing?.moduleTitle ?? input.moduleTitleFor(model.featureRef),
      sourceRequirementIds: [...model.requirementRefs],
      title: model.title,
      criterionKind: model.criterionKind,
      statement: model.statement,
      details: model.details,
      givenText: model.givenText,
      whenText: model.whenText,
      thenText: model.thenText,
      additionalConditions: model.additionalConditions.map((condition, conditionIndex) => ({
        id: `cond_${id}_${conditionIndex + 1}`,
        phase: condition.phase,
        text: condition.text,
      })),
      scenarioType: model.scenarioType,
      sourcePrdRevision: existing?.sourcePrdRevision ?? input.sourcePrdRevision,
      order: existing?.order ?? (order += 1),
      createdAt: existing?.createdAt ?? input.nowIso,
      updatedAt: input.nowIso,
    })
  }

  const kept = input.current
    .filter((criterion) => !removed.has(criterion.id))
    .map((criterion) => revised.get(criterion.id) ?? criterion)
  const added = [...revised.values()].filter((criterion) => !existingById.has(criterion.id))
  return { ok: true, criteria: [...kept, ...added] }
}
