import { z } from 'zod'
import { TaskPrioritySchema, type ImplementationTask } from '@/schemas/task'
import { wouldCreateCycle } from '../dependency-validation'
import type { BuildPlanValidationSource } from './build-plan'
import {
  BUILD_MAX_SCOPE_ITEMS,
  BUILD_MAX_SHORT_TEXT_CHARS,
  BUILD_MAX_TASK_DEPENDENCIES,
  BUILD_MAX_TASK_REFERENCES,
  BUILD_MAX_TEXT_CHARS,
} from './model-plan'
import { BUILD_PROGRESS_LIMITS, type BuildFeatureScope } from './provisional-plan'

/**
 * Task planning for one canonical feature. The model writes task content and
 * names the canonical node each task implements; it never supplies hierarchy,
 * edges, positions or identities. A task without a valid parent of this feature
 * is rejected here and is never attached anywhere else.
 */

const referenceIds = z.array(z.string().min(1).max(200)).max(BUILD_MAX_TASK_REFERENCES).default([])

const textLines = z
  .array(z.string().trim().min(1).max(BUILD_MAX_SHORT_TEXT_CHARS))
  .min(1)
  .max(BUILD_MAX_SCOPE_ITEMS)

export const BuildFeatureTaskSchema = z.object({
  key: z.string().trim().min(1).max(100),
  /** Canonical subfeature, or the feature itself when it has no subfeatures. */
  parentId: z.string().trim().min(1).max(200),
  title: z.string().trim().min(3).max(200),
  objective: z.string().trim().min(10).max(BUILD_MAX_TEXT_CHARS),
  implementationScope: textLines,
  verificationRequirements: textLines,
  priority: TaskPrioritySchema.optional(),
  requirementIds: referenceIds,
  criterionIds: referenceIds,
  designScreenIds: referenceIds,
  dependsOn: z.array(z.string().min(1).max(300)).max(BUILD_MAX_TASK_DEPENDENCIES).default([]),
})
export type BuildFeatureTask = z.infer<typeof BuildFeatureTaskSchema>

export type BuildTaskRejection =
  | 'malformed'
  | 'unknown-parent'
  | 'foreign-parent'
  | 'wrong-parent-kind'
  | 'duplicate-key'
  | 'over-limit'

/** A validated task; its display number is assigned when it joins the plan. */
export type PlannedBuildTask = Omit<ImplementationTask, 'displayId'>

export interface FeatureTaskPlan {
  /** Every valid task, whether or not the response as a whole is complete. */
  tasks: PlannedBuildTask[]
  /** What the model has to correct; empty for a complete response. */
  issues: string[]
  rejected: BuildTaskRejection[]
  /** Optional references and dependencies removed because they do not exist. */
  droppedReferences: number
  /** Whether every subfeature (or the feature itself) now has a task. */
  covered: boolean
}

/** Tasks of one feature are spaced so later features always sort after them. */
const FEATURE_ORDER_SPAN = 1_000
const MAX_REPORTED_ISSUES = 12
/** Plan size that stays readable and that AI revisions can still rewrite. */
const PREFERRED_PLAN_TASKS = 80

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

/** Stable identity: the same key planned for the same feature is the same task. */
export function assignBuildTaskId(featureId: string, key: string): string {
  return `task_${featureId}_${slug(key) || 'task'}`
}

/** Canonical nodes of a feature that need tasks. */
export function buildTaskParentIds(feature: BuildFeatureScope): string[] {
  return feature.subfeatures.length > 0
    ? feature.subfeatures.map((subfeature) => subfeature.id)
    : [feature.id]
}

function coveredParentIds(
  feature: BuildFeatureScope,
  tasks: ReadonlyArray<Pick<ImplementationTask, 'featureIds' | 'subfeatureIds'>>,
): Set<string> {
  return new Set(
    tasks
      .filter((task) => task.featureIds.includes(feature.id))
      .flatMap((task) => (task.subfeatureIds?.length ? task.subfeatureIds : [feature.id])),
  )
}

/** Parents of a feature that have no task yet, in canonical order. */
export function uncoveredBuildParentIds(
  feature: BuildFeatureScope,
  tasks: ReadonlyArray<Pick<ImplementationTask, 'featureIds' | 'subfeatureIds'>>,
): string[] {
  const covered = coveredParentIds(feature, tasks)
  return buildTaskParentIds(feature).filter((id) => !covered.has(id))
}

/**
 * Task allowance per feature. Every parent can always have one task, and the
 * allowances together never exceed what a Build plan can hold. Null when the
 * Scope itself is larger than that.
 */
export function allocateFeatureTaskLimits(
  features: readonly BuildFeatureScope[],
): Map<string, number> | null {
  const required = features.reduce((sum, feature) => sum + buildTaskParentIds(feature).length, 0)
  if (features.length === 0 || required > BUILD_PROGRESS_LIMITS.maxTasks) return null
  const spareIn = (limit: number) => Math.floor((limit - required) / features.length)
  const extra = Math.min(
    spareIn(BUILD_PROGRESS_LIMITS.maxTasks),
    Math.max(2, Math.min(6, spareIn(PREFERRED_PLAN_TASKS))),
  )
  return new Map(
    features.map((feature) => [feature.id, buildTaskParentIds(feature).length + extra]),
  )
}

/** The provider sometimes returns the task array itself instead of `{ tasks }`. */
function rawTasksOf(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw
  const parsed = z.object({ tasks: z.array(z.unknown()) }).safeParse(raw)
  return parsed.success ? parsed.data.tasks : null
}

function rejectParent(
  parentId: string,
  feature: BuildFeatureScope,
  source: BuildPlanValidationSource,
): BuildTaskRejection | null {
  if (buildTaskParentIds(feature).includes(parentId)) return null
  const node = source.featureNodes.find((candidate) => candidate.id === parentId)
  if (!node) return 'unknown-parent'
  if (node.id === feature.id || node.kind === 'project' || node.kind === 'module') {
    return 'wrong-parent-kind'
  }
  return 'foreign-parent'
}

/**
 * Validates one model response for one feature. Valid tasks survive invalid
 * neighbours, so a response that is only partly usable is not lost.
 */
export function planFeatureTasks(input: {
  raw: unknown
  feature: BuildFeatureScope
  source: BuildPlanValidationSource
  /** Tasks already in the plan, including earlier ones of this feature. */
  planned: readonly ImplementationTask[]
  maxTasks: number
  generatedAt: string
  /** Criteria that belong to no single feature and that this one must establish. */
  requiredCriterionIds?: readonly string[]
}): FeatureTaskPlan {
  const { feature, source, planned, generatedAt } = input
  const issues: string[] = []
  const rejected: BuildTaskRejection[] = []
  let droppedReferences = 0
  const report = (message: string) => {
    if (issues.length < MAX_REPORTED_ISSUES && !issues.includes(message)) issues.push(message)
  }
  const reject = (reason: BuildTaskRejection, message: string) => {
    rejected.push(reason)
    report(message)
  }

  const plannedById = new Map(planned.map((task) => [task.id, task]))
  const own = planned.filter((task) => task.featureIds.includes(feature.id))
  const accepted = new Map<string, BuildFeatureTask>()
  const rawTasks = rawTasksOf(input.raw)
  if (!rawTasks) report('Return one object with a "tasks" array.')
  const allowed = buildTaskParentIds(feature).join(', ')
  for (const [index, rawTask] of (rawTasks ?? []).entries()) {
    const parsed = BuildFeatureTaskSchema.safeParse(rawTask)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const path = issue?.path.map(String).join('.')
      reject('malformed', `Task ${index + 1}${path ? ` ${path}` : ''}: ${issue?.message}`)
      continue
    }
    const task = parsed.data
    const invalidParent = rejectParent(task.parentId, feature, source)
    if (invalidParent) {
      reject(invalidParent, `Task "${task.key}" must use one of these parentId values: ${allowed}.`)
      continue
    }
    const id = assignBuildTaskId(feature.id, task.key)
    if (plannedById.has(id)) continue
    if (accepted.has(id)) {
      reject('duplicate-key', `Task key "${task.key}" is used more than once.`)
      continue
    }
    if (own.length + accepted.size >= input.maxTasks) {
      reject('over-limit', `Plan at most ${input.maxTasks - own.length} tasks for this feature.`)
      continue
    }
    accepted.set(id, task)
  }

  const requirementIds = new Set(source.requirements.map((requirement) => requirement.id))
  const criterionIds = new Set(source.criteria.map((criterion) => criterion.id))
  const screenIds = new Set(source.designScreens.map((screen) => screen.id))
  const keepKnown = (references: readonly string[], known: ReadonlySet<string>): string[] => {
    const unique = [...new Set(references)]
    const kept = unique.filter((id) => known.has(id))
    droppedReferences += unique.length - kept.length
    return kept
  }

  const firstOrder =
    own.reduce(
      (highest, task) => Math.max(highest, task.order),
      feature.index * FEATURE_ORDER_SPAN,
    ) + 1
  const built = [...accepted].map(([id, task], index): ImplementationTask => {
    const designReferences = source.designVersionId
      ? keepKnown(task.designScreenIds, screenIds).map((screenId) => ({
          designVersionId: source.designVersionId!,
          screenId,
          relationship: 'implements' as const,
        }))
      : []
    return {
      id,
      displayId: '',
      projectId: source.projectId,
      title: task.title,
      description: task.objective,
      groupId: slug(feature.areaTitle) || feature.phaseId,
      phaseId: feature.phaseId,
      featureIds: [feature.id],
      subfeatureIds: task.parentId === feature.id ? [] : [task.parentId],
      sourceRequirementIds: keepKnown(task.requirementIds, requirementIds),
      sourceCriterionIds: keepKnown(task.criterionIds, criterionIds),
      ...(designReferences.length > 0 ? { designReferences } : {}),
      prerequisiteTaskIds: [],
      priority: task.priority ?? 'medium',
      implementationScope: task.implementationScope,
      verificationRequirements: task.verificationRequirements,
      status: 'To do',
      reviewState: { required: false, reasons: [] },
      order: firstOrder + index,
      lastStatusUpdate: null,
      createdAt: generatedAt,
      updatedAt: generatedAt,
    }
  })

  // A dependency names a task of this response by key or an already planned task
  // by id. Planned tasks never wait for this feature, so only dependencies inside
  // this response could close a cycle.
  const graph = [...planned, ...built]
  for (const task of built) {
    for (const reference of new Set(accepted.get(task.id)?.dependsOn ?? [])) {
      const ownId = assignBuildTaskId(feature.id, reference)
      const target = accepted.has(ownId) || plannedById.has(ownId) ? ownId : reference
      if (!accepted.has(target) && !plannedById.has(target)) {
        droppedReferences += 1
      } else if (wouldCreateCycle(graph, task.id, target)) {
        report(`Task "${accepted.get(task.id)?.key}" closes a dependency cycle.`)
      } else {
        task.prerequisiteTaskIds.push(target)
      }
    }
  }

  const missing = uncoveredBuildParentIds(feature, [...own, ...built])
  if (missing.length > 0) report(`Plan at least one task for: ${missing.join(', ')}.`)
  // Reported for repair, but the feature itself stays covered: a plan that never
  // links them is still usable.
  const linked = new Set(graph.flatMap((task) => task.sourceCriterionIds))
  const unlinked = (input.requiredCriterionIds ?? []).filter((id) => !linked.has(id))
  if (unlinked.length > 0) {
    report(
      `List these ids in criterionIds of the task that establishes them: ${unlinked.join(', ')}.`,
    )
  }
  return {
    tasks: built.map(({ displayId: _displayId, ...task }) => task),
    issues,
    rejected,
    droppedReferences,
    covered: missing.length === 0,
  }
}

/** Generated tasks that are not attached to exactly one valid parent of the Scope. */
export function findMisplacedBuildTasks(
  tasks: readonly ImplementationTask[],
  features: readonly BuildFeatureScope[],
): ImplementationTask[] {
  const byId = new Map(features.map((feature) => [feature.id, feature]))
  return tasks.filter((task) => {
    const feature = task.featureIds.length === 1 ? byId.get(task.featureIds[0]!) : undefined
    if (!feature) return true
    const parents = task.subfeatureIds?.length ? task.subfeatureIds : [feature.id]
    return parents.length !== 1 || !buildTaskParentIds(feature).includes(parents[0]!)
  })
}
