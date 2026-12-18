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

function projectPossessive(name: string): string {
  const trimmed = name.trim()
  return trimmed.endsWith('s') ? `${trimmed}'` : `${trimmed}'s`
}

function resolveScopeFocus(context: GenerationConversationContext): string {
  const candidates = uniqueTexts([
    ...context.featureTitles,
    ...context.requirementTitles,
    ...context.modules,
  ])
  return joinList(candidates, 4)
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

export function buildGenerationStartMessages(
  context: GenerationConversationContext,
): GenerationConversationStart {
  const projectName = context.projectName.trim() || 'this project'
  const project = projectPossessive(projectName)
  const focus = resolveScopeFocus(context)
  const starts: Record<ProjectAssistantArtifactTarget, GenerationConversationStart> = {
    prd: {
      instruction:
        'Create the Spec from this project’s saved planning context. Preserve confirmed decisions and scope, use a structure that fits the product, and do not add unconfirmed requirements.',
      preparation: `I'll create the Spec for ${projectName} from the saved planning context${focus ? `, centering it on ${focus}` : ''}.\n\nI'll preserve the confirmed decisions and scope, choose a structure that fits the product, and avoid unconfirmed requirements.`,
    },
    ac: {
      instruction:
        'Create the acceptance criteria from the saved Spec and this project’s planning context. Cover confirmed requirements with testable positive and failure cases, and keep each criterion traceable without adding unconfirmed scope.',
      preparation: `I'll derive the acceptance criteria for ${projectName} from the saved Spec${focus ? `, centered on ${focus}` : ''}.\n\nEach criterion will pair a confirmed requirement with testable success and failure cases, and stay traceable to the saved scope.`,
    },
    design: {
      instruction:
        'Create the design from the saved Spec, acceptance criteria, and this project’s planning context. Use the confirmed design direction and scope, and do not add unconfirmed screens or requirements.',
      preparation: `I'll design ${projectName} from the saved Spec and acceptance criteria${focus ? `, covering ${focus}` : ''}.\n\nI'll use the confirmed design direction and limit the screens to requirements the saved artifacts support.`,
    },
    tasks: {
      instruction:
        'Create the build plan from the saved Spec, acceptance criteria, and this project’s planning context. Organize confirmed scope into phases, tasks, dependencies, and priorities without adding unconfirmed work.',
      preparation: `I'll organize ${project} implementation around the confirmed application architecture${focus ? `, including ${focus}` : ''}.\n\nI'll break the work into actionable phases and tasks, preserving the dependencies and priorities established in the saved planning context.`,
    },
  }
  return starts[context.target]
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
  const projectName = committedProject.name || context.projectName
  const finish = (
    summary: string,
    bullets: readonly string[],
  ): GenerationConversationCompletion => ({
    content: [summary, ...(bullets.length > 0 ? ['', ...bullets] : [])].join('\n'),
    artifactRevision,
  })

  if (context.target === 'prd') {
    const handoff = committedProject.initialPrdHandoff
    const document = committedProject.prdWorkspaceState?.document
    const headings = uniqueTexts(
      handoff?.sections.length
        ? handoff.sections.map((section) => stripSectionNumber(section.heading))
        : document
          ? extractTocHeadings(document.content).map((heading) => stripSectionNumber(heading.text))
          : [],
    )
    const featureCount = handoff?.featureTraceability.length ?? 0
    const exclusions = uniqueTexts(
      (handoff?.scopeExclusions ?? []).map((exclusion) => exclusion.title),
    )
    const bullets =
      handoff && handoff.sections.length > 0
        ? handoff.sections.slice(0, 4).map((section) => {
            const heading = stripSectionNumber(section.heading)
            const summary = compactText(trimPeriod(section.content), 110)
            return `- **${heading}**${summary ? `: ${summary}` : ''}`
          })
        : headings.slice(0, 4).map((heading) => `- **${heading}**`)
    if (headings.length > 4) {
      bullets.push(`- Plus ${headings.length - 4} more ${plural(headings.length - 4, 'section')}`)
    }
    if (featureCount > 0) {
      bullets.push(`- Traces ${featureCount} confirmed ${plural(featureCount, 'feature')}`)
    }
    if (exclusions.length > 0) {
      const shown = exclusions
        .slice(0, 3)
        .map((title) => `**${title}**`)
        .join(', ')
      const more = exclusions.length > 3 ? `, and ${exclusions.length - 3} more` : ''
      bullets.push(`- Keeps ${shown}${more} outside the first release`)
    }
    return finish(
      `${projectPossessive(projectName)} Spec is ready. It follows the saved planning context and preserves the confirmed scope without adding requirements.`,
      bullets,
    )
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
    const bullets = criteria
      .slice(0, 4)
      .map(
        (criterion) =>
          `- **${criterion.title}**${criterion.moduleTitle ? ` — ${criterion.moduleTitle}` : ''}`,
      )
    if (titles.length > 4) {
      bullets.push(
        `- Plus ${titles.length - 4} more ${plural(titles.length - 4, 'criterion', 'criteria')}`,
      )
    }
    if (modules.length > 0) {
      bullets.push(
        `- Spans ${modules.length} confirmed ${plural(modules.length, 'area')}: ${joinList(modules, 4)}`,
      )
    }
    if (scenarioLabels.length > 0) {
      bullets.push(`- Exercises ${joinList(scenarioLabels, 4)} scenarios`)
    }
    return finish(
      `${projectPossessive(projectName)} acceptance criteria are ready. They turn the saved Spec into testable checks without adding unconfirmed scope.`,
      bullets,
    )
  }

  if (context.target === 'design') {
    const artifact = committedProject.designGenerationResult
    const screens = artifact?.screens ?? []
    const names = uniqueTexts(screens.map((screen) => screen.name))
    const preset = artifact?.designDirection.designSystemPreset ?? null
    const criteriaCount = resolveCommittedCriteria(committedProject).length
    const bullets = names.slice(0, 4).map((name) => `- **${name}**`)
    if (names.length > 4) {
      bullets.push(`- Plus ${names.length - 4} more ${plural(names.length - 4, 'screen')}`)
    }
    if (preset) {
      bullets.push(`- Uses the **${preset}** design direction`)
    }
    if (criteriaCount > 0) {
      bullets.push(
        `- Stays linked to ${criteriaCount} acceptance ${plural(criteriaCount, 'criterion', 'criteria')} and their confirmed features`,
      )
    }
    const screenClause =
      screens.length > 0 ? ` It covers ${screens.length} ${plural(screens.length, 'screen')}.` : ''
    return finish(`${projectPossessive(projectName)} design is ready.${screenClause}`, bullets)
  }

  const result = committedProject.taskGenerationResult
  const workspace = committedProject.taskWorkspaceState
  const tasks = workspace?.tasks ?? result?.tasks ?? []
  const phases = workspace?.phases ?? result?.phases ?? []
  const phaseIds = new Set(tasks.map((task) => task.phaseId ?? task.groupId).filter(Boolean))
  const phaseCount = phases.length > 0 ? phases.length : phaseIds.size
  const dependencyLinks = tasks.reduce((total, task) => total + task.prerequisiteTaskIds.length, 0)
  const highPriority = tasks.filter((task) => task.priority === 'high').length
  const bullets: string[] = []
  for (const phase of phases.slice(0, 6)) {
    const taskCount = tasks.filter((task) => (task.phaseId ?? task.groupId) === phase.id).length
    const detail = phase.description
      ? compactText(trimPeriod(phase.description), 100)
      : `${taskCount} ${plural(taskCount, 'task')}`
    bullets.push(`- **${phase.title}:** ${detail}`)
  }
  if (phases.length > 6) {
    bullets.push(`- Plus ${phases.length - 6} more ${plural(phases.length - 6, 'phase')}`)
  }
  if (phases.length === 0) {
    if (tasks.length > 0) {
      bullets.push(
        `- Organizes ${tasks.length} ${plural(tasks.length, 'task')} with their dependencies and priorities`,
      )
    }
    if (dependencyLinks > 0) {
      bullets.push(`- Includes ${dependencyLinks} dependency ${plural(dependencyLinks, 'link')}`)
    }
    if (highPriority > 0) {
      bullets.push(`- Highlights ${highPriority} high-priority ${plural(highPriority, 'task')}`)
    }
  }
  const phaseClause = phaseCount > 0 ? ` into ${phaseCount} ${plural(phaseCount, 'phase')}` : ''
  const summary =
    phases.length > 0
      ? `${projectPossessive(projectName)} Build plan is ready. I've organized the implementation${phaseClause}:`
      : `${projectPossessive(projectName)} Build plan is ready.`
  return finish(summary, bullets)
}
