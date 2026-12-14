import { serializeAcBlocks, serializeCriterionMarkdown } from '@/features/ac/domain/criteria'
import { resolveDesignApplicability } from '@/features/projects/domain/artifact-availability'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import { projectLegacySpecContent } from '@/features/prd/domain/legacy-projection'
import { serializePrdJsonToMarkdown } from '@/features/prd/editor/editor-extensions'
import { stackLabelsFor } from '@/features/project-export/domain/design-export'
import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'
import type { PrdJsonNode } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type { ImplementationTask, TaskPhase, TaskWorkspaceState } from '@/schemas/task'
import type { AcceptanceCriterion } from '@/schemas/ac'
import { getCommittedCriteria } from './task-criteria'
import { getTaskPhases, resolveTaskPhase } from './task-selectors'
import { computeRecommendedOrder } from './topological-order'

/**
 * R39.5 — Phase-specific handoff read model.
 *
 * Resolves one canonical Build phase into a coherent, self-contained context:
 * the phase's tasks in full-graph dependency order, the transitive external
 * prerequisite closure, and the Spec / Acceptance Criteria / Design artifacts
 * those tasks actually reference. Pure derivation over the supplied committed
 * project + workspace snapshot; persists and mutates nothing (§16–§24).
 */

export interface PhaseExternalPrerequisite {
  task: ImplementationTask
  phase: TaskPhase | null
  /** Selected-phase tasks that transitively require this task (displayIds). */
  requiredByDisplayIds: string[]
}

export interface PhaseRelevantScreen {
  screen: DesignScreen
  via: 'task' | 'feature' | 'criterion'
  designVersionMismatch: boolean
}

export interface PhaseContextPackage {
  projectId: string
  phase: TaskPhase
  /** Selected-phase tasks (all statuses) in full-graph recommended order. */
  tasks: ImplementationTask[]
  externalPrerequisites: PhaseExternalPrerequisite[]
  unresolvedPrerequisiteIds: string[]
  cyclicTaskIds: string[]
  dependencyOrderValid: boolean
  relevantSpecSections: Array<{ sectionId: string; heading: string; markdown: string }>
  specMarkdown: string | null
  specFallback: 'sections' | 'full-spec' | 'unavailable'
  relevantCriteria: AcceptanceCriterion[]
  missingCriterionIds: string[]
  criteriaUnavailable: boolean
  acceptanceMarkdown: string | null
  globalAcMarkdown: string | null
  relevantScreens: PhaseRelevantScreen[]
  missingScreenIds: string[]
  designVersionMismatch: boolean
  designArtifact: ProjectDesignArtifact | null
  exclusions: Array<{ id: string; title: string; reason: string }>
  featureTitles: Map<string, string>
  stackLabels: string[]
  revisions: {
    spec: string | null
    meaningfulSpec: string | null
    ac: string | null
    design: string | null
    plan: string | null
  }
  limitations: string[]
}

function sectionMarkdown(content: PrdJsonNode, sectionId: string): string | null {
  const children = content.content ?? []
  const headings = extractTocHeadings(content)
  const heading = headings.find((item) => item.sectionId === sectionId)
  if (!heading) return null
  const startIndex = children.findIndex(
    (node, index) =>
      node.type === 'heading' &&
      ((typeof node.attrs?.blockId === 'string' && node.attrs.blockId === sectionId) ||
        `heading_${index}` === sectionId),
  )
  if (startIndex < 0) return null
  let endIndex = children.length
  for (let i = startIndex + 1; i < children.length; i += 1) {
    const node = children[i]!
    if (node.type !== 'heading') continue
    const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 2
    if (level <= heading.level) {
      endIndex = i
      break
    }
  }
  const slice = children.slice(startIndex, endIndex)
  if (slice.length === 0) return null
  return serializePrdJsonToMarkdown({ type: 'doc', content: slice })
}

export function buildPhaseContext(
  project: ProjectRecord,
  workspace: TaskWorkspaceState,
  phaseId: string,
): PhaseContextPackage | null {
  const phases = getTaskPhases(workspace)
  const phase = phases.find((item) => item.id === phaseId)
  if (!phase) return null

  const allTasks = workspace.tasks
  const byId = new Map(allTasks.map((task) => [task.id, task]))
  const recommended = computeRecommendedOrder(allTasks)
  const globalOrder = [
    ...recommended.taskIds,
    ...recommended.unresolvedIds.filter((id) => !recommended.taskIds.includes(id)),
  ]
  const orderPosition = new Map(globalOrder.map((id, index) => [id, index]))
  const byGlobalOrder = (a: ImplementationTask, b: ImplementationTask) =>
    (orderPosition.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
    (orderPosition.get(b.id) ?? Number.MAX_SAFE_INTEGER)

  const selectedTasks = allTasks
    .filter((task) => resolveTaskPhase(task, phases)?.id === phaseId)
    .sort(byGlobalOrder)
  if (selectedTasks.length === 0) return null

  // Transitive prerequisite closure (cycle-safe).
  const selectedIds = new Set(selectedTasks.map((task) => task.id))
  const closureIds = new Set<string>()
  const unresolved = new Set<string>()
  const visit = (taskId: string): void => {
    const task = byId.get(taskId)
    if (!task) {
      unresolved.add(taskId)
      return
    }
    for (const prerequisiteId of task.prerequisiteTaskIds) {
      if (closureIds.has(prerequisiteId) || selectedIds.has(prerequisiteId)) {
        if (!byId.has(prerequisiteId)) unresolved.add(prerequisiteId)
        continue
      }
      if (!byId.has(prerequisiteId)) {
        unresolved.add(prerequisiteId)
        continue
      }
      closureIds.add(prerequisiteId)
      visit(prerequisiteId)
    }
  }
  for (const task of selectedTasks) visit(task.id)

  const externalTasks = [...closureIds]
    .map((id) => byId.get(id))
    .filter((task): task is ImplementationTask => Boolean(task))
    .sort(byGlobalOrder)

  const ancestorsOf = (taskId: string): Set<string> => {
    const result = new Set<string>()
    const walk = (id: string): void => {
      const task = byId.get(id)
      if (!task) return
      for (const prerequisiteId of task.prerequisiteTaskIds) {
        if (result.has(prerequisiteId)) continue
        result.add(prerequisiteId)
        walk(prerequisiteId)
      }
    }
    walk(taskId)
    return result
  }
  const externalPrerequisites: PhaseExternalPrerequisite[] = externalTasks.map((task) => ({
    task,
    phase: resolveTaskPhase(task, phases) ?? null,
    requiredByDisplayIds: selectedTasks
      .filter((selected) => ancestorsOf(selected.id).has(task.id))
      .map((selected) => selected.displayId),
  }))

  const contextTasks = [...selectedTasks, ...externalTasks]
  const cyclicTaskIds = [...recommended.unresolvedIds].filter(
    (id) => selectedIds.has(id) || closureIds.has(id),
  )

  const limitations: string[] = []
  if (recommended.hasCycle && cyclicTaskIds.length > 0) {
    const labels = cyclicTaskIds.map((id) => byId.get(id)?.displayId ?? id).join(', ')
    limitations.push(
      `The dependency graph contains a cycle involving ${labels}; no valid implementation order exists for those tasks.`,
    )
  }
  if (unresolved.size > 0) {
    limitations.push(
      `Unresolved prerequisite references: ${[...unresolved].join(', ')}. These tasks are not part of the committed Build plan.`,
    )
  }

  // --- Spec sections -------------------------------------------------------
  const document = project.prdWorkspaceState?.document ?? null
  const nodes: readonly FeatureHierarchyNode[] = project.featureCanvasState?.nodes ?? []
  let specMarkdown: string | null = null
  let specFallback: PhaseContextPackage['specFallback'] = 'unavailable'
  const relevantSpecSections: PhaseContextPackage['relevantSpecSections'] = []
  if (document) {
    const projected = projectLegacySpecContent(document.content)
    const validSectionIds = new Set(extractTocHeadings(projected).map((h) => h.sectionId))
    const wanted = new Set<string>()
    for (const task of contextTasks) {
      for (const requirementId of task.sourceRequirementIds) {
        if (validSectionIds.has(requirementId)) wanted.add(requirementId)
      }
    }
    const contextFeatureIds = new Set<string>()
    for (const task of contextTasks) {
      for (const featureId of task.featureIds) contextFeatureIds.add(featureId)
    }
    for (const mapping of document.sectionMappings) {
      if (
        validSectionIds.has(mapping.sectionId) &&
        mapping.sourceFeatureIds.some((id) => contextFeatureIds.has(id))
      ) {
        wanted.add(mapping.sectionId)
      }
    }
    const criteriaForSections = getCommittedCriteria(project, nodes) ?? []
    for (const criterion of criteriaForSections) {
      const referenced = contextTasks.some((task) => task.sourceCriterionIds.includes(criterion.id))
      if (!referenced) continue
      for (const requirementId of criterion.sourceRequirementIds) {
        if (validSectionIds.has(requirementId)) wanted.add(requirementId)
      }
    }
    const headingOrder = extractTocHeadings(projected)
    const orderedIds = headingOrder
      .filter((heading) => wanted.has(heading.sectionId))
      .map((heading) => heading.sectionId)
    for (const sectionId of orderedIds) {
      const markdown = sectionMarkdown(projected, sectionId)
      if (markdown) {
        relevantSpecSections.push({
          sectionId,
          heading: headingOrder.find((h) => h.sectionId === sectionId)?.text ?? sectionId,
          markdown,
        })
      }
    }
    if (relevantSpecSections.length > 0) {
      specMarkdown = relevantSpecSections.map((section) => section.markdown).join('\n\n')
      specFallback = 'sections'
    } else {
      specMarkdown = serializePrdJsonToMarkdown(projected)
      specFallback = 'full-spec'
      limitations.push(
        'Full Spec included because phase-relevant sections could not be safely extracted.',
      )
    }
  } else {
    limitations.push('No committed Spec document is available for this phase.')
  }

  // --- Acceptance criteria ---------------------------------------------------
  const acWorkspace = project.acWorkspaceState ?? null
  const criteria = getCommittedCriteria(project, nodes)
  const criteriaUnavailable = criteria === undefined
  const referencedCriterionIds = new Set<string>()
  for (const task of contextTasks) {
    for (const criterionId of task.sourceCriterionIds) referencedCriterionIds.add(criterionId)
  }
  const committedById = new Map((criteria ?? []).map((criterion) => [criterion.id, criterion]))
  const missingCriterionIds = [...referencedCriterionIds].filter((id) => !committedById.has(id))
  const relevantCriteria = (criteria ?? []).filter((criterion) =>
    referencedCriterionIds.has(criterion.id),
  )
  if (missingCriterionIds.length > 0) {
    limitations.push(
      `Referenced acceptance criteria are unavailable: ${missingCriterionIds.join(', ')}.`,
    )
  }
  if (criteriaUnavailable && referencedCriterionIds.size > 0) {
    limitations.push('No committed Acceptance Criteria artifact is available for this phase.')
  }
  const acceptanceMarkdown =
    relevantCriteria.length > 0
      ? relevantCriteria
          .map((criterion) => serializeCriterionMarkdown(criterion, document, nodes))
          .join('\n\n')
      : null

  let globalAcMarkdown: string | null = null
  const generated = acWorkspace?.document ?? null
  if (generated) {
    const lines: string[] = []
    if (generated.nonFunctional.length > 0) {
      lines.push(
        '### Non-functional requirements',
        '',
        ...serializeAcBlocks(generated.nonFunctional),
      )
    }
    if (generated.confirmedDecisions) {
      lines.push(
        '### Confirmed decisions',
        '',
        ...serializeAcBlocks([generated.confirmedDecisions]),
      )
    }
    if (generated.definitionOfDone.length > 0) {
      lines.push('### Definition of done', '', ...serializeAcBlocks(generated.definitionOfDone))
    }
    if (lines.length > 0) globalAcMarkdown = lines.join('\n')
  }

  // --- Design ------------------------------------------------------------------
  const designArtifact = project.designGenerationResult ?? null
  const screenById = new Map((designArtifact?.screens ?? []).map((screen) => [screen.id, screen]))
  const relevantScreens: PhaseRelevantScreen[] = []
  const seenScreens = new Set<string>()
  const missingScreenIdsSet = new Set<string>()
  let designVersionMismatch = false
  const addScreen = (screenId: string, via: PhaseRelevantScreen['via']): void => {
    const screen = screenById.get(screenId)
    if (!screen) {
      missingScreenIdsSet.add(screenId)
      return
    }
    if (seenScreens.has(screenId)) return
    seenScreens.add(screenId)
    relevantScreens.push({ screen, via, designVersionMismatch: false })
  }
  for (const task of selectedTasks) {
    for (const reference of task.designReferences ?? []) {
      addScreen(reference.screenId, 'task')
      if (designArtifact && reference.designVersionId !== designArtifact.versionId) {
        designVersionMismatch = true
      }
    }
  }
  const contextFeatureIds = new Set<string>()
  for (const task of contextTasks) {
    for (const featureId of task.featureIds) contextFeatureIds.add(featureId)
  }
  for (const screen of designArtifact?.screens ?? []) {
    if (screen.featureIds.some((id) => contextFeatureIds.has(id))) addScreen(screen.id, 'feature')
  }
  const relevantCriterionIds = new Set(relevantCriteria.map((criterion) => criterion.id))
  for (const screen of designArtifact?.screens ?? []) {
    if (screen.acceptanceCriterionIds.some((id) => relevantCriterionIds.has(id))) {
      addScreen(screen.id, 'criterion')
    }
  }
  const designNotApplicable = resolveDesignApplicability(project) === 'not-applicable'
  if (designNotApplicable && relevantScreens.length > 0) {
    relevantScreens.length = 0
    limitations.push(
      'Design does not apply to this project type (no client-rendering surface is confirmed), so no Design screens are included in this phase package.',
    )
  }
  for (const entry of relevantScreens) {
    entry.designVersionMismatch = designVersionMismatch
  }
  const missingScreenIds = [...missingScreenIdsSet]
  if (missingScreenIds.length > 0) {
    limitations.push(`Referenced Design screens are unavailable: ${missingScreenIds.join(', ')}.`)
  }
  if (designVersionMismatch) {
    limitations.push(
      'Some task Design references were made against an earlier Design version; flag differences instead of silently redesigning.',
    )
  }

  const featureTitles = new Map<string, string>()
  for (const node of nodes) {
    if (node.kind === 'feature' || node.kind === 'subfeature')
      featureTitles.set(node.id, node.title)
  }

  return {
    projectId: project.id,
    phase,
    tasks: selectedTasks,
    externalPrerequisites,
    unresolvedPrerequisiteIds: [...unresolved],
    cyclicTaskIds,
    dependencyOrderValid: !recommended.hasCycle,
    relevantSpecSections,
    specMarkdown,
    specFallback,
    relevantCriteria,
    missingCriterionIds,
    criteriaUnavailable,
    acceptanceMarkdown,
    globalAcMarkdown,
    relevantScreens,
    missingScreenIds,
    designVersionMismatch,
    designArtifact,
    exclusions: (project.featureCanvasState?.scopeExclusions ?? []).map((exclusion) => ({
      id: exclusion.id,
      title: exclusion.title,
      reason: exclusion.reason,
    })),
    featureTitles,
    stackLabels: stackLabelsFor(project),
    revisions: {
      spec: document?.documentRevision ?? null,
      meaningfulSpec: document?.meaningfulRevision ?? null,
      ac: acWorkspace?.revision ?? null,
      design: designArtifact?.versionId ?? null,
      plan: workspace.planRevision ?? null,
    },
    limitations,
  }
}
