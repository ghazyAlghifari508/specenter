import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  getOrderedChildren,
  getOrderedModules,
  sortNodesByCanonicalOrder,
} from '@/features/feature-canvas/domain/hierarchy-selectors'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import { buildHierarchyIndex, resolveFeatureId } from '@/features/ac/domain/criteria'
import { resolveDesignApplicability } from '@/features/projects/domain/artifact-availability'
import type { ProjectRecord } from '@/schemas/project'
import type { ImplementationTask } from '@/schemas/task'
import { getCommittedCriteria } from './task-criteria'

/**
 * R39.5 — Requirement Coverage read model.
 *
 * A derived projection over the canonical planning artifacts (Scope hierarchy,
 * Spec section mappings, committed Acceptance Criteria, committed Design
 * screens, canonical Build tasks). It persists nothing, mutates nothing, and
 * never treats a planning reference as implementation or test success:
 * coverage is structural traceability only (§4, §14, §29).
 */

export type CoverageState =
  | 'linked'
  | 'missing'
  | 'not-applicable'
  | 'not-generated'
  | 'unavailable'
  | 'needs-review'

export type CoverageArtifactKind = 'spec' | 'ac' | 'design' | 'build'

export type CoverageSourceTarget =
  | { artifact: 'spec'; sectionId: string }
  | { artifact: 'ac'; criterionId: string }
  | { artifact: 'design'; screenId: string }
  | { artifact: 'build'; taskId: string }
  | { artifact: 'scope'; featureId: string }

export interface CoverageEvidenceItem {
  id: string
  label: string
  /** How the relationship was established; indirect links stay distinguishable. */
  relation: 'direct' | 'indirect' | 'verification-only'
  note?: string
  target?: CoverageSourceTarget
}

export interface CoverageCell {
  artifact: CoverageArtifactKind
  state: CoverageState
  evidence: CoverageEvidenceItem[]
  note?: string
}

export interface CoverageSubfeatureRow {
  subfeatureId: string
  title: string
  /** Explicit subfeature-level Build evidence; undefined when no artifact
   * supports subfeature relationships (spec says distinguish unavailable). */
  buildState: 'linked' | 'missing' | 'unavailable'
  buildEvidence: CoverageEvidenceItem[]
}

export interface CoverageCriterionEvidence {
  criterionId: string
  displayId: string
  title: string
  indirect: boolean
  hasImplementationReference: boolean
  verificationOnly: boolean
}

export interface CoverageFeatureRow {
  featureId: string
  title: string
  description: string
  moduleId: string | null
  moduleTitle: string
  spec: CoverageCell
  ac: CoverageCell
  design: CoverageCell
  build: CoverageCell
  fullyLinked: boolean
  hasGap: boolean
  subfeatures: CoverageSubfeatureRow[]
  criterionEvidence: CoverageCriterionEvidence[]
}

export interface CoverageModuleGroup {
  moduleId: string | null
  moduleTitle: string
  features: CoverageFeatureRow[]
}

export interface PlanningGap {
  id: string
  category:
    | 'missing-spec'
    | 'stale-spec-mapping'
    | 'missing-ac'
    | 'criterion-without-task'
    | 'missing-design'
    | 'design-applicability-unknown'
    | 'missing-build'
    | 'verification-only-build'
    | 'task-missing-criterion'
    | 'task-missing-design-screen'
    | 'needs-review'
    | 'not-generated'
    | 'unlinked-criteria'
  title: string
  message: string
  featureId?: string
  artifact?: CoverageArtifactKind
}

export interface ExcludedReferenceConflict {
  exclusionId: string
  title: string
  featureTitle: string
  message: string
  counts: { spec: number; ac: number; design: number; build: number }
}

export interface RequirementCoverageModel {
  status: 'ready' | 'unavailable'
  unavailableReason?: string
  populationSource: 'scope-hierarchy' | 'legacy-handoff' | 'unavailable'
  groups: CoverageModuleGroup[]
  features: CoverageFeatureRow[]
  summary: {
    totalFeatures: number
    fullyLinkedCount: number
    withGapsCount: number
    summaryText: string
    notGeneratedArtifacts: CoverageArtifactKind[]
  }
  gaps: PlanningGap[]
  excludedConflicts: ExcludedReferenceConflict[]
  revisionNotices: string[]
}

export const COVERAGE_STATE_INDICATORS: Record<CoverageState, { symbol: string; label: string }> = {
  linked: { symbol: '✓', label: 'Linked' },
  missing: { symbol: '—', label: 'Missing' },
  'not-applicable': { symbol: 'N/A', label: 'Not applicable' },
  'not-generated': { symbol: '·', label: 'Not generated' },
  unavailable: { symbol: '?', label: 'Unavailable' },
  'needs-review': { symbol: '!', label: 'Needs review' },
}

type CoverageProject = Pick<
  ProjectRecord,
  | 'id'
  | 'name'
  | 'featureCanvasState'
  | 'initialPrdHandoff'
  | 'prdWorkspaceState'
  | 'acWorkspaceState'
  | 'acceptanceCriteriaGenerationResult'
  | 'designGenerationResult'
  | 'techStackDraft'
  | 'taskWorkspaceState'
  | 'taskGenerationResult'
  | 'downstreamArtifactStatus'
>

interface CoverageTaskLike {
  id: string
  displayId: string
  title: string
  groupId: string
  featureIds: readonly string[]
  subfeatureIds?: readonly string[]
  sourceCriterionIds: readonly string[]
  sourceRequirementIds: readonly string[]
  designReferences?: ImplementationTask['designReferences']
  reviewState?: ImplementationTask['reviewState']
}

const ARTIFACT_LABELS: Record<CoverageArtifactKind, string> = {
  spec: 'Spec',
  ac: 'Acceptance Criteria',
  design: 'Design',
  build: 'Build',
}

function committedTasks(project: CoverageProject): CoverageTaskLike[] | null {
  if (project.taskWorkspaceState) {
    return project.taskWorkspaceState.tasks
  }
  if (project.taskGenerationResult) {
    return project.taskGenerationResult.tasks
  }
  return null
}

function isVerificationOnlyTask(task: CoverageTaskLike): boolean {
  return task.groupId === 'verification'
}

function cell(
  artifact: CoverageArtifactKind,
  state: CoverageState,
  evidence: CoverageEvidenceItem[] = [],
  note?: string,
): CoverageCell {
  return { artifact, state, evidence, ...(note ? { note } : {}) }
}

/**
 * Builds the project-wide coverage model from committed canonical artifacts.
 * The existing phase filter/view never participates: coverage is project-wide
 * by default (§5) and derived read-only from the supplied project record.
 */
export function buildRequirementCoverage(project: CoverageProject): RequirementCoverageModel {
  const nodes = project.featureCanvasState?.nodes ?? []
  const handoff = project.initialPrdHandoff ?? null
  const legacyTraceability =
    nodes.length === 0 && handoff && handoff.featureTraceability.length > 0
      ? handoff.featureTraceability
      : null

  if (nodes.length === 0 && !legacyTraceability) {
    return {
      status: 'unavailable',
      unavailableReason:
        'Scope coverage cannot be calculated because the confirmed feature hierarchy is unavailable for this project.',
      populationSource: 'unavailable',
      groups: [],
      features: [],
      summary: {
        totalFeatures: 0,
        fullyLinkedCount: 0,
        withGapsCount: 0,
        summaryText: 'Requirement coverage cannot be calculated yet.',
        notGeneratedArtifacts: [],
      },
      gaps: [],
      excludedConflicts: [],
      revisionNotices: [],
    }
  }

  const populationSource: RequirementCoverageModel['populationSource'] = legacyTraceability
    ? 'legacy-handoff'
    : 'scope-hierarchy'

  // --- Included feature population (canonical order, deduplicated) ----------
  interface FeatureSeed {
    featureId: string
    title: string
    description: string
    moduleId: string | null
    moduleTitle: string
  }
  const featureSeeds: FeatureSeed[] = []
  const seenFeatureIds = new Set<string>()
  const subfeaturesByFeature = new Map<string, FeatureHierarchyNode[]>()

  if (legacyTraceability) {
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    for (const item of legacyTraceability) {
      if (seenFeatureIds.has(item.featureId)) continue
      seenFeatureIds.add(item.featureId)
      const moduleNode = item.moduleId ? nodeById.get(item.moduleId) : undefined
      featureSeeds.push({
        featureId: item.featureId,
        title: item.title,
        description: '',
        moduleId: item.moduleId,
        moduleTitle: moduleNode?.title ?? 'Unassigned',
      })
    }
  } else {
    for (const feature of sortNodesByCanonicalOrder(nodes.filter((n) => n.kind === 'feature'))) {
      if (seenFeatureIds.has(feature.id)) continue
      seenFeatureIds.add(feature.id)
      const module = feature.parentId
        ? nodes.find((node) => node.id === feature.parentId && node.kind === 'module')
        : undefined
      featureSeeds.push({
        featureId: feature.id,
        title: feature.title,
        description: feature.description,
        moduleId: module?.id ?? null,
        moduleTitle: module?.title ?? 'Unassigned',
      })
    }
    for (const subfeature of sortNodesByCanonicalOrder(
      nodes.filter((n) => n.kind === 'subfeature'),
    )) {
      if (!subfeature.parentId || !seenFeatureIds.has(subfeature.parentId)) continue
      const list = subfeaturesByFeature.get(subfeature.parentId) ?? []
      list.push(subfeature)
      subfeaturesByFeature.set(subfeature.parentId, list)
    }
  }

  const subfeatureIdsByFeature = new Map<string, string[]>()
  for (const [featureId, subs] of subfeaturesByFeature) {
    subfeatureIdsByFeature.set(
      featureId,
      subs.map((sub) => sub.id),
    )
  }
  const parentFeatureBySubfeature = new Map<string, string>()
  for (const [featureId, subs] of subfeaturesByFeature) {
    for (const sub of subs) parentFeatureBySubfeature.set(sub.id, featureId)
  }

  // --- Excluded branches (never in the included denominator) ----------------
  const exclusions = project.featureCanvasState?.scopeExclusions ?? []
  const excludedNodeIds = new Set<string>()
  for (const exclusion of exclusions) {
    for (const branchNode of exclusion.branchNodes) excludedNodeIds.add(branchNode.id)
  }

  // --- Spec ------------------------------------------------------------------
  const document = project.prdWorkspaceState?.document ?? null
  const headingTextById = new Map<string, string>()
  if (document) {
    for (const heading of extractTocHeadings(document.content)) {
      headingTextById.set(heading.sectionId, heading.text)
    }
  }
  const validSectionIds = new Set(headingTextById.keys())
  const specMappingsByFeature = new Map<string, Array<{ sectionId: string; headingText: string }>>()
  const staleSectionIdsByFeature = new Map<string, string[]>()
  if (document) {
    for (const mapping of document.sectionMappings) {
      for (const featureId of mapping.sourceFeatureIds) {
        if (validSectionIds.has(mapping.sectionId)) {
          const list = specMappingsByFeature.get(featureId) ?? []
          list.push(mapping)
          specMappingsByFeature.set(featureId, list)
        } else {
          const list = staleSectionIdsByFeature.get(featureId) ?? []
          list.push(mapping.sectionId)
          staleSectionIdsByFeature.set(featureId, list)
        }
      }
    }
  }
  const handoffSectionsByFeature = new Map<string, string[]>()
  if (!document && handoff) {
    for (const section of handoff.sections) {
      for (const featureId of section.featureIds) {
        const list = handoffSectionsByFeature.get(featureId) ?? []
        list.push(section.heading)
        handoffSectionsByFeature.set(featureId, list)
      }
    }
  }
  const specAvailable = Boolean(document || (handoffSectionsByFeature.size > 0 && handoff))

  // --- Acceptance criteria ----------------------------------------------------
  const committedCriteria = getCommittedCriteria(project, nodes)
  const acAvailable = committedCriteria !== undefined
  const criteria = committedCriteria ?? []
  const hierarchyIndex = buildHierarchyIndex(nodes)
  const criteriaByFeature = new Map<string, typeof criteria>()
  const indirectCriteriaByFeature = new Map<string, typeof criteria>()
  for (const criterion of criteria) {
    const resolvedFeatureId = resolveFeatureId(criterion.featureId, hierarchyIndex)
    if (resolvedFeatureId && seenFeatureIds.has(resolvedFeatureId)) {
      const list = criteriaByFeature.get(resolvedFeatureId) ?? []
      list.push(criterion)
      criteriaByFeature.set(resolvedFeatureId, list)
      continue
    }
    if (criterion.featureId === null) {
      // Deterministic indirect evidence only: a source requirement that is a
      // valid Spec section mapped to this feature. Never title matching.
      for (const requirementId of criterion.sourceRequirementIds) {
        const mapped = document?.sectionMappings.find(
          (mapping) => mapping.sectionId === requirementId && validSectionIds.has(requirementId),
        )
        if (!mapped) continue
        for (const mappedFeatureId of mapped.sourceFeatureIds) {
          if (!seenFeatureIds.has(mappedFeatureId)) continue
          const list = indirectCriteriaByFeature.get(mappedFeatureId) ?? []
          if (!list.some((item) => item.id === criterion.id)) list.push(criterion)
          indirectCriteriaByFeature.set(mappedFeatureId, list)
        }
      }
    }
  }

  // --- Design -----------------------------------------------------------------
  const designArtifact = project.designGenerationResult ?? null
  const screens = designArtifact?.screens ?? []
  const designAvailable = screens.length > 0
  const designNotApplicable = resolveDesignApplicability(project) === 'not-applicable'
  const screensByFeature = new Map<string, Array<{ screenId: string; name: string; via: string }>>()
  const criterionFeatureById = new Map<string, string>()
  for (const [featureId, list] of criteriaByFeature) {
    for (const criterion of list) criterionFeatureById.set(criterion.id, featureId)
  }
  for (const screen of screens) {
    const linkedFeatures = new Set<string>()
    for (const featureId of screen.featureIds) {
      const resolved =
        parentFeatureBySubfeature.get(featureId) ??
        (seenFeatureIds.has(featureId) ? featureId : null)
      if (resolved) linkedFeatures.add(resolved)
    }
    for (const featureId of linkedFeatures) {
      const list = screensByFeature.get(featureId) ?? []
      list.push({ screenId: screen.id, name: screen.name, via: 'direct' })
      screensByFeature.set(featureId, list)
    }
    for (const criterionId of screen.acceptanceCriterionIds) {
      const featureId = criterionFeatureById.get(criterionId)
      if (!featureId) continue
      const list = screensByFeature.get(featureId) ?? []
      if (!list.some((entry) => entry.screenId === screen.id)) {
        list.push({ screenId: screen.id, name: screen.name, via: 'criterion' })
        screensByFeature.set(featureId, list)
      }
    }
  }

  // --- Build ------------------------------------------------------------------
  const tasks = committedTasks(project)
  const buildAvailable = tasks !== null && tasks !== undefined
  const taskList: CoverageTaskLike[] = tasks ?? []
  const tasksByFeature = new Map<string, CoverageTaskLike[]>()
  const verificationTasksByFeature = new Map<string, CoverageTaskLike[]>()
  for (const task of taskList) {
    const owners = new Set<string>()
    for (const featureId of task.featureIds) {
      if (seenFeatureIds.has(featureId)) owners.add(featureId)
    }
    for (const subfeatureId of task.subfeatureIds ?? []) {
      const parent = parentFeatureBySubfeature.get(subfeatureId)
      if (parent) owners.add(parent)
    }
    for (const owner of owners) {
      if (isVerificationOnlyTask(task)) {
        const list = verificationTasksByFeature.get(owner) ?? []
        list.push(task)
        verificationTasksByFeature.set(owner, list)
      } else {
        const list = tasksByFeature.get(owner) ?? []
        list.push(task)
        tasksByFeature.set(owner, list)
      }
    }
  }

  // --- Revision / review evidence ---------------------------------------------
  const downstream = project.downstreamArtifactStatus ?? null
  const affectedIds = new Set(downstream?.affectedRequirementIds ?? [])
  const acSourceMeaningful = project.acWorkspaceState?.source?.sourceMeaningfulPrdRevision
  const acDrifted = Boolean(
    document && acSourceMeaningful && acSourceMeaningful !== document.meaningfulRevision,
  )
  const designSourceDrifted = Boolean(
    designArtifact &&
    ((document &&
      designArtifact.sourceReferences.specificationVersionId !== document.documentRevision) ||
      (project.acWorkspaceState &&
        designArtifact.sourceReferences.acceptanceCriteriaVersionId !==
          project.acWorkspaceState.revision)),
  )
  const taskDesignRevision = project.taskWorkspaceState?.source.designRevision
  const taskDesignMismatch = Boolean(
    designArtifact && taskDesignRevision && taskDesignRevision !== designArtifact.versionId,
  )

  const revisionNotices: string[] = []
  if (acDrifted) {
    revisionNotices.push(
      'Acceptance Criteria were generated against an earlier Spec revision; affected requirements need review.',
    )
  }
  if (designSourceDrifted) {
    revisionNotices.push(
      'Design was generated against earlier Spec or Acceptance Criteria revisions; linked screens need review.',
    )
  }
  if (taskDesignMismatch) {
    revisionNotices.push(
      'The build plan was generated against an earlier Design version; referenced screens need review.',
    )
  }
  if (document && project.featureCanvasState && document.sourceFeatureRevision) {
    if (document.sourceFeatureRevision !== project.featureCanvasState.hierarchyRevision) {
      revisionNotices.push(
        'The Spec was generated against an earlier feature hierarchy revision; Spec mappings need review.',
      )
    }
  }

  const criterionById = new Map(criteria.map((criterion) => [criterion.id, criterion]))
  const screenById = new Map(screens.map((screen) => [screen.id, screen]))

  // --- Per-feature cells --------------------------------------------------------
  const gaps: PlanningGap[] = []
  const notGeneratedArtifacts: CoverageArtifactKind[] = []
  if (!specAvailable) notGeneratedArtifacts.push('spec')
  if (!acAvailable) notGeneratedArtifacts.push('ac')
  if (!designAvailable && !designNotApplicable) notGeneratedArtifacts.push('design')
  if (!buildAvailable) notGeneratedArtifacts.push('build')

  const rows: CoverageFeatureRow[] = featureSeeds.map((seed) => {
    const featureId = seed.featureId

    // Spec
    let specCell: CoverageCell
    const validMappings = specMappingsByFeature.get(featureId) ?? []
    const staleSectionIds = staleSectionIdsByFeature.get(featureId) ?? []
    if (document) {
      if (validMappings.length > 0) {
        const evidence: CoverageEvidenceItem[] = validMappings.map((mapping) => ({
          id: `spec:${mapping.sectionId}`,
          label: headingTextById.get(mapping.sectionId) ?? mapping.headingText,
          relation: 'direct',
          target: { artifact: 'spec', sectionId: mapping.sectionId },
        }))
        const needsReview =
          affectedIds.has(featureId) ||
          validMappings.some((mapping) => affectedIds.has(mapping.sectionId))
        specCell = needsReview
          ? cell(
              'spec',
              'needs-review',
              evidence,
              'A source requirement changed after this Spec section was mapped.',
            )
          : cell('spec', 'linked', evidence)
        if (needsReview) {
          gaps.push({
            id: `gap-spec-review-${featureId}`,
            category: 'needs-review',
            title: seed.title,
            message: 'Spec section mapping needs review because a source requirement changed.',
            featureId,
            artifact: 'spec',
          })
        }
      } else if (staleSectionIds.length > 0) {
        specCell = cell(
          'spec',
          'unavailable',
          [],
          'The mapped Spec section no longer exists in the current document.',
        )
        gaps.push({
          id: `gap-spec-stale-${featureId}`,
          category: 'stale-spec-mapping',
          title: seed.title,
          message: 'A Spec section mapping points to a section that no longer exists.',
          featureId,
          artifact: 'spec',
        })
      } else {
        specCell = cell('spec', 'missing')
        gaps.push({
          id: `gap-spec-missing-${featureId}`,
          category: 'missing-spec',
          title: seed.title,
          message: 'No valid Spec section mapping.',
          featureId,
          artifact: 'spec',
        })
      }
    } else if (handoffSectionsByFeature.has(featureId)) {
      const evidence: CoverageEvidenceItem[] = (handoffSectionsByFeature.get(featureId) ?? []).map(
        (heading, index) => ({
          id: `spec-handoff:${featureId}:${index}`,
          label: heading,
          relation: 'direct' as const,
        }),
      )
      specCell = cell('spec', 'linked', evidence)
    } else if (!document && !handoff) {
      specCell = cell('spec', 'not-generated')
    } else {
      specCell = cell('spec', 'missing')
      gaps.push({
        id: `gap-spec-missing-${featureId}`,
        category: 'missing-spec',
        title: seed.title,
        message: 'No valid Spec section mapping.',
        featureId,
        artifact: 'spec',
      })
    }

    // Acceptance criteria
    const directCriteria = criteriaByFeature.get(featureId) ?? []
    const indirectCriteria = indirectCriteriaByFeature.get(featureId) ?? []
    const allFeatureCriteria = [...directCriteria, ...indirectCriteria]
    const criterionEvidence: CoverageCriterionEvidence[] = allFeatureCriteria.map((criterion) => {
      const referencingTasks = taskList.filter((task) =>
        task.sourceCriterionIds.includes(criterion.id),
      )
      const implementationRefs = referencingTasks.filter((task) => !isVerificationOnlyTask(task))
      return {
        criterionId: criterion.id,
        displayId: criterion.displayId || criterion.id,
        title: criterion.title,
        indirect: !directCriteria.some((item) => item.id === criterion.id),
        hasImplementationReference: implementationRefs.length > 0,
        verificationOnly: implementationRefs.length === 0 && referencingTasks.length > 0,
      }
    })
    let acCell: CoverageCell
    if (!acAvailable) {
      acCell = cell('ac', 'not-generated')
    } else if (allFeatureCriteria.length > 0) {
      const evidence: CoverageEvidenceItem[] = allFeatureCriteria.map((criterion) => ({
        id: `ac:${criterion.id}`,
        label: `${criterion.displayId || criterion.id} — ${criterion.title}`,
        relation: directCriteria.some((item) => item.id === criterion.id)
          ? ('direct' as const)
          : ('indirect' as const),
        ...(directCriteria.some((item) => item.id === criterion.id)
          ? {}
          : { note: 'Linked through a mapped Spec section' }),
        target: { artifact: 'ac', criterionId: criterion.id },
      }))
      const needsReview =
        affectedIds.has(featureId) ||
        allFeatureCriteria.some(
          (criterion) =>
            affectedIds.has(criterion.id) ||
            (criterion.sourcePrdRevision &&
              document &&
              criterion.sourcePrdRevision !== document.documentRevision &&
              criterion.sourcePrdRevision !== document.meaningfulRevision),
        )
      acCell = needsReview
        ? cell(
            'ac',
            'needs-review',
            evidence,
            'Linked criteria reference an earlier Spec revision.',
          )
        : cell('ac', 'linked', evidence)
      if (needsReview) {
        gaps.push({
          id: `gap-ac-review-${featureId}`,
          category: 'needs-review',
          title: seed.title,
          message: 'Linked Acceptance Criteria need review against the current Spec revision.',
          featureId,
          artifact: 'ac',
        })
      }
      const withoutTask = criterionEvidence.filter((entry) => !entry.hasImplementationReference)
      if (withoutTask.length > 0 && buildAvailable) {
        gaps.push({
          id: `gap-ac-notask-${featureId}`,
          category: 'criterion-without-task',
          title: seed.title,
          message: `${withoutTask.length} of ${criterionEvidence.length} linked Acceptance Criteria have no implementation task reference.`,
          featureId,
          artifact: 'ac',
        })
      }
    } else {
      acCell = cell('ac', 'missing')
      gaps.push({
        id: `gap-ac-missing-${featureId}`,
        category: 'missing-ac',
        title: seed.title,
        message: 'No linked Acceptance Criteria.',
        featureId,
        artifact: 'ac',
      })
    }

    // Design
    let designCell: CoverageCell
    if (designNotApplicable) {
      designCell = cell(
        'design',
        'not-applicable',
        [],
        'Design does not apply to this project type.',
      )
    } else if (!designAvailable) {
      designCell = cell('design', 'not-generated')
    } else {
      const linkedScreens = screensByFeature.get(featureId) ?? []
      // Task-to-screen references for this feature are also canonical evidence.
      const featureTasks = [
        ...(tasksByFeature.get(featureId) ?? []),
        ...(verificationTasksByFeature.get(featureId) ?? []),
      ]
      const taskScreenEntries: Array<{ screenId: string; name: string }> = []
      for (const task of featureTasks) {
        for (const reference of task.designReferences ?? []) {
          const screen = screenById.get(reference.screenId)
          if (screen && !linkedScreens.some((entry) => entry.screenId === screen.id)) {
            taskScreenEntries.push({ screenId: screen.id, name: screen.name })
          }
        }
      }
      const allScreens = [
        ...linkedScreens,
        ...taskScreenEntries.map((e) => ({ ...e, via: 'task' })),
      ]
      const uiBearing =
        featureTasks.some((task) => (task.designReferences?.length ?? 0) > 0) ||
        allScreens.length > 0
      if (allScreens.length > 0) {
        const evidence: CoverageEvidenceItem[] = allScreens.map((entry) => ({
          id: `design:${entry.screenId}`,
          label: entry.name,
          relation: entry.via === 'direct' ? ('direct' as const) : ('indirect' as const),
          ...(entry.via === 'criterion'
            ? { note: 'Linked through an acceptance criterion' }
            : entry.via === 'task'
              ? { note: 'Referenced by a linked task' }
              : {}),
          target: { artifact: 'design', screenId: entry.screenId },
        }))
        const staleTaskRef = featureTasks.some((task) =>
          (task.designReferences ?? []).some(
            (reference) =>
              designArtifact &&
              reference.designVersionId !== designArtifact.versionId &&
              screenById.has(reference.screenId),
          ),
        )
        const needsReview = designSourceDrifted || staleTaskRef
        designCell = needsReview
          ? cell(
              'design',
              'needs-review',
              evidence,
              'Design references were made against an earlier revision.',
            )
          : cell('design', 'linked', evidence)
        if (needsReview) {
          gaps.push({
            id: `gap-design-review-${featureId}`,
            category: 'needs-review',
            title: seed.title,
            message: 'Linked Design screens need review against the current revisions.',
            featureId,
            artifact: 'design',
          })
        }
      } else if (uiBearing) {
        designCell = cell('design', 'missing')
        gaps.push({
          id: `gap-design-missing-${featureId}`,
          category: 'missing-design',
          title: seed.title,
          message: 'No linked Design screen for this UI-bearing feature.',
          featureId,
          artifact: 'design',
        })
      } else {
        designCell = cell(
          'design',
          'unavailable',
          [],
          'No Design screen is linked, and committed artifacts do not establish whether this feature requires one.',
        )
        gaps.push({
          id: `gap-design-unknown-${featureId}`,
          category: 'design-applicability-unknown',
          title: seed.title,
          message: 'Design applicability cannot be established from committed artifacts.',
          featureId,
          artifact: 'design',
        })
      }
    }

    // Build
    let buildCell: CoverageCell
    const implementationTasks = tasksByFeature.get(featureId) ?? []
    const verificationTasks = verificationTasksByFeature.get(featureId) ?? []
    if (!buildAvailable) {
      buildCell = cell('build', 'not-generated')
    } else if (implementationTasks.length > 0) {
      const evidence: CoverageEvidenceItem[] = implementationTasks.map((task) => ({
        id: `build:${task.id}`,
        label: `${task.displayId} — ${task.title}`,
        relation: 'direct' as const,
        ...((task.subfeatureIds ?? []).some(
          (id) => parentFeatureBySubfeature.get(id) === featureId,
        ) && !task.featureIds.includes(featureId)
          ? { note: 'Via subfeature ownership' }
          : {}),
        target: { artifact: 'build', taskId: task.id },
      }))
      const needsReview = implementationTasks.some(
        (task) =>
          task.reviewState?.required ||
          affectedIds.has(task.id) ||
          task.featureIds.some((id) => affectedIds.has(id)) ||
          task.sourceCriterionIds.some((id) => affectedIds.has(id)),
      )
      buildCell = needsReview
        ? cell('build', 'needs-review', evidence, 'A linked task requires review.')
        : cell('build', 'linked', evidence)
      if (needsReview) {
        gaps.push({
          id: `gap-build-review-${featureId}`,
          category: 'needs-review',
          title: seed.title,
          message: 'Linked implementation tasks need review.',
          featureId,
          artifact: 'build',
        })
      }
    } else if (verificationTasks.length > 0) {
      const evidence: CoverageEvidenceItem[] = verificationTasks.map((task) => ({
        id: `build:${task.id}`,
        label: `${task.displayId} — ${task.title}`,
        relation: 'verification-only' as const,
        target: { artifact: 'build', taskId: task.id },
      }))
      buildCell = cell(
        'build',
        'missing',
        evidence,
        'Only verification tasks reference this feature; no implementation responsibility is represented.',
      )
      gaps.push({
        id: `gap-build-verification-${featureId}`,
        category: 'verification-only-build',
        title: seed.title,
        message:
          'Only verification tasks reference this feature; no implementation task is represented in Build.',
        featureId,
        artifact: 'build',
      })
    } else {
      buildCell = cell('build', 'missing')
      gaps.push({
        id: `gap-build-missing-${featureId}`,
        category: 'missing-build',
        title: seed.title,
        message: 'No implementation task represents this feature in Build.',
        featureId,
        artifact: 'build',
      })
    }

    // Subfeatures: explicit evidence only (Build task subfeatureIds).
    const subfeatures: CoverageSubfeatureRow[] = (subfeaturesByFeature.get(featureId) ?? []).map(
      (subfeature) => {
        if (!buildAvailable) {
          return {
            subfeatureId: subfeature.id,
            title: subfeature.title,
            buildState: 'unavailable' as const,
            buildEvidence: [],
          }
        }
        const owningTasks = taskList.filter(
          (task) =>
            !isVerificationOnlyTask(task) && (task.subfeatureIds ?? []).includes(subfeature.id),
        )
        return {
          subfeatureId: subfeature.id,
          title: subfeature.title,
          buildState: owningTasks.length > 0 ? ('linked' as const) : ('missing' as const),
          buildEvidence: owningTasks.map((task) => ({
            id: `build-sub:${task.id}:${subfeature.id}`,
            label: `${task.displayId} — ${task.title}`,
            relation: 'direct' as const,
            target: { artifact: 'build' as const, taskId: task.id },
          })),
        }
      },
    )

    const cells = [specCell, acCell, designCell, buildCell]
    const fullyLinked = cells.every(
      (coverageCell) => coverageCell.state === 'linked' || coverageCell.state === 'not-applicable',
    )
    const hasCriteronGap =
      buildAvailable &&
      acAvailable &&
      criterionEvidence.some((entry) => !entry.hasImplementationReference)
    const hasGap =
      cells.some(
        (coverageCell) =>
          coverageCell.state !== 'linked' && coverageCell.state !== 'not-applicable',
      ) || hasCriteronGap

    return {
      featureId,
      title: seed.title,
      description: seed.description,
      moduleId: seed.moduleId,
      moduleTitle: seed.moduleTitle,
      spec: specCell,
      ac: acCell,
      design: designCell,
      build: buildCell,
      fullyLinked,
      hasGap,
      subfeatures,
      criterionEvidence,
    }
  })

  // Project-level not-generated gaps (aggregated once, §13).
  for (const kind of notGeneratedArtifacts) {
    gaps.push({
      id: `gap-notgenerated-${kind}`,
      category: 'not-generated',
      title: ARTIFACT_LABELS[kind],
      message: `${ARTIFACT_LABELS[kind]} has not been generated yet; planning is incomplete.`,
      artifact: kind,
    })
  }

  // Task references to criteria/screens that no longer resolve (§13).
  if (acAvailable) {
    for (const task of taskList) {
      const missing = [...new Set(task.sourceCriterionIds)].filter((id) => !criterionById.has(id))
      if (missing.length > 0) {
        gaps.push({
          id: `gap-task-criterion-${task.id}`,
          category: 'task-missing-criterion',
          title: `${task.displayId} — ${task.title}`,
          message: `References missing Acceptance Criteria: ${missing.join(', ')}.`,
          artifact: 'ac',
        })
      }
    }
  }
  if (designAvailable) {
    for (const task of taskList) {
      const missingScreens = [
        ...new Set((task.designReferences ?? []).map((r) => r.screenId)),
      ].filter((screenId) => !screenById.has(screenId))
      if (missingScreens.length > 0) {
        gaps.push({
          id: `gap-task-design-${task.id}`,
          category: 'task-missing-design-screen',
          title: `${task.displayId} — ${task.title}`,
          message: `References unavailable Design screens: ${missingScreens.join(', ')}.`,
          artifact: 'design',
        })
      }
    }
  }

  // Criteria not linked to any included feature (aggregated).
  const linkedCriterionIds = new Set<string>()
  for (const row of rows) {
    for (const entry of row.criterionEvidence) linkedCriterionIds.add(entry.criterionId)
  }
  const unlinkedCriteria = criteria.filter((criterion) => !linkedCriterionIds.has(criterion.id))
  const unlinkedIncluded = unlinkedCriteria.filter((criterion) => {
    if (criterion.featureId && excludedNodeIds.has(criterion.featureId)) return false
    const resolved = resolveFeatureId(criterion.featureId, hierarchyIndex)
    return !resolved || !excludedNodeIds.has(resolved)
  })
  if (acAvailable && unlinkedIncluded.length > 0) {
    gaps.push({
      id: 'gap-unlinked-criteria',
      category: 'unlinked-criteria',
      title: 'Acceptance Criteria',
      message: `${unlinkedIncluded.length} acceptance ${unlinkedIncluded.length === 1 ? 'criterion is' : 'criteria are'} not linked to an included feature.`,
      artifact: 'ac',
    })
  }

  // Excluded-branch boundary conflicts (§7, §13).
  const excludedConflicts: ExcludedReferenceConflict[] = []
  for (const exclusion of exclusions) {
    const branchFeatureIds = exclusion.branchNodes
      .filter((node) => node.kind === 'feature')
      .map((node) => node.id)
    const branchNodeIds = new Set(exclusion.branchNodes.map((node) => node.id))
    const rootNode =
      exclusion.branchNodes.find((node) => node.kind === 'feature') ?? exclusion.branchNodes[0]
    const featureTitle = rootNode?.title ?? exclusion.title
    const specCount = document
      ? document.sectionMappings.filter((mapping) =>
          mapping.sourceFeatureIds.some((id) => branchNodeIds.has(id)),
        ).length
      : 0
    const acCount = criteria.filter((criterion) => {
      const resolved = resolveFeatureId(criterion.featureId, hierarchyIndex)
      return Boolean(
        (resolved && branchNodeIds.has(resolved)) ||
        (criterion.featureId && branchNodeIds.has(criterion.featureId)),
      )
    }).length
    const designCount = screens.filter((screen) =>
      screen.featureIds.some((id) => branchNodeIds.has(id)),
    ).length
    const buildCount = taskList.filter(
      (task) =>
        task.featureIds.some((id) => branchNodeIds.has(id)) ||
        (task.subfeatureIds ?? []).some((id) => branchNodeIds.has(id)),
    ).length
    void branchFeatureIds
    if (specCount + acCount + designCount + buildCount > 0) {
      const parts: string[] = []
      if (specCount > 0) parts.push(`${specCount} Spec mapping${specCount === 1 ? '' : 's'}`)
      if (acCount > 0)
        parts.push(`${acCount} Acceptance ${acCount === 1 ? 'criterion' : 'criteria'}`)
      if (designCount > 0) parts.push(`${designCount} Design screen${designCount === 1 ? '' : 's'}`)
      if (buildCount > 0) parts.push(`${buildCount} Build task${buildCount === 1 ? '' : 's'}`)
      excludedConflicts.push({
        exclusionId: exclusion.id,
        title: exclusion.title,
        featureTitle,
        message: `Excluded capability “${exclusion.title}” is still referenced by ${parts.join(', ')}.`,
        counts: { spec: specCount, ac: acCount, design: designCount, build: buildCount },
      })
    }
  }

  // Groups in canonical module order; unassigned features last.
  const groups: CoverageModuleGroup[] = []
  if (!legacyTraceability) {
    const orderedModules = getOrderedModules(nodes)
    const includedModuleIds = new Set(rows.map((row) => row.moduleId).filter(Boolean))
    for (const module of orderedModules) {
      if (!includedModuleIds.has(module.id)) continue
      groups.push({
        moduleId: module.id,
        moduleTitle: module.title,
        features: rows.filter((row) => row.moduleId === module.id),
      })
    }
    const knownModuleIds = new Set(groups.map((group) => group.moduleId))
    for (const row of rows) {
      if (row.moduleId && !knownModuleIds.has(row.moduleId)) {
        const moduleNode = nodes.find((node) => node.id === row.moduleId)
        groups.push({
          moduleId: row.moduleId,
          moduleTitle: moduleNode?.title ?? row.moduleTitle,
          features: rows.filter((entry) => entry.moduleId === row.moduleId),
        })
        knownModuleIds.add(row.moduleId)
      }
    }
    const unassigned = rows.filter((row) => !row.moduleId)
    if (unassigned.length > 0) {
      groups.push({ moduleId: null, moduleTitle: 'Unassigned', features: unassigned })
    }
    // Preserve canonical hierarchy ordering inside each module.
    for (const group of groups) {
      const orderedIds = getOrderedChildren(nodes, group.moduleId ?? '').map((node) => node.id)
      const position = new Map(orderedIds.map((id, index) => [id, index]))
      group.features.sort(
        (a, b) =>
          (position.get(a.featureId) ?? Number.MAX_SAFE_INTEGER) -
          (position.get(b.featureId) ?? Number.MAX_SAFE_INTEGER),
      )
    }
  } else {
    const byModule = new Map<string, CoverageModuleGroup>()
    for (const row of rows) {
      const key = row.moduleId ?? 'unassigned'
      const existing = byModule.get(key)
      if (existing) existing.features.push(row)
      else
        byModule.set(key, {
          moduleId: row.moduleId,
          moduleTitle: row.moduleTitle,
          features: [row],
        })
    }
    groups.push(...byModule.values())
  }

  const totalFeatures = featureSeeds.length
  const fullyLinkedCount = rows.filter((row) => row.fullyLinked).length
  const summaryText =
    totalFeatures === 0
      ? 'No included features are available to evaluate.'
      : `${fullyLinkedCount} of ${totalFeatures} features have references across all applicable artifacts.`

  return {
    status: 'ready',
    populationSource,
    groups,
    features: rows,
    summary: {
      totalFeatures,
      fullyLinkedCount,
      withGapsCount: totalFeatures - fullyLinkedCount,
      summaryText,
      notGeneratedArtifacts,
    },
    gaps,
    excludedConflicts,
    revisionNotices,
  }
}
