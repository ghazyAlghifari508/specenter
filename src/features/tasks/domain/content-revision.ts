import { stableJson } from '@/lib/stable-json'
import type {
  ImplementationTask,
  TaskImplementationStatus,
  TaskPhase,
  TaskWorkspaceSource,
} from '@/schemas/task'

/**
 * Canonical Build revision identities.
 *
 * Three independent responsibilities are versioned separately:
 * - plan content (tasks, phases, display identities) -> `planRevision`
 * - implementation progress (status/provenance, board ordering) -> `progressRevision`
 * - layout/presentation (positions, viewport, active view, selection)
 *
 * Every responsibility also has a monotonic integer write revision in
 * PostgreSQL for optimistic concurrency. A digest is never used as a write
 * precondition by itself.
 */

function stableDigest(value: string): string {
  let low = 0x811c9dc5
  let high = 0x01000193
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    low = Math.imul(low ^ code, 0x01000193) >>> 0
    high = Math.imul(high ^ (code + index), 0x85ebca6b) >>> 0
  }
  return `${low.toString(16).padStart(8, '0')}${high.toString(16).padStart(8, '0')}`
}

/** Semantic digest of the implementation plan (progress and layout excluded). */
export function computeTaskPlanContentDigest(
  tasks: readonly ImplementationTask[],
  phases: readonly TaskPhase[],
): string {
  return `pb_${stableDigest(
    stableJson({
      phases: [...phases]
        .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
        .map((phase) => ({ id: phase.id, order: phase.order, title: phase.title })),
      tasks: [...tasks]
        .sort((left, right) => left.id.localeCompare(right.id))
        .map((task) => ({
          id: task.id,
          displayId: task.displayId,
          title: task.title,
          description: task.description,
          groupId: task.groupId,
          phaseId: task.phaseId ?? null,
          featureIds: [...task.featureIds].sort(),
          subfeatureIds: [...(task.subfeatureIds ?? [])].sort(),
          sourceRequirementIds: [...task.sourceRequirementIds].sort(),
          sourceCriterionIds: [...task.sourceCriterionIds].sort(),
          prerequisiteTaskIds: [...task.prerequisiteTaskIds].sort(),
          priority: task.priority ?? null,
          implementationScope: task.implementationScope,
          verificationRequirements: task.verificationRequirements,
          designReferences: [...(task.designReferences ?? [])]
            .map((reference) => `${reference.designVersionId}:${reference.screenId}`)
            .sort(),
        })),
    }),
  )}`
}

/** Semantic digest of implementation progress only. */
export function computeTaskProgressDigest(tasks: readonly ImplementationTask[]): string {
  return `prg_${stableDigest(
    stableJson(
      [...tasks]
        .sort((left, right) => left.id.localeCompare(right.id))
        .map((task) => ({
          id: task.id,
          status: task.status,
          updatedAt: task.lastStatusUpdate?.updatedAt ?? null,
          source: task.lastStatusUpdate?.source ?? null,
        })),
    ),
  )}`
}

function bumpRevision(revision: string, prefix: string): string {
  const match = revision.match(new RegExp(`^${prefix}-(\\d+)$`))
  return match ? `${prefix}-${Number(match[1]) + 1}` : `${prefix}-1`
}

export function bumpTaskPlanRevision(revision: string): string {
  return bumpRevision(revision, 'plan')
}

export function bumpTaskProgressRevision(revision: string): string {
  return bumpRevision(revision, 'progress')
}

export function nextTaskVersionId(projectId: string, current: string): string {
  const match = /_(\d+)$/.exec(current)
  const parsed = match ? Number.parseInt(match[1]!, 10) : Number.NaN
  const next = Number.isFinite(parsed) && parsed > 0 ? parsed + 1 : 2
  return `taskver_${projectId}_${next}`
}

const TASK_STATUSES: readonly TaskImplementationStatus[] = [
  'To do',
  'In progress',
  'In review',
  'Done',
]

/** Deterministic board ordering: previous order within each status, then task order. */
export function rebuildKanbanOrder(
  tasks: readonly ImplementationTask[],
  previous?: Partial<Record<TaskImplementationStatus, readonly string[]>>,
): Record<TaskImplementationStatus, string[]> {
  const order: Record<TaskImplementationStatus, string[]> = {
    'To do': [],
    'In progress': [],
    'In review': [],
    Done: [],
  }
  const rank = new Map<string, number>()
  for (const status of TASK_STATUSES) {
    ;(previous?.[status] ?? []).forEach((id, index) => rank.set(id, index))
  }
  for (const task of [...tasks].sort((left, right) => left.order - right.order)) {
    order[task.status].push(task.id)
  }
  for (const status of TASK_STATUSES) {
    order[status].sort((left, right) => (rank.get(left) ?? 0) - (rank.get(right) ?? 0))
  }
  return order
}

/** Fingerprint of the plan's captured upstream sources (for review acknowledgment). */
export function computeBuildSourceFingerprint(source: TaskWorkspaceSource): string {
  return stableDigest(
    stableJson({
      prdRevision: source.prdRevision,
      acRevision: source.acRevision,
      featureRevision: source.featureRevision,
      stackRevision: source.stackRevision,
      designRevision: source.designRevision ?? null,
    }),
  )
}

/**
 * Whether a Build plan's captured sources are meaningfully out of date.
 *
 * The Spec comparison uses the meaningful requirement revision: a
 * presentational-only Spec change is not a planning change. AC revision,
 * feature hierarchy revision, stack revision and the applicable Design content
 * version are already semantic.
 */
export function buildSourceNeedsReview(
  captured: {
    specificationMeaningfulRevision: string
    acceptanceCriteriaRevision: string
    featureHierarchyRevision: string
    techStackRevision: string
    designVersionId?: string
  },
  current: {
    prdMeaningfulRevision: string
    acRevision: string
    featureRevision: string
    stackRevision: string
    designVersionId?: string
  },
): boolean {
  return (
    captured.specificationMeaningfulRevision !== current.prdMeaningfulRevision ||
    captured.acceptanceCriteriaRevision !== current.acRevision ||
    captured.featureHierarchyRevision !== current.featureRevision ||
    captured.techStackRevision !== current.stackRevision ||
    (captured.designVersionId ?? null) !== (current.designVersionId ?? null)
  )
}
