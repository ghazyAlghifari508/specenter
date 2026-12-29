import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { ImplementationTask, TaskPhase } from '@/schemas/task'
import { collectDependencyIssues } from '../dependency-validation'
import {
  BUILD_MAX_ARTIFACT_BYTES,
  BUILD_MAX_MODEL_PHASES,
  BUILD_MAX_MODEL_TASKS,
  type BuildModelPlan,
} from './model-plan'

/**
 * Authoritative semantic validation and canonical construction for Build plans.
 *
 * The model proposes logical phases/tasks with temporary keys and references.
 * This module resolves those references against the canonical project sources
 * and constructs every server-owned field (identities, display ids, ordering,
 * initial status, review state, timestamps, provenance). Invalid references are
 * rejected, never fabricated into new features/criteria/requirements.
 */

export interface BuildRequirementReference {
  id: string
  text: string
}

export interface BuildDesignScreenReference {
  id: string
  name: string
  description?: string
  featureIds: readonly string[]
  acceptanceCriterionIds: readonly string[]
}

export interface BuildPlanValidationSource {
  projectId: string
  featureNodes: ReadonlyArray<Pick<FeatureHierarchyNode, 'id' | 'kind' | 'parentId' | 'title'>>
  requirements: ReadonlyArray<BuildRequirementReference>
  criteria: ReadonlyArray<AcceptanceCriterion>
  designScreens: ReadonlyArray<BuildDesignScreenReference>
  designVersionId?: string
}

export interface CanonicalBuildPlan {
  summary: string
  phases: TaskPhase[]
  tasks: ImplementationTask[]
  nextDisplayNumber: number
}

export type BuildPlanValidation =
  | { ok: true; plan: CanonicalBuildPlan }
  | { ok: false; errors: string[] }

const MAX_REPORTED_ERRORS = 20

function slugKey(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug.length > 0 ? slug.slice(0, 60) : 'phase'
}

function normalizeLookup(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function utf8Bytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length
}

export function validateAndBuildBuildPlan(
  model: BuildModelPlan,
  source: BuildPlanValidationSource,
  generatedAt: string,
): BuildPlanValidation {
  const errors: string[] = []
  const add = (message: string) => {
    if (errors.length < MAX_REPORTED_ERRORS && !errors.includes(message)) {
      errors.push(message)
    }
  }

  if (model.phases.length > BUILD_MAX_MODEL_PHASES) {
    add(`Plan at most ${BUILD_MAX_MODEL_PHASES} implementation phases.`)
  }
  if (model.tasks.length > BUILD_MAX_MODEL_TASKS) {
    add(`Plan at most ${BUILD_MAX_MODEL_TASKS} implementation tasks.`)
  }

  const featureById = new Map(
    source.featureNodes.filter((node) => node.kind === 'feature').map((node) => [node.id, node]),
  )
  const subfeatureById = new Map(
    source.featureNodes.filter((node) => node.kind === 'subfeature').map((node) => [node.id, node]),
  )
  const criterionIds = new Set(source.criteria.map((criterion) => criterion.id))
  const designScreenIds = new Set(source.designScreens.map((screen) => screen.id))
  const requirementById = new Map<string, BuildRequirementReference>()
  const requirementIdsByText = new Map<string, string[]>()
  for (const requirement of source.requirements) {
    requirementById.set(requirement.id, requirement)
    const key = normalizeLookup(requirement.text)
    requirementIdsByText.set(key, [...(requirementIdsByText.get(key) ?? []), requirement.id])
  }

  const phaseKeys = new Set<string>()
  const phaseTitles = new Set<string>()
  for (const phase of model.phases) {
    if (phaseKeys.has(phase.key)) add(`Duplicate phase key "${phase.key}".`)
    phaseKeys.add(phase.key)
    const title = normalizeLookup(phase.title)
    if (phaseTitles.has(title)) add(`Duplicate phase title "${phase.title}".`)
    phaseTitles.add(title)
  }

  const taskKeys = new Set<string>()
  for (const task of model.tasks) {
    if (taskKeys.has(task.key)) add(`Duplicate task key "${task.key}".`)
    taskKeys.add(task.key)
    if (!phaseKeys.has(task.phaseKey)) {
      add(`Task "${task.title}" references an unknown phase key "${task.phaseKey}".`)
    }
  }

  // Resolve references once so dependency keys can be validated against real tasks.
  interface ResolvedTask {
    featureIds: string[]
    subfeatureIds: string[]
    requirementIds: string[]
    criterionIds: string[]
    designScreenIds: string[]
  }
  const resolved = new Map<string, ResolvedTask>()
  for (const task of model.tasks) {
    const featureIds: string[] = []
    for (const featureId of unique(task.featureIds)) {
      if (!featureById.has(featureId)) {
        add(`Task "${task.title}" references an unknown feature id "${featureId}".`)
      } else {
        featureIds.push(featureId)
      }
    }
    const subfeatureIds: string[] = []
    const impliedFeatureIds = new Set<string>()
    for (const subfeatureId of unique(task.subfeatureIds)) {
      const subfeature = subfeatureById.get(subfeatureId)
      if (!subfeature) {
        add(`Task "${task.title}" references an unknown subfeature id "${subfeatureId}".`)
        continue
      }
      subfeatureIds.push(subfeatureId)
      if (subfeature.parentId && featureById.has(subfeature.parentId)) {
        impliedFeatureIds.add(subfeature.parentId)
      } else {
        add(`Subfeature "${subfeatureId}" is not attached to a canonical feature.`)
      }
    }
    if (featureIds.length > 0 && impliedFeatureIds.size > 0) {
      for (const implied of impliedFeatureIds) {
        if (!featureIds.includes(implied)) {
          add(
            `Task "${task.title}" references subfeatures of feature "${implied}" without referencing that feature.`,
          )
        }
      }
    }
    const finalFeatureIds = unique([...featureIds, ...impliedFeatureIds])
    const requirementIds: string[] = []
    for (const reference of unique(task.requirementIds)) {
      if (requirementById.has(reference)) {
        requirementIds.push(reference)
        continue
      }
      const matches = requirementIdsByText.get(normalizeLookup(reference)) ?? []
      if (matches.length === 1 && matches[0]) {
        requirementIds.push(matches[0])
      } else if (matches.length > 1) {
        add(`Requirement reference "${reference}" is ambiguous; use the exact requirement id.`)
      } else {
        add(`Task "${task.title}" references an unknown requirement "${reference}".`)
      }
    }
    const criterionReferences: string[] = []
    for (const criterionId of unique(task.criterionIds)) {
      if (!criterionIds.has(criterionId)) {
        add(`Task "${task.title}" references an unknown acceptance criterion "${criterionId}".`)
      } else {
        criterionReferences.push(criterionId)
      }
    }
    const screenReferences: string[] = []
    for (const screenId of unique(task.designScreenIds)) {
      if (!source.designVersionId || !designScreenIds.has(screenId)) {
        add(`Task "${task.title}" references an unknown Design screen "${screenId}".`)
      } else {
        screenReferences.push(screenId)
      }
    }
    resolved.set(task.key, {
      featureIds: finalFeatureIds,
      subfeatureIds,
      requirementIds: unique(requirementIds),
      criterionIds: unique(criterionReferences),
      designScreenIds: unique(screenReferences),
    })
  }

  for (const task of model.tasks) {
    const dependencies = unique(task.dependsOn)
    if (dependencies.length !== task.dependsOn.length) {
      add(`Task "${task.title}" lists a duplicate dependency.`)
    }
    for (const dependency of dependencies) {
      if (dependency === task.key) {
        add(`Task "${task.title}" cannot depend on itself.`)
      } else if (!taskKeys.has(dependency)) {
        add(`Task "${task.title}" depends on an unknown task key "${dependency}".`)
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  const nonEmptyPhaseKeys = new Set(model.tasks.map((task) => task.phaseKey))
  const orderedPhaseModels = model.phases.filter((phase) => nonEmptyPhaseKeys.has(phase.key))
  if (orderedPhaseModels.length === 0) {
    return { ok: false, errors: ['The plan contains no implementation phase with tasks.'] }
  }
  const phases: TaskPhase[] = orderedPhaseModels.map((phase, index) => ({
    id: `phase-${index + 1}`,
    order: index + 1,
    title: phase.title,
    ...(phase.description ? { description: phase.description } : {}),
  }))
  const phaseIdByKey = new Map(
    orderedPhaseModels.map((phase, index) => [phase.key, phases[index]!.id]),
  )
  const phaseGroupByKey = new Map(
    orderedPhaseModels.map((phase) => [phase.key, slugKey(phase.key)]),
  )

  const taskIdByKey = new Map<string, string>()
  model.tasks.forEach((task, index) => {
    taskIdByKey.set(task.key, `task_${String(index + 1).padStart(3, '0')}`)
  })

  const tasks: ImplementationTask[] = model.tasks.map((task, index) => {
    const resolvedTask = resolved.get(task.key)!
    const phaseId = phaseIdByKey.get(task.phaseKey)!
    const order = index + 1
    const designReferences = resolvedTask.designScreenIds.map((screenId) => ({
      designVersionId: source.designVersionId!,
      screenId,
      relationship:
        resolvedTask.featureIds.length > 0 || resolvedTask.subfeatureIds.length > 0
          ? ('implements' as const)
          : ('supports' as const),
    }))
    return {
      id: taskIdByKey.get(task.key)!,
      displayId: `T-${String(order).padStart(3, '0')}`,
      projectId: source.projectId,
      title: task.title,
      description: task.objective,
      groupId: phaseGroupByKey.get(task.phaseKey)!,
      phaseId,
      featureIds: [...resolvedTask.featureIds],
      subfeatureIds: [...resolvedTask.subfeatureIds],
      sourceRequirementIds: [...resolvedTask.requirementIds],
      sourceCriterionIds: [...resolvedTask.criterionIds],
      ...(designReferences.length > 0 ? { designReferences } : {}),
      prerequisiteTaskIds: unique(task.dependsOn).map((key) => taskIdByKey.get(key)!),
      priority: task.priority ?? 'medium',
      implementationScope: [...task.implementationScope],
      verificationRequirements: [...task.verificationRequirements],
      status: 'To do',
      reviewState: { required: false, reasons: [] },
      order,
      lastStatusUpdate: null,
      createdAt: generatedAt,
      updatedAt: generatedAt,
    }
  })

  const plan: CanonicalBuildPlan = {
    summary: model.summary,
    phases,
    tasks,
    nextDisplayNumber: tasks.length + 1,
  }
  if (utf8Bytes(plan) > BUILD_MAX_ARTIFACT_BYTES) {
    return {
      ok: false,
      errors: ['The generated Build plan exceeds the supported artifact size. Simplify the plan.'],
    }
  }
  return { ok: true, plan }
}

/** Canonical artifact bounds (manual additions are allowed up to these). */
export const BUILD_MAX_CANONICAL_TASKS = 200
export const BUILD_MAX_CANONICAL_PHASES = 24

/**
 * Full validation of an already-canonical task set after any mutation.
 * It re-checks identity uniqueness, phase membership, every canonical
 * reference and the complete dependency graph (not only the modified edge).
 */
export function validateCanonicalBuildTasks(
  tasks: readonly ImplementationTask[],
  phases: readonly TaskPhase[],
  source: BuildPlanValidationSource,
): string[] {
  const errors: string[] = []
  const add = (message: string) => {
    if (errors.length < MAX_REPORTED_ERRORS && !errors.includes(message)) errors.push(message)
  }
  if (tasks.length === 0) add('A Build plan must contain at least one task.')
  if (tasks.length > BUILD_MAX_CANONICAL_TASKS) {
    add(`A Build plan supports at most ${BUILD_MAX_CANONICAL_TASKS} tasks.`)
  }
  if (phases.length === 0) add('A Build plan must contain at least one implementation phase.')
  if (phases.length > BUILD_MAX_CANONICAL_PHASES) {
    add(`A Build plan supports at most ${BUILD_MAX_CANONICAL_PHASES} phases.`)
  }

  const phaseIds = new Set<string>()
  const phaseOrders = new Set<number>()
  for (const phase of phases) {
    if (phaseIds.has(phase.id)) add(`Duplicate phase identity ${phase.id}.`)
    if (phaseOrders.has(phase.order)) add(`Duplicate phase order ${phase.order}.`)
    if (phase.order < 1) add(`Phase ${phase.id} has an invalid order.`)
    phaseIds.add(phase.id)
    phaseOrders.add(phase.order)
  }

  const featureById = new Map(
    source.featureNodes.filter((node) => node.kind === 'feature').map((node) => [node.id, node]),
  )
  const subfeatureById = new Map(
    source.featureNodes.filter((node) => node.kind === 'subfeature').map((node) => [node.id, node]),
  )
  const criterionIds = new Set(source.criteria.map((criterion) => criterion.id))
  const requirementIds = new Set(source.requirements.map((requirement) => requirement.id))
  const designScreenIds = new Set(source.designScreens.map((screen) => screen.id))

  for (const task of tasks) {
    if (task.projectId !== source.projectId) {
      add(`Task ${task.id} belongs to another project.`)
    }
    if (!task.phaseId || !phaseIds.has(task.phaseId)) {
      add(`Task ${task.displayId} references a missing implementation phase.`)
    }
    for (const featureId of task.featureIds) {
      if (!featureById.has(featureId)) add(`Task ${task.displayId} references an unknown feature.`)
    }
    for (const subfeatureId of task.subfeatureIds ?? []) {
      const subfeature = subfeatureById.get(subfeatureId)
      if (!subfeature) {
        add(`Task ${task.displayId} references an unknown subfeature.`)
      } else if (subfeature.parentId && !task.featureIds.includes(subfeature.parentId)) {
        add(`Task ${task.displayId} omits the feature owning its subfeature.`)
      }
    }
    for (const requirementId of task.sourceRequirementIds) {
      if (!requirementIds.has(requirementId)) {
        add(`Task ${task.displayId} references a requirement that is not in the Spec.`)
      }
    }
    for (const criterionId of task.sourceCriterionIds) {
      if (!criterionIds.has(criterionId)) {
        add(`Task ${task.displayId} references an acceptance criterion that is not committed.`)
      }
    }
    for (const reference of task.designReferences ?? []) {
      if (!source.designVersionId || reference.designVersionId !== source.designVersionId) {
        add(`Task ${task.displayId} references a Design version that is not the committed source.`)
      }
      if (!designScreenIds.has(reference.screenId)) {
        add(`Task ${task.displayId} references an unknown Design screen.`)
      }
    }
  }

  for (const issue of collectDependencyIssues(tasks, source.projectId)) {
    add(issue.message)
  }
  return errors
}
