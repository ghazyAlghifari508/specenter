import {
  createAcWorkspaceFromGeneration,
  normalizeAcWorkspace,
} from '@/features/ac/domain/criteria'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { ProjectRecord } from '@/schemas/project'
import type { ImplementationTask } from '@/schemas/task'

/**
 * R39.2 — contextual requirement traceability. Resolves a task's canonical
 * `sourceCriterionIds` against the current project's committed Acceptance
 * Criteria. Read-only projection: this never mutates the task, the AC
 * artifact, or anything persisted.
 */
export interface TaskCriteriaResolution {
  /** `'ready'` once a committed AC collection is available; otherwise the
   * source artifact is unavailable (still loading or absent) and references
   * must not be reported as missing. */
  status: 'ready' | 'unavailable'
  /** Successfully resolved criteria, deduplicated and in canonical document order. */
  criteria: AcceptanceCriterion[]
  /** Referenced ids (deduplicated, first-reference order) with no matching
   * criterion in the current project's committed AC document. */
  missingCriterionIds: string[]
  /** Every referenced id, deduplicated in first-reference order. */
  referencedCriterionIds: string[]
}

type CommittedCriteriaProject = Pick<
  ProjectRecord,
  'id' | 'acWorkspaceState' | 'acceptanceCriteriaGenerationResult'
>

/**
 * The current project's committed criteria, reusing the AC Workspace's own
 * initialization/normalization path: a committed AC workspace wins; a legacy
 * project holding only a generation result goes through the same
 * `createAcWorkspaceFromGeneration` the AC Workspace seeds itself from, so
 * criterion identities match the canonical document exactly. Returns
 * `undefined` when no committed AC artifact exists yet.
 */
export function getCommittedCriteria(
  project: CommittedCriteriaProject,
  featureNodes: readonly FeatureHierarchyNode[] = [],
): AcceptanceCriterion[] | undefined {
  if (project.acWorkspaceState) {
    return normalizeAcWorkspace(project.acWorkspaceState, project.id).criteria
  }
  if (project.acceptanceCriteriaGenerationResult) {
    return createAcWorkspaceFromGeneration(
      project.id,
      project.acceptanceCriteriaGenerationResult,
      undefined,
      featureNodes,
    ).criteria
  }
  return undefined
}

/**
 * Resolves one task's criterion references against a committed collection.
 * Identity is always the canonical `AcceptanceCriterion.id` within the given
 * project; display ids are presentation-only and never used for lookup.
 * Repeated references collapse to one entry, resolved criteria follow the
 * canonical document order (`order`, then collection position), and
 * unresolvable references are reported — never silently dropped or repaired.
 */
export function resolveTaskCriteria(
  task: Pick<ImplementationTask, 'sourceCriterionIds'>,
  criteria: readonly AcceptanceCriterion[] | undefined,
  projectId?: string | null,
): TaskCriteriaResolution {
  const referencedCriterionIds = [...new Set(task.sourceCriterionIds)]
  if (!criteria) {
    return {
      status: 'unavailable',
      criteria: [],
      missingCriterionIds: [],
      referencedCriterionIds,
    }
  }

  const byId = new Map<string, { criterion: AcceptanceCriterion; index: number }>()
  criteria.forEach((criterion, index) => {
    if (projectId && criterion.projectId !== projectId) {
      return
    }
    if (!byId.has(criterion.id)) {
      byId.set(criterion.id, { criterion, index })
    }
  })

  const resolved: { criterion: AcceptanceCriterion; index: number }[] = []
  const missingCriterionIds: string[] = []
  for (const id of referencedCriterionIds) {
    const entry = byId.get(id)
    if (entry) {
      resolved.push(entry)
    } else {
      missingCriterionIds.push(id)
    }
  }

  resolved.sort(
    (left, right) => left.criterion.order - right.criterion.order || left.index - right.index,
  )

  return {
    status: 'ready',
    criteria: resolved.map((entry) => entry.criterion),
    missingCriterionIds,
    referencedCriterionIds,
  }
}
