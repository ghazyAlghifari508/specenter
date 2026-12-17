import type {
  ProjectFeatureCanvasState,
  ScopeExclusion,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  hasCommittedAcceptanceCriteria,
  hasCommittedDesign,
  hasCommittedTasks,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { hasCommittedPrd } from '@/features/projects/domain/project-lifecycle'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { resolveDesignDirection } from '@/features/design/domain/design-generation'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import { extractTocHeadings, stripSectionNumber } from '@/features/prd/domain/document-identity'
import {
  resolvePrdContext,
  type ResolvedPrdContext,
} from '@/features/prd/domain/generation/project-context'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { AcWorkspaceState } from '@/schemas/ac'
import type { PrdDocument, ProjectPrdWorkspaceState } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantArtifactTarget } from '@/schemas/project-assistant'

export interface GenerationConversationContext {
  target: ProjectAssistantArtifactTarget
  projectId: string
  projectName: string
  purpose: string | null
  modules: string[]
  features: { title: string; subfeatures: string[] }[]
  featureTitles: string[]
  subfeatureTitles: string[]
  stack: string[]
  exclusions: string[]
  discoveryHighlights: string[]
  sourceRevision: string
  requirementTitles: string[]
  criteriaCount: number
  criterionTitles: string[]
  designDirectionPreset: string | null
  designDirectionSource: 'selected' | 'deterministic-default' | null
  screenCount: number
  screenNames: string[]
  designNotApplicable: boolean
}

export interface GenerationConversationStart {
  instruction: string
  preparation: string
}

export interface GenerationConversationCompletion {
  content: string
  artifactRevision: string
}

const DESIGN_SCENARIO_LABELS: Record<string, string> = {
  'happy-path': 'positive',
  validation: 'validation',
  'error-handling': 'error handling',
  'access-control': 'access control',
}

function compactText(value: string, maxLength: number): string {
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (normalized.length <= maxLength) return normalized
  const cut = normalized.slice(0, maxLength - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`
}

function trimPeriod(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
}

function uniqueTexts(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of values) {
    const cleaned = raw.trim().replace(/\s+/g, ' ')
    if (!cleaned) continue
    const key = cleaned.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(cleaned)
  }
  return result
}

function joinList(values: readonly string[], limit = 4): string {
  const items = uniqueTexts(values)
  if (items.length === 0) return ''
  const visible = items.slice(0, limit)
  const remaining = items.length - visible.length
  if (visible.length === 1) {
    return remaining > 0 ? `${visible[0]} and ${remaining} more` : visible[0]!
  }
  if (visible.length === 2) {
    return remaining > 0
      ? `${visible[0]}, ${visible[1]}, and ${remaining} more`
      : `${visible[0]} and ${visible[1]}`
  }
  const head = visible.slice(0, -1).join(', ')
  const last = visible[visible.length - 1]!
  return remaining > 0 ? `${head}, ${last}, and ${remaining} more` : `${head}, and ${last}`
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm
}

function emptyCanvasState(project: ProjectRecord): ProjectFeatureCanvasState {
  return {
    projectId: project.id,
    hierarchyRevision: '',
    discoveryRevision: '',
    stackRevision: '',
    nodes: [],
    positions: {},
    hasInitialLayout: false,
    collapsedIds: [],
    scopeExclusions: [],
    updatedAt: project.updatedAt,
  }
}

function resolveExclusions(
  resolved: ResolvedPrdContext,
  scopeExclusions: readonly ScopeExclusion[],
): string[] {
  const phrases: string[] = []
  for (const exclusion of scopeExclusions) {
    const reason = trimPeriod(exclusion.reason)
    phrases.push(compactText(reason ? `${exclusion.title} (${reason})` : exclusion.title, 110))
  }
  for (const feature of resolved.excludedFeatures) {
    phrases.push(compactText(feature.title, 110))
  }
  for (const fact of resolved.facts.filter((item) => item.isExclusion)) {
    phrases.push(compactText(trimPeriod(fact.value), 110))
  }
  return uniqueTexts(phrases)
}

function resolvePurpose(project: ProjectRecord): string | null {
  const candidate =
    project.description.trim() ||
    project.confirmedDiscovery?.ideaText.trim() ||
    project.discoveryDraft?.ideaText.trim() ||
    ''
  if (!candidate) return null
  return compactText(trimPeriod(candidate), 180)
}

function resolveDiscoveryHighlights(resolved: ResolvedPrdContext): string[] {
  const prioritized = [
    ...resolved.facts.filter((fact) => fact.isOutcome || fact.isRule || fact.isConstraint),
    ...resolved.facts.filter((fact) => !fact.isOutcome && !fact.isRule && !fact.isConstraint),
  ]
  const highlights: string[] = []
  for (const fact of prioritized) {
    if (fact.isExclusion || fact.isAudience) continue
    const value = compactText(trimPeriod(fact.value), 90)
    if (!value) continue
    if (highlights.some((existing) => existing.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      continue
    }
    highlights.push(value)
    if (highlights.length === 2) break
  }
  return highlights
}

function resolveRequirementTitles(document: PrdDocument): string[] {
  const headings = extractTocHeadings(document.content)
  const headingBySection = new Map(headings.map((heading) => [heading.sectionId, heading.text]))
  const mapped = document.sectionMappings
    .filter((mapping) => mapping.sourceFeatureIds.length > 0)
    .map((mapping) => mapping.headingText || headingBySection.get(mapping.sectionId) || '')
    .map((heading) => stripSectionNumber(heading))
  if (mapped.length > 0) return uniqueTexts(mapped)
  const subheadings = headings
    .filter((heading) => heading.level >= 3)
    .map((heading) => stripSectionNumber(heading.text))
  if (subheadings.length > 0) return uniqueTexts(subheadings)
  return uniqueTexts(
    headings
      .filter((heading) => heading.level >= 2)
      .map((heading) => stripSectionNumber(heading.text)),
  )
}

function buildBaseContext(input: {
  target: ProjectAssistantArtifactTarget
  project: ProjectRecord
  canvasState: ProjectFeatureCanvasState
  sourceRevision: string
}): GenerationConversationContext {
  const { target, project, canvasState, sourceRevision } = input
  const resolved = resolvePrdContext(project, canvasState)
  const features = resolved.features
    .map((feature) => ({
      title: feature.title.trim(),
      subfeatures: (resolved.subfeaturesByFeature.get(feature.id) ?? [])
        .map((subfeature) => subfeature.title.trim())
        .filter(Boolean),
    }))
    .filter((feature) => feature.title.length > 0)
  const featureTitles = uniqueTexts(features.map((feature) => feature.title))
  const subfeatureTitles = uniqueTexts(features.flatMap((feature) => feature.subfeatures))
  const stack = uniqueTexts(resolved.selections.map((selection) => selection.technologyName))
  const designDirection =
    target === 'design' || target === 'tasks' ? resolveDesignDirection(project) : null
  const artifact = project.designGenerationResult

  return {
    target,
    projectId: project.id,
    projectName: resolved.projectName || project.name,
    purpose: resolvePurpose(project),
    modules: uniqueTexts(resolved.modules.map((module) => module.title)),
    features,
    featureTitles,
    subfeatureTitles,
    stack,
    exclusions: resolveExclusions(resolved, canvasState.scopeExclusions ?? []),
    discoveryHighlights: resolveDiscoveryHighlights(resolved),
    sourceRevision,
    requirementTitles: [],
    criteriaCount: 0,
    criterionTitles: [],
    designDirectionPreset:
      designDirection?.designSystemPreset ?? artifact?.designDirection.designSystemPreset ?? null,
    designDirectionSource: designDirection?.source ?? artifact?.designDirection.source ?? null,
    screenCount: artifact?.screens.length ?? 0,
    screenNames: artifact?.screens.map((screen) => screen.name) ?? [],
    designNotApplicable: resolveDesignApplicability(project) === 'not-applicable',
  }
}

export function createSpecGenerationContext(
  project: ProjectRecord,
  canvasState: ProjectFeatureCanvasState,
): GenerationConversationContext {
  return buildBaseContext({
    target: 'prd',
    project,
    canvasState,
    sourceRevision: canvasState.hierarchyRevision,
  })
}

export function createAcGenerationContext(
  project: ProjectRecord,
  prdWorkspaceState: ProjectPrdWorkspaceState,
): GenerationConversationContext {
  const canvasState = project.featureCanvasState ?? emptyCanvasState(project)
  const base = buildBaseContext({
    target: 'ac',
    project,
    canvasState,
    sourceRevision: prdWorkspaceState.document.documentRevision,
  })
  const requirementTitles = resolveRequirementTitles(prdWorkspaceState.document)
  return {
    ...base,
    requirementTitles: requirementTitles.length > 0 ? requirementTitles : base.featureTitles,
  }
}

export function createDesignGenerationContext(
  project: ProjectRecord,
  document: PrdDocument,
  acWorkspace: AcWorkspaceState,
): GenerationConversationContext {
  const canvasState = project.featureCanvasState ?? emptyCanvasState(project)
  const base = buildBaseContext({
    target: 'design',
    project,
    canvasState,
    sourceRevision: `${document.documentRevision}|${acWorkspace.revision}`,
  })
  const direction = resolveDesignDirection(project)
  return {
    ...base,
    requirementTitles: resolveRequirementTitles(document),
    criteriaCount: acWorkspace.criteria.length,
    criterionTitles: uniqueTexts(acWorkspace.criteria.map((criterion) => criterion.title)),
    designDirectionPreset: direction.designSystemPreset,
    designDirectionSource: direction.source,
    screenCount: 0,
    screenNames: [],
  }
}

export function createBuildGenerationContext(
  project: ProjectRecord,
  document: PrdDocument,
  workspace: AcWorkspaceState,
): GenerationConversationContext {
  const canvasState = project.featureCanvasState ?? emptyCanvasState(project)
  const base = buildBaseContext({
    target: 'tasks',
    project,
    canvasState,
    sourceRevision: workspace.revision,
  })
  return {
    ...base,
    requirementTitles: resolveRequirementTitles(document),
    criteriaCount: workspace.criteria.length,
    criterionTitles: uniqueTexts(workspace.criteria.map((criterion) => criterion.title)),
  }
}

function describeScope(context: GenerationConversationContext): string {
  if (context.featureTitles.length > 0) {
    return `the confirmed scope (${joinList(context.featureTitles, 5)})`
  }
  if (context.modules.length > 0) {
    return `the confirmed modules (${joinList(context.modules, 5)})`
  }
  return 'the confirmed project scope'
}

function describeStack(context: GenerationConversationContext): string {
  if (context.stack.length > 0) {
    return joinList(context.stack, 5)
  }
  return 'the confirmed planning decisions'
}

function describeDiscovery(context: GenerationConversationContext): string {
  if (context.discoveryHighlights.length > 0) {
    return `, including ${joinList(context.discoveryHighlights, 2)}`
  }
  return ''
}

function describeExclusions(context: GenerationConversationContext): string {
  if (context.exclusions.length > 0) {
    return `Keep ${joinList(context.exclusions, 3)} outside the first release.`
  }
  return 'Keep every requirement within the confirmed first-release scope.'
}

function describeRequirements(context: GenerationConversationContext): string {
  if (context.requirementTitles.length > 0) {
    const count = context.requirementTitles.length
    return `${count} mapped requirement ${plural(count, 'area')}, including ${joinList(context.requirementTitles, 4)}`
  }
  if (context.featureTitles.length > 0) {
    return `the requirements for ${joinList(context.featureTitles, 4)}`
  }
  return 'the confirmed Spec requirements'
}

function designCoverageForBuild(context: GenerationConversationContext): string {
  if (context.designNotApplicable) {
    return ' (Design does not apply to this stack)'
  }
  if (context.screenCount > 0) {
    return ` and ${context.screenCount} design ${plural(context.screenCount, 'screen')} (${joinList(context.screenNames, 3)})`
  }
  return ''
}

export function buildGenerationStartMessages(
  context: GenerationConversationContext,
): GenerationConversationStart {
  const name = context.projectName
  const purposeSentence = context.purpose ? `Product purpose: ${context.purpose}.` : null
  if (context.target === 'prd') {
    const instructionParts = [
      `Create the product specification for ${name} using its confirmed Discovery, scope, and technology stack.`,
    ]
    if (purposeSentence) instructionParts.push(purposeSentence)
    instructionParts.push(`Cover ${describeScope(context)}.`)
    if (context.subfeatureTitles.length > 0) {
      instructionParts.push(
        `Include the confirmed subfeatures, including ${joinList(context.subfeatureTitles, 4)}.`,
      )
    }
    if (context.discoveryHighlights.length > 0) {
      instructionParts.push(`Reflect the confirmed decisions${describeDiscovery(context)}.`)
    }
    if (context.stack.length > 0) {
      instructionParts.push(`Ground technical requirements in ${describeStack(context)}.`)
    }
    instructionParts.push(describeExclusions(context))

    const structureTarget =
      context.features.length > 0
        ? joinList(context.featureTitles, 4)
        : context.modules.length > 0
          ? joinList(context.modules, 4)
          : 'the confirmed project scope'
    const preparationParts = [
      `I'll structure the Spec around ${structureTarget}.`,
      context.stack.length > 0
        ? `I'll use the confirmed ${describeStack(context)} selections${context.subfeatureTitles.length > 0 ? ` and include the verified subfeature details (${joinList(context.subfeatureTitles, 3)})` : ''}.`
        : `I'll keep the requirements tied to the confirmed Discovery and Scope${context.subfeatureTitles.length > 0 ? `, including ${joinList(context.subfeatureTitles, 3)}` : ''}.`,
      context.exclusions.length > 0
        ? `I'll keep ${joinList(context.exclusions, 3)} outside the first release.`
        : 'I will keep the document aligned to the confirmed first-release boundaries.',
    ]
    return {
      instruction: instructionParts.join(' '),
      preparation: preparationParts.join(' '),
    }
  }

  if (context.target === 'ac') {
    const requirementDescription = describeRequirements(context)
    const instructionParts = [`Convert the ${name} Spec into testable acceptance criteria.`]
    if (purposeSentence) instructionParts.push(purposeSentence)
    instructionParts.push(
      `Cover ${requirementDescription} with positive scenarios and negative or failure cases.`,
      'Keep each criterion traceable to its source requirement and stay within the confirmed first-release scope.',
    )
    if (context.subfeatureTitles.length > 0) {
      instructionParts.push(
        `Include the subfeature behaviour (${joinList(context.subfeatureTitles, 3)}) where the Spec defines it.`,
      )
    }
    if (context.exclusions.length > 0) {
      instructionParts.push(`Keep ${joinList(context.exclusions, 3)} out of scope.`)
    }
    const preparationParts = [
      `I'll turn ${requirementDescription} into testable criteria with positive flows and negative or failure cases.`,
      `Each criterion will stay linked to its source requirement and the confirmed ${joinList(context.featureTitles, 3) || 'feature'} scope.`,
    ]
    return {
      instruction: instructionParts.join(' '),
      preparation: preparationParts.join(' '),
    }
  }

  if (context.target === 'design') {
    const directionPreset = context.designDirectionPreset ?? 'project'
    const directionLabel =
      context.designDirectionSource === 'selected'
        ? `the selected ${directionPreset} Design Direction`
        : `the ${directionPreset} Design Direction`
    const criterionDescription =
      context.criterionTitles.length > 0
        ? `, including ${joinList(context.criterionTitles, 3)}`
        : ''
    const instructionParts = [
      `Create the design screens for ${name} from its confirmed UI requirements (${joinList(context.featureTitles, 5) || joinList(context.modules, 4) || 'the confirmed scope'}).`,
    ]
    if (purposeSentence) instructionParts.push(purposeSentence)
    instructionParts.push(
      `Use ${directionLabel} and ${context.criteriaCount} applicable acceptance ${plural(context.criteriaCount, 'criterion', 'criteria')}${criterionDescription}.`,
    )
    if (context.exclusions.length > 0) {
      instructionParts.push(`Do not add screens for ${joinList(context.exclusions, 3)}.`)
    }
    const preparationParts = [
      `I'll map ${describeScope(context)} into screens and apply the ${directionPreset} design direction.`,
      `Each screen will stay linked to its confirmed features and the ${context.criteriaCount} acceptance ${plural(context.criteriaCount, 'criterion', 'criteria')}${criterionDescription}.`,
      context.exclusions.length > 0
        ? `I'll leave ${joinList(context.exclusions, 3)} out of the design.`
        : 'I will keep the screens inside the confirmed first-release scope.',
    ]
    return {
      instruction: instructionParts.join(' '),
      preparation: preparationParts.join(' '),
    }
  }

  const designClause = designCoverageForBuild(context)
  const criterionDescription =
    context.criterionTitles.length > 0 ? `, including ${joinList(context.criterionTitles, 3)}` : ''
  const instructionParts = [
    `Organize the implementation of ${name} into phases, tasks, dependencies, and priorities from its confirmed sources.`,
  ]
  if (purposeSentence) instructionParts.push(purposeSentence)
  instructionParts.push(
    `Use the Spec requirements (${describeRequirements(context)}), ${context.criteriaCount} acceptance ${plural(context.criteriaCount, 'criterion', 'criteria')}${designClause}, and ${describeScope(context)}.`,
    'Preserve traceability between tasks, the Spec, acceptance criteria, and confirmed features.',
  )
  if (context.exclusions.length > 0) {
    instructionParts.push(`Do not plan work for ${joinList(context.exclusions, 3)}.`)
  }
  const preparationParts = [
    `I'll break ${describeScope(context)} into phased tasks with prerequisites and priorities.`,
    `I'll trace the work to the ${context.requirementTitles.length > 0 ? `${context.requirementTitles.length} Spec requirement ${plural(context.requirementTitles.length, 'area')}` : 'Spec requirements'} and ${context.criteriaCount} acceptance ${plural(context.criteriaCount, 'criterion', 'criteria')}${criterionDescription}${designClause}.`,
  ]
  return {
    instruction: instructionParts.join(' '),
    preparation: preparationParts.join(' '),
  }
}

export function resolveCommittedArtifactRevision(
  project: ProjectRecord,
  target: ProjectAssistantArtifactTarget,
): string | null {
  if (target === 'prd') {
    if (!hasCommittedPrd(project)) return null
    if (project.prdWorkspaceState?.document.documentRevision) {
      return project.prdWorkspaceState.document.documentRevision
    }
    if (!project.initialPrdHandoff) return null
    const initialized = initializePrdWorkspaceFromProject(project)
    return initialized.ok ? initialized.state.document.documentRevision : null
  }
  if (target === 'ac') {
    if (!hasCommittedAcceptanceCriteria(project)) return null
    if (project.acWorkspaceState?.revision) return project.acWorkspaceState.revision
    const result = project.acceptanceCriteriaGenerationResult
    if (!result) return null
    return createAcWorkspaceFromGeneration(
      project.id,
      result,
      undefined,
      project.featureCanvasState?.nodes ?? [],
    ).revision
  }
  if (target === 'design') {
    if (!hasCommittedDesign(project)) return null
    return project.designGenerationResult?.versionId ?? null
  }
  if (!hasCommittedTasks(project)) return null
  if (project.taskWorkspaceState?.planRevision) return project.taskWorkspaceState.planRevision
  const result = project.taskGenerationResult
  if (!result) return null
  return initializeTaskWorkspace(project.id, result).planRevision
}

interface CompletionCriterion {
  title: string
  moduleTitle: string
  scenarioType: string | null
}

function resolveCommittedCriteria(project: ProjectRecord): CompletionCriterion[] {
  const result = project.acceptanceCriteriaGenerationResult
  if (result) {
    return result.criteria.map((criterion) => ({
      title: criterion.title,
      moduleTitle: criterion.moduleTitle,
      scenarioType: criterion.scenarioType ?? null,
    }))
  }
  return (project.acWorkspaceState?.criteria ?? []).map((criterion) => ({
    title: criterion.title,
    moduleTitle: criterion.moduleTitle,
    scenarioType: criterion.scenarioType ?? null,
  }))
}

export function buildGenerationCompletion(
  context: GenerationConversationContext,
  committedProject: ProjectRecord,
): GenerationConversationCompletion | null {
  const artifactRevision = resolveCommittedArtifactRevision(committedProject, context.target)
  if (!artifactRevision) return null

  if (context.target === 'prd') {
    const handoff = committedProject.initialPrdHandoff
    const headings = uniqueTexts(
      (handoff?.sections ?? []).map((section) => stripSectionNumber(section.heading)),
    )
    const featureCount = handoff?.featureTraceability.length ?? context.featureTitles.length
    const parts: string[] = []
    if (headings.length > 0) {
      parts.push(
        `The Spec is ready for ${context.projectName}. It covers ${headings.length} ${plural(headings.length, 'section')}${featureCount > 0 ? ` for ${featureCount} confirmed ${plural(featureCount, 'feature')}` : ''}, including ${joinList(headings, 3)}.`,
      )
    } else {
      parts.push(`The Spec is ready for ${context.projectName}.`)
    }
    const exclusions = uniqueTexts([
      ...(handoff?.scopeExclusions?.map((exclusion) => exclusion.title) ?? []),
      ...context.exclusions,
    ])
    if (exclusions.length > 0) {
      parts.push(`It keeps ${joinList(exclusions, 3)} outside the first release.`)
    }
    return { content: parts.join(' '), artifactRevision }
  }

  if (context.target === 'ac') {
    const criteria = resolveCommittedCriteria(committedProject)
    const modules = uniqueTexts(criteria.map((criterion) => criterion.moduleTitle))
    const titles = uniqueTexts(criteria.map((criterion) => criterion.title))
    const scenarioLabels = uniqueTexts(
      criteria
        .map((criterion) =>
          criterion.scenarioType ? (DESIGN_SCENARIO_LABELS[criterion.scenarioType] ?? '') : '',
        )
        .filter(Boolean),
    )
    const scenarioClause =
      scenarioLabels.length > 0 ? ` with ${joinList(scenarioLabels, 3)} coverage` : ''
    const moduleClause =
      modules.length > 0 ? ` across ${modules.length} ${plural(modules.length, 'area')}` : ''
    const titleClause = titles.length > 0 ? `, including ${joinList(titles, 3)}` : ''
    return {
      content:
        criteria.length > 0
          ? `The acceptance criteria are ready for ${context.projectName}. They cover ${criteria.length} ${plural(criteria.length, 'criterion', 'criteria')}${moduleClause}${scenarioClause}${titleClause}.`
          : `The acceptance criteria are ready for ${context.projectName}.`,
      artifactRevision,
    }
  }

  if (context.target === 'design') {
    const artifact = committedProject.designGenerationResult
    const screens = artifact?.screens ?? []
    const names = uniqueTexts(screens.map((screen) => screen.name))
    const preset = artifact?.designDirection.designSystemPreset ?? context.designDirectionPreset
    const criteriaCount = resolveCommittedCriteria(committedProject).length
    const traceClause =
      criteriaCount > 0
        ? ` The screens stay linked to ${criteriaCount} acceptance ${plural(criteriaCount, 'criterion', 'criteria')} and their confirmed features.`
        : ''
    return {
      content: `The design is ready for ${context.projectName}. It includes ${screens.length} ${plural(screens.length, 'screen')}${names.length > 0 ? `, including ${joinList(names, 3)}` : ''}${preset ? `, using the ${preset} design direction` : ''}.${traceClause}`,
      artifactRevision,
    }
  }

  const result = committedProject.taskGenerationResult
  const workspace = committedProject.taskWorkspaceState
  const tasks = workspace?.tasks ?? result?.tasks ?? []
  const phases = workspace?.phases ?? result?.phases ?? []
  const phaseIds = new Set(tasks.map((task) => task.phaseId ?? task.groupId).filter(Boolean))
  const phaseCount = phases.length > 0 ? phases.length : phaseIds.size
  const dependencyLinks = tasks.reduce((total, task) => total + task.prerequisiteTaskIds.length, 0)
  const highPriority = tasks.filter((task) => task.priority === 'high').length
  const phaseTitles = uniqueTexts(phases.map((phase) => phase.title))
  const dependencyClause =
    dependencyLinks > 0
      ? ` with ${dependencyLinks} dependency ${plural(dependencyLinks, 'link')}`
      : ''
  const priorityClause =
    highPriority > 0
      ? `, including ${highPriority} high-priority ${plural(highPriority, 'task')}`
      : ''
  const phaseClause = phaseTitles.length > 0 ? ` It starts with ${joinList(phaseTitles, 3)}.` : ''
  return {
    content:
      tasks.length > 0
        ? `The build plan is ready for ${context.projectName}. It organizes ${tasks.length} ${plural(tasks.length, 'task')} into ${phaseCount} ${plural(phaseCount, 'phase')}${dependencyClause}${priorityClause}.${phaseClause}`
        : `The build plan is ready for ${context.projectName}.`,
    artifactRevision,
  }
}
