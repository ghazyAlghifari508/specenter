import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { stripSectionNumber } from '@/features/prd/domain/document-identity'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import { resolveDesignArtifactScreens } from '@/features/design/domain/artifact-content'
import {
  describeDesignElementTarget,
  firstHeadingTarget,
  normalizeElementText,
} from '@/features/design/domain/content-editing'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { PrdJsonNode } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectAssistantArtifactTarget,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import type { ProjectTechStackDraft } from '@/schemas/tech-stack'

export type ShortcutIconKey =
  | 'file-text'
  | 'workflow'
  | 'plus'
  | 'pencil'
  | 'split'
  | 'type'
  | 'trash'
  | 'settings'

export type ShortcutActionKind = 'tech-stack' | 'simple'

export interface ContextualShortcut {
  id: string
  label: string
  icon: ShortcutIconKey
  prompt: string
  target: ProjectAssistantArtifactTarget
  action: {
    kind: ShortcutActionKind
    key: string
  }
}

/** Everything shortcuts depend on; other project changes never affect them. */
export type ShortcutProject = Pick<
  ProjectRecord,
  | 'id'
  | 'name'
  | 'featureCanvasState'
  | 'prdWorkspaceState'
  | 'acWorkspaceState'
  | 'acceptanceCriteriaGenerationResult'
  | 'designGenerationResult'
  | 'taskWorkspaceState'
  | 'taskGenerationResult'
  | 'techStackDraft'
>

const MAX_SHORTCUTS = 4
const MAX_LABEL_LENGTH = 32
/** The assistant accepts instructions of up to 2,000 characters. */
const MAX_PROMPT_LENGTH = 2_000
const MAX_QUOTED_SELECTION_LENGTH = 600

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** Progressively shorter names a person would use for the same subject. */
function subjectNames(subject: string): string[] {
  const full = normalizeSpaces(stripSectionNumber(subject))
  const withoutAside = normalizeSpaces(full.replace(/\s*\([^)]*\)/g, ''))
  const mainClause = withoutAside.split(
    /\s+(?:and|with|for|via|using|to|dan|dengan|untuk)\s+|\s*[,:;/&–—]\s*/i,
  )[0]
  return [full, withoutAside, mainClause ?? '']
}

/**
 * Builds a label from whole words. A subject that cannot be named briefly gets
 * the authored alternative instead of a cut-off name; the prompt always
 * carries the full name.
 */
function shortLabel(
  template: (subject: string) => string,
  subject: string | readonly string[],
  alternative: string,
): string {
  for (const name of [subject].flat().flatMap(subjectNames)) {
    const label = template(name)
    if (name && label.length <= MAX_LABEL_LENGTH) return label
  }
  return alternative
}

function isUsableShortcut({ label, prompt }: ContextualShortcut): boolean {
  return (
    label.length > 0 &&
    label.length <= MAX_LABEL_LENGTH &&
    !/…|\.{3}/.test(label) &&
    prompt.length > label.length &&
    prompt.length <= MAX_PROMPT_LENGTH &&
    /[.?!]$/.test(prompt) &&
    !prompt.endsWith('...')
  )
}

/** Rejects unusable suggestions and anything that repeats an earlier one. */
function finalizeShortcuts(
  shortcuts: readonly ContextualShortcut[],
  limit = MAX_SHORTCUTS,
): ContextualShortcut[] {
  const seen = new Set<string>()
  const result: ContextualShortcut[] = []
  for (const candidate of shortcuts) {
    if (result.length >= limit) break
    const shortcut = {
      ...candidate,
      label: normalizeSpaces(candidate.label),
      prompt: normalizeSpaces(candidate.prompt),
    }
    if (!isUsableShortcut(shortcut)) continue
    const keys = [
      `id:${shortcut.id}`,
      `label:${shortcut.label.toLowerCase()}`,
      `prompt:${shortcut.prompt.toLowerCase()}`,
    ]
    if (keys.some((key) => seen.has(key))) continue
    for (const key of keys) seen.add(key)
    result.push(shortcut)
  }
  return result
}

function selectedStackNames(draft: ProjectTechStackDraft): string[] {
  return draft.selections.flatMap((selection) => {
    const technology = resolveTechnology(selection.technologyId, draft.customTechnologies)
    const name =
      technology?.name ||
      selection.customContext?.trim() ||
      draft.categories.find((item) => item.id === selection.categoryId)?.name
    return name ? [name] : []
  })
}

function techStackShortcut(project: ShortcutProject): ContextualShortcut {
  const names = project.techStackDraft ? selectedStackNames(project.techStackDraft) : []
  const current = names.length > 0 ? ` (currently ${names.join(', ')})` : ''
  return {
    id: 'prd-change-tech-stack',
    label: 'Change technology stack',
    icon: 'settings',
    prompt:
      `I want to revise the confirmed technology stack for ${project.name}` +
      `${current.length <= MAX_QUOTED_SELECTION_LENGTH ? current : ''}. ` +
      'Help me identify the technology to replace or add and what it affects, then direct me to the Tech Stack editor to save the change there. Do not change the Spec yet.',
    target: 'prd',
    action: { kind: 'tech-stack', key: 'open-tech-stack' },
  }
}

interface FeatureEntry {
  id: string
  title: string
  moduleTitle: string | null
  parentFeatureId?: string | null
  parentFeatureTitle?: string
}

/**
 * Titles such as "Manage monthly budgets" or "Kelola anggaran" already start
 * with their own verb.
 */
const ACTION_TITLE =
  /^(?:add|approve|archive|assign|browse|calculate|cancel|change|choose|compare|configure|confirm|connect|create|delete|edit|export|filter|find|generate|import|invite|manage|monitor|organize|pay|plan|publish|record|remove|request|review|save|schedule|search|select|send|set|share|show|sign|sort|submit|track|update|upload|use|verify|view|atur|bagikan|batalkan|bayar|buat|cari|catat|edit|ekspor|hapus|impor|kelola|kirim|lacak|lihat|pantau|pesan|pilih|setujui|simpan|tambah|tambahkan|ubah|undang|unduh|unggah|verifikasi)\s/i

/** Names that read naturally after another verb, from specific to broad. */
function labelSubjects(feature: FeatureEntry): string[] {
  return [feature.title, feature.parentFeatureTitle, feature.moduleTitle].filter(
    (title): title is string => Boolean(title) && !ACTION_TITLE.test(title ?? ''),
  )
}

function featureName(feature: FeatureEntry): string {
  return ACTION_TITLE.test(feature.title) ? `"${feature.title}"` : feature.title
}

function moduleTitleFor(
  nodes: readonly FeatureHierarchyNode[],
  feature: FeatureHierarchyNode,
): string | null {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  let parentId = feature.parentId
  while (parentId) {
    const parent = byId.get(parentId)
    if (!parent) return null
    if (parent.kind === 'module') return parent.title
    parentId = parent.parentId
  }
  return null
}

function deriveFeatureEntries(nodes: readonly FeatureHierarchyNode[]): FeatureEntry[] {
  return nodes
    .filter((node) => node.kind === 'feature')
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
    .map((feature) => ({
      id: feature.id,
      title: feature.title,
      moduleTitle: moduleTitleFor(nodes, feature),
    }))
}

function derivePrdTopics(nodes: readonly FeatureHierarchyNode[]): FeatureEntry[] {
  const topics: FeatureEntry[] = []
  const features = nodes
    .filter((node) => node.kind === 'feature')
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
  for (const feature of features) {
    const moduleTitle = moduleTitleFor(nodes, feature)
    const subfeatures = nodes
      .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
      .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
    if (subfeatures.length > 0) {
      for (const subfeature of subfeatures) {
        topics.push({
          id: subfeature.id,
          title: subfeature.title,
          moduleTitle,
          parentFeatureId: feature.id,
          parentFeatureTitle: feature.title,
        })
      }
    } else {
      topics.push({ id: feature.id, title: feature.title, moduleTitle })
    }
  }
  return topics
}

function collectDocumentText(node: PrdJsonNode): string {
  if (typeof node.text === 'string') return node.text
  return (node.content ?? []).map(collectDocumentText).join(' ')
}

function collectHeadings(node: PrdJsonNode, headings: Map<string, string>): void {
  if (node.type === 'heading') {
    const blockId = typeof node.attrs?.blockId === 'string' ? node.attrs.blockId : null
    const text = collectDocumentText(node).trim()
    if (blockId && text) headings.set(blockId, text)
  }
  for (const child of node.content ?? []) collectHeadings(child, headings)
}

function prioritizeMentionedFeatures(
  features: readonly FeatureEntry[],
  documentText: string,
): FeatureEntry[] {
  const normalized = documentText.toLowerCase()
  const mentioned = features.filter((feature) => {
    const title = feature.title.toLowerCase()
    const stem = title.replace(/(?:\s+(?:management|settings|history|details|flow))$/, '').trim()
    return normalized.includes(title) || (stem.length >= 4 && normalized.includes(stem))
  })
  return [...mentioned, ...features.filter((feature) => !mentioned.includes(feature))]
}

interface SectionInfo {
  sectionId: string
  title: string
}

function featureSectionFor(
  features: readonly FeatureEntry[],
  mappings: readonly { sectionId: string; headingText: string; sourceFeatureIds: string[] }[],
  headings: ReadonlyMap<string, string>,
): Map<string, SectionInfo> {
  const result = new Map<string, SectionInfo>()
  for (const mapping of mappings) {
    for (const featureId of mapping.sourceFeatureIds) {
      if (result.has(featureId)) continue
      result.set(featureId, {
        sectionId: mapping.sectionId,
        title: stripSectionNumber(mapping.headingText),
      })
    }
  }
  for (const feature of features) {
    if (result.has(feature.id)) continue
    if (feature.parentFeatureId) {
      const parentSection = result.get(feature.parentFeatureId)
      if (parentSection) {
        result.set(feature.id, parentSection)
        continue
      }
    }
    const matched = [...headings.entries()].find(([, heading]) => {
      const normalized = stripSectionNumber(heading).toLowerCase()
      return normalized.includes(feature.title.toLowerCase())
    })
    if (matched) {
      result.set(feature.id, {
        sectionId: matched[0],
        title: stripSectionNumber(matched[1]),
      })
    }
  }
  return result
}

function blockExistsInDocument(node: PrdJsonNode, blockId: string): boolean {
  if (node.attrs?.blockId === blockId) return true
  return (node.content ?? []).some((child) => blockExistsInDocument(child, blockId))
}

/**
 * Words that show a Spec already covers a topic. They only decide which review
 * is offered first: a Spec may be written in any language, so a missing word
 * never becomes a claim that the content is missing.
 */
const SPEC_TOPICS = {
  errors: /\b(?:errors?|fail(?:s|ed|ures?)?|invalid|retry|recover\w*|gagal|kesalahan|galat)\b/i,
  access: /\b(?:roles?|permissions?|admin(?:istrator)?s?|peran|hak akses|izin)\b/i,
  offline: /\b(?:offline|luring)\b/i,
}

function specReviews(documentText: string, specName: string): ContextualShortcut[] {
  const review = (key: string, label: string, prompt: string): ContextualShortcut => ({
    id: `prd-review-${key}`,
    label,
    icon: 'file-text',
    prompt,
    target: 'prd',
    action: { kind: 'simple', key: 'review-quality' },
  })
  const errors = review(
    'error-states',
    'Review error handling',
    `Review the workflows in the ${specName} and identify any that do not define what happens on invalid input, failed actions, or interrupted work. Propose requirements for the gaps you find.`,
  )
  return [
    ...(SPEC_TOPICS.errors.test(documentText) ? [] : [errors]),
    ...(SPEC_TOPICS.access.test(documentText)
      ? [
          review(
            'access',
            'Review access permissions',
            `Review the user roles defined in the ${specName} and identify missing or ambiguous access-control requirements, including what each role can view, change, and approve.`,
          ),
        ]
      : []),
    ...(SPEC_TOPICS.offline.test(documentText)
      ? [
          review(
            'offline',
            'Review offline behavior',
            `Review the offline behavior described in the ${specName} and identify what is unclear about available actions, unsynchronized changes, and conflicts after reconnecting.`,
          ),
        ]
      : []),
    errors,
  ]
}

function buildPrdShortcuts(input: {
  project: ShortcutProject
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  // While the Spec is still being written its confirmed scope is the context.
  const document = project.prdWorkspaceState?.document
  const nodes = project.featureCanvasState?.nodes ?? []
  const features = derivePrdTopics(nodes)
  const headings = new Map<string, string>()
  if (document) collectHeadings(document.content, headings)
  const documentText = document ? collectDocumentText(document.content) : ''
  const orderedFeatures = prioritizeMentionedFeatures(features, documentText)
  const sectionForFeature = featureSectionFor(
    orderedFeatures,
    document?.sectionMappings ?? [],
    headings,
  )

  const selectedCandidate =
    input.selectedContext?.target === 'prd' ? input.selectedContext.context : null
  const selectedValid = Boolean(
    document &&
    selectedCandidate &&
    selectedCandidate.projectId === project.id &&
    selectedCandidate.documentId === document.id &&
    selectedCandidate.baseRevision === document.documentRevision &&
    (!selectedCandidate.sectionId || headings.has(selectedCandidate.sectionId)) &&
    (!selectedCandidate.blockId ||
      blockExistsInDocument(document.content, selectedCandidate.blockId)),
  )
  const selected = selectedValid ? selectedCandidate : null
  const specName = `${project.name} Spec`
  /** Only names a section that is known to contain the feature. */
  const locationOf = (feature: FeatureEntry): string => {
    const section = sectionForFeature.get(feature.id)?.title
    return section ? `the ${section} section of the ${specName}` : `the ${specName}`
  }
  const extendFeature = (feature: FeatureEntry): ContextualShortcut => ({
    id: `prd-extend-${feature.id}`,
    label: shortLabel((name) => `Extend ${name}`, labelSubjects(feature), 'Extend a core workflow'),
    icon: 'plus',
    prompt: `Extend the functional requirements for ${featureName(feature)} in ${locationOf(feature)}. Add validation, failure handling, and recovery behavior without rewriting unrelated sections.`,
    target: 'prd',
    action: { kind: 'simple', key: 'extend-feature' },
  })
  const reviseFeature = (feature: FeatureEntry): ContextualShortcut => ({
    id: `prd-revise-${feature.id}`,
    label: shortLabel(
      (name) => `Revise ${name}`,
      labelSubjects(feature),
      'Revise unclear requirements',
    ),
    icon: 'pencil',
    prompt: `Revise the functional requirements for ${featureName(feature)} in ${locationOf(feature)}. Clarify the expected behavior, constraints, and edge cases while preserving the confirmed scope.`,
    target: 'prd',
    action: { kind: 'simple', key: 'revise-feature' },
  })
  const clarifyFlow = (feature: FeatureEntry): ContextualShortcut => ({
    id: `prd-flow-${feature.id}`,
    label: shortLabel(
      (name) => `Clarify ${name} flow`,
      labelSubjects(feature),
      'Clarify workflow steps',
    ),
    icon: 'workflow',
    prompt: `Update the workflow requirements for ${featureName(feature)} in ${locationOf(feature)}. Make the steps, state changes, and expected outcomes explicit while preserving existing behavior.`,
    target: 'prd',
    action: { kind: 'simple', key: 'clarify-flow' },
  })
  const reviews = specReviews(documentText, specName)

  const shortcuts: ContextualShortcut[] = []
  if (selected) {
    const sectionTitle = stripSectionNumber(selected.sectionTitle)
    const excerpt = normalizeSpaces(selected.selectedText)
    // The full selection always travels with the request as context.
    const passage =
      excerpt.length <= MAX_QUOTED_SELECTION_LENGTH
        ? `the selected requirement "${excerpt}"`
        : 'the selected requirement'
    if (excerpt) {
      shortcuts.push(
        {
          id: `prd-clarify-${selected.sectionId ?? 'excerpt'}`,
          label: 'Clarify selected requirement',
          icon: 'pencil',
          prompt: `Revise ${passage} in the ${sectionTitle} section of the ${specName}. Make it specific and testable while preserving the confirmed scope.`,
          target: 'prd',
          action: { kind: 'simple', key: 'clarify-selection' },
        },
        {
          id: `prd-cover-${selected.sectionId ?? 'excerpt'}`,
          label: 'Cover failure cases',
          icon: 'plus',
          prompt: `Extend ${passage} in the ${sectionTitle} section of the ${specName}. Add validation, error handling, and boundary conditions without inventing new features.`,
          target: 'prd',
          action: { kind: 'simple', key: 'extend-selection' },
        },
      )
    }
    const sectionFeatures = orderedFeatures.filter(
      (feature) => sectionForFeature.get(feature.id)?.sectionId === selected.sectionId,
    )
    const [first, second] = sectionFeatures
    if (first) shortcuts.push(clarifyFlow(first))
    if (second) shortcuts.push(extendFeature(second))
  } else {
    const [first, second, third] = orderedFeatures
    if (first) shortcuts.push(extendFeature(first))
    if (second) shortcuts.push(reviseFeature(second))
    shortcuts.push(...reviews.slice(0, 1))
    if (third) shortcuts.push(clarifyFlow(third))
    for (const mapping of orderedFeatures.length === 0 ? (document?.sectionMappings ?? []) : []) {
      const title = stripSectionNumber(mapping.headingText)
      shortcuts.push({
        id: `prd-section-${mapping.sectionId}`,
        label: shortLabel((name) => `Clarify ${name}`, title, 'Clarify a Spec section'),
        icon: 'file-text',
        prompt: `Update the ${title} section of the ${specName}. Clarify ambiguous requirements and state the expected outcomes while preserving the confirmed scope.`,
        target: 'prd',
        action: { kind: 'simple', key: 'update-section' },
      })
    }
  }

  return [...finalizeShortcuts(shortcuts, MAX_SHORTCUTS - 1), techStackShortcut(project)]
}

function acWorkspaceFor(project: ShortcutProject) {
  if (project.acWorkspaceState) return project.acWorkspaceState
  if (!project.acceptanceCriteriaGenerationResult) return null
  return createAcWorkspaceFromGeneration(
    project.id,
    project.acceptanceCriteriaGenerationResult,
    undefined,
    project.featureCanvasState?.nodes ?? [],
  )
}

function buildAcShortcuts(input: {
  project: ShortcutProject
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  const workspace = acWorkspaceFor(project)
  const criteria = workspace?.criteria ?? []
  const features = deriveFeatureEntries(project.featureCanvasState?.nodes ?? [])
  const featureById = new Map(features.map((feature) => [feature.id, feature]))

  const selectedCandidate =
    input.selectedContext?.target === 'ac' ? input.selectedContext.context : null
  const selectedCriterion = selectedCandidate?.criterionId
    ? criteria.find((criterion) => criterion.id === selectedCandidate.criterionId)
    : undefined
  const selectedFeature = selectedCandidate?.featureId
    ? featureById.get(selectedCandidate.featureId)
    : undefined
  const selectedValid = Boolean(
    workspace &&
    selectedCandidate &&
    selectedCandidate.projectId === project.id &&
    selectedCandidate.baseRevision === workspace.revision &&
    (!selectedCandidate.criterionId || selectedCriterion) &&
    (!selectedCandidate.featureId || selectedFeature),
  )
  const activeCriterion = selectedValid ? selectedCriterion : undefined
  const activeFeature = selectedValid ? selectedFeature : undefined

  const prioritizedFeatures: FeatureEntry[] = []
  for (const criterion of criteria) {
    if (!criterion.featureId) continue
    const feature = featureById.get(criterion.featureId)
    if (feature && !prioritizedFeatures.includes(feature)) prioritizedFeatures.push(feature)
  }
  if (activeFeature && !prioritizedFeatures.includes(activeFeature)) {
    prioritizedFeatures.unshift(activeFeature)
  }
  for (const feature of features) {
    if (!prioritizedFeatures.includes(feature)) prioritizedFeatures.push(feature)
  }

  const addCriteria = (feature: FeatureEntry): ContextualShortcut => {
    const covered = new Set(
      criteria
        .filter((criterion) => criterion.featureId === feature.id)
        .map((criterion) => criterion.scenarioType),
    )
    const base = {
      id: `ac-add-${feature.id}`,
      icon: 'plus',
      target: 'ac',
      action: { kind: 'simple', key: 'add-criteria' },
    } as const
    if (covered.size > 0 && !covered.has('validation') && !covered.has('error-handling')) {
      return {
        ...base,
        label: shortLabel(
          (name) => `Cover ${name} failures`,
          labelSubjects(feature),
          'Cover failure cases',
        ),
        prompt: `Add testable acceptance criteria for ${featureName(feature)} in ${project.name}. The existing criteria do not cover invalid input and failure handling yet, so add those scenarios with measurable results and without duplicating existing criteria.`,
      }
    }
    return {
      ...base,
      label: shortLabel(
        (name) => `Add ${name} criteria`,
        labelSubjects(feature),
        'Add edge case criteria',
      ),
      prompt:
        workspace && covered.size === 0
          ? `Add testable acceptance criteria for ${featureName(feature)} in ${project.name}, which has none yet. Cover the main flow, validation, and failure handling described in the confirmed feature scope.`
          : `Add testable acceptance criteria for ${featureName(feature)} in ${project.name}. Cover the boundary conditions and state changes that are easy to overlook, without duplicating other criteria.`,
    }
  }
  const criterionName = (criterion: { displayId?: string; id: string; title: string }) =>
    `acceptance criterion ${criterion.displayId || criterion.id} (${criterion.title})`

  const shortcuts: ContextualShortcut[] = []
  if (activeCriterion) {
    shortcuts.push(
      {
        id: `ac-revise-${activeCriterion.id}`,
        label: 'Clarify selected criterion',
        icon: 'pencil',
        prompt: `Revise ${criterionName(activeCriterion)} in ${project.name}. Clarify the given, when, and then steps so the expected behavior is explicit without changing the feature scope.`,
        target: 'ac',
        action: { kind: 'simple', key: 'revise-criterion' },
      },
      {
        id: `ac-add-condition-${activeCriterion.id}`,
        label: 'Add acceptance condition',
        icon: 'plus',
        prompt: `Extend ${criterionName(activeCriterion)} in ${project.name} with an additional explicit condition or state. Keep the existing scenario and make the new state verifiable.`,
        target: 'ac',
        action: { kind: 'simple', key: 'add-condition' },
      },
    )
  }

  const chosenFeatures = activeFeature
    ? [activeFeature, ...prioritizedFeatures.filter((feature) => feature !== activeFeature)]
    : prioritizedFeatures
  shortcuts.push(...chosenFeatures.slice(0, activeFeature ? 1 : 2).map(addCriteria))

  if (!activeCriterion) {
    const measured =
      criteria.find((criterion) => criterion.featureId === chosenFeatures[0]?.id) ?? criteria[0]
    if (measured) {
      shortcuts.push({
        id: `ac-measure-${measured.id}`,
        label: 'Make a criterion measurable',
        icon: 'workflow',
        prompt: `Revise ${criterionName(measured)} in ${project.name} so the triggering action, allowed state changes, and expected result are explicit and measurable.`,
        target: 'ac',
        action: { kind: 'simple', key: 'revise-transitions' },
      })
    }
    if (criteria.length > 1) {
      shortcuts.push({
        id: 'ac-review-overlap',
        label: 'Find overlapping criteria',
        icon: 'file-text',
        prompt: `Review the ${criteria.length} acceptance criteria for ${project.name} and identify criteria that overlap, contradict each other, or cannot be verified as written. Explain which ones to merge or revise.`,
        target: 'ac',
        action: { kind: 'simple', key: 'review-overlap' },
      })
    }
  }

  if (criteria.length === 0) {
    shortcuts.push(
      workspace
        ? {
            id: 'ac-add-first',
            label: 'Add criteria from scope',
            icon: 'plus',
            prompt: `Add testable acceptance criteria for ${project.name} that cover the main flow, validation, and failure handling of every confirmed feature.`,
            target: 'ac',
            action: { kind: 'simple', key: 'add-criteria' },
          }
        : {
            id: 'ac-review-verifiable',
            label: 'Find unverifiable criteria',
            icon: 'file-text',
            prompt: `Review the acceptance criteria for ${project.name} and identify any that cannot be verified as written. Propose a measurable result for each of them.`,
            target: 'ac',
            action: { kind: 'simple', key: 'review-verifiable' },
          },
    )
  }

  return finalizeShortcuts(shortcuts)
}

function screenReviewShortcut(
  projectName: string,
  screen: { id: string; name: string; acceptanceCriterionIds: readonly string[] },
): ContextualShortcut {
  const linked = screen.acceptanceCriterionIds.length
  return linked > 0
    ? {
        id: `design-criteria-${screen.id}`,
        label: shortLabel((name) => `Check ${name} criteria`, screen.name, 'Check screen criteria'),
        icon: 'file-text',
        prompt: `Check the ${screen.name} screen in ${projectName} against its ${linked} linked acceptance ${linked === 1 ? 'criterion' : 'criteria'} and identify requirements the screen does not show yet.`,
        target: 'design',
        action: { kind: 'simple', key: 'review-criteria' },
      }
    : {
        id: `design-states-${screen.id}`,
        label: shortLabel((name) => `Review ${name} states`, screen.name, 'Review screen states'),
        icon: 'file-text',
        prompt: `Review the ${screen.name} screen in ${projectName} and identify which empty, loading, and error states its purpose requires but the design does not show yet.`,
        target: 'design',
        action: { kind: 'simple', key: 'review-states' },
      }
}

/** Compares screens with the scope; needs no screen content or selection. */
function screenCoverageShortcuts(project: ShortcutProject): ContextualShortcut[] {
  const features = deriveFeatureEntries(project.featureCanvasState?.nodes ?? [])
  return finalizeShortcuts([
    ...features.slice(0, 2).map((feature): ContextualShortcut => ({
      id: `design-coverage-${feature.id}`,
      label: shortLabel(
        (name) => `Check ${name} screens`,
        labelSubjects(feature),
        'Check feature screens',
      ),
      icon: 'workflow',
      prompt: `Review which Design screens support ${featureName(feature)} in ${project.name} and identify the steps of that feature that no screen covers.`,
      target: 'design',
      action: { kind: 'simple', key: 'review-coverage' },
    })),
    {
      id: 'design-coverage',
      label: 'Find missing screens',
      icon: 'file-text',
      prompt: `Compare the Design screens in ${project.name} with the confirmed feature scope and identify the features that no screen covers.`,
      target: 'design',
      action: { kind: 'simple', key: 'review-coverage' },
    },
  ])
}

function buildDesignShortcuts(input: {
  project: ShortcutProject
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  const artifact = project.designGenerationResult
  if (!artifact || artifact.screens.length === 0) return screenCoverageShortcuts(project)
  const screens = resolveDesignArtifactScreens(artifact)
  const selected = input.selectedContext?.target === 'design' ? input.selectedContext.context : null
  const selectedValid = Boolean(
    selected &&
    selected.projectId === project.id &&
    selected.artifactId === artifact.id &&
    selected.versionId === artifact.versionId &&
    selected.sourceRevision === artifact.versionId &&
    screens.some((screen) => screen.id === selected.screenId),
  )
  const selectedScreen =
    selectedValid && selected
      ? screens.find((screen) => screen.id === selected.screenId)
      : undefined

  if (selected && selectedScreen) {
    const shortcuts: ContextualShortcut[] = []
    if (selected.scope === 'element') {
      const html = selectedScreen.html ?? ''
      const target = {
        elementId: selected.elementId ?? null,
        path: selected.elementPath,
        tag: selected.elementTag ?? undefined,
        signature: selected.elementSignature ?? undefined,
      }
      const description = html ? describeDesignElementTarget(html, target) : null
      if (description?.ok) {
        const text = normalizeElementText(description.text)
        const quoted = text && text.length <= MAX_QUOTED_SELECTION_LENGTH ? ` "${text}"` : ''
        const elementName = text || selected.elementLabel || description.tag
        const elementKey = selected.elementId ?? selected.elementPath?.join('-') ?? description.tag
        if (description.textEditable) {
          shortcuts.push({
            id: `design-edit-element-${selectedScreen.id}-${elementKey}`,
            label: shortLabel((name) => `Edit ${name}`, elementName, 'Edit selected text'),
            icon: 'type',
            prompt: `Rewrite the text of the selected ${description.tag} element${quoted} on the ${selectedScreen.name} screen in ${project.name} so it is clearer and fits the purpose of the screen. Keep everything else unchanged.`,
            target: 'design',
            action: { kind: 'simple', key: 'edit-element-text' },
          })
        }
        shortcuts.push({
          id: `design-remove-element-${selectedScreen.id}-${elementKey}`,
          label: shortLabel((name) => `Remove ${name}`, elementName, 'Remove selected element'),
          icon: 'trash',
          prompt: `Remove the selected ${description.tag} element${quoted} from the ${selectedScreen.name} screen in ${project.name} and close the gap it leaves in the layout.`,
          target: 'design',
          action: { kind: 'simple', key: 'remove-element' },
        })
      }
    }
    if (selected.scope === 'frame') {
      if (selectedScreen.html && firstHeadingTarget(selectedScreen.html)) {
        shortcuts.push({
          id: `design-heading-${selectedScreen.id}`,
          label: shortLabel(
            (name) => `Rewrite ${name} heading`,
            selectedScreen.name,
            'Rewrite screen heading',
          ),
          icon: 'type',
          prompt: `Rewrite the heading of the ${selectedScreen.name} screen in ${project.name} so it names the main task on that screen. Keep the layout and all other content unchanged.`,
          target: 'design',
          action: { kind: 'simple', key: 'edit-frame-heading' },
        })
      }
      shortcuts.push(screenReviewShortcut(project.name, selectedScreen))
    }
    if (shortcuts.length > 0) return finalizeShortcuts(shortcuts)
  }

  return finalizeShortcuts(screens.map((screen) => screenReviewShortcut(project.name, screen)))
}

function taskWorkspaceFor(project: ShortcutProject) {
  if (project.taskWorkspaceState) return project.taskWorkspaceState
  if (!project.taskGenerationResult) return null
  return initializeTaskWorkspace(project.id, project.taskGenerationResult)
}

/** Compares the plan with the scope; used while there are no tasks to name. */
function planCoverageShortcuts(project: ShortcutProject): ContextualShortcut[] {
  const features = deriveFeatureEntries(project.featureCanvasState?.nodes ?? [])
  return finalizeShortcuts([
    ...features.slice(0, 2).map((feature): ContextualShortcut => ({
      id: `tasks-coverage-${feature.id}`,
      label: shortLabel(
        (name) => `Check ${name} plan`,
        labelSubjects(feature),
        'Check feature plan',
      ),
      icon: 'file-text',
      prompt: `Review the ${project.name} build plan for ${featureName(feature)} and identify missing implementation steps, verification requirements, or dependencies.`,
      target: 'tasks',
      action: { kind: 'simple', key: 'review-coverage' },
    })),
    {
      id: 'tasks-order',
      label: 'Review build order',
      icon: 'workflow',
      prompt: `Review the order of the ${project.name} build plan and identify work that is blocked unnecessarily or could start earlier.`,
      target: 'tasks',
      action: { kind: 'simple', key: 'review-order' },
    },
  ])
}

const LARGE_TASK_SCOPE_ITEMS = 5

function buildTaskShortcuts(input: {
  project: ShortcutProject
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  const workspace = taskWorkspaceFor(project)
  if (!workspace || workspace.tasks.length === 0) return planCoverageShortcuts(project)
  const taskContext =
    input.selectedContext?.target === 'tasks' ? input.selectedContext.context : null
  const selected = taskContext
    ? workspace.tasks.find((task) => task.id === taskContext.selectedTaskIds[0])
    : undefined
  const taskName = (task: { displayId?: string; id: string; title: string }) =>
    `task ${task.displayId || task.id} (${task.title})`
  const splitTask = (task: (typeof workspace.tasks)[number]): ContextualShortcut => ({
    id: `tasks-split-${task.id}`,
    label: shortLabel((name) => `Split ${name}`, task.displayId || task.id, 'Split a large task'),
    icon: 'split',
    prompt: `Split ${taskName(task)} in the ${project.name} build plan into smaller implementation tasks while preserving its requirement references, dependencies, and intended outcome.`,
    target: 'tasks',
    action: { kind: 'simple', key: 'split-task' },
  })
  const clarifyChecks = (task: (typeof workspace.tasks)[number]): ContextualShortcut => ({
    id: `tasks-checks-${task.id}`,
    label: shortLabel(
      (name) => `Clarify ${name} checks`,
      task.displayId || task.id,
      'Clarify task checks',
    ),
    icon: 'pencil',
    prompt: `Revise the verification requirements of ${taskName(task)} in the ${project.name} build plan so each one names an observable result that proves the task is complete. Keep its scope and dependencies unchanged.`,
    target: 'tasks',
    action: { kind: 'simple', key: 'clarify-checks' },
  })

  if (selected) {
    const shortcuts = [splitTask(selected), clarifyChecks(selected)]
    if (selected.prerequisiteTaskIds.length > 0) {
      shortcuts.push({
        id: `tasks-dependencies-${selected.id}`,
        label: 'Check task dependencies',
        icon: 'workflow',
        prompt: `Review the dependencies of ${taskName(selected)} in the ${project.name} build plan. Explain why each prerequisite is needed and whether any can be removed so the task can start earlier.`,
        target: 'tasks',
        action: { kind: 'simple', key: 'review-dependencies' },
      })
    }
    return finalizeShortcuts(shortcuts)
  }

  const open = workspace.tasks.filter((task) => task.status !== 'Done')
  const shortcuts: ContextualShortcut[] = []
  const dependents = new Map<string, number>()
  for (const id of open.flatMap((task) => task.prerequisiteTaskIds)) {
    dependents.set(id, (dependents.get(id) ?? 0) + 1)
  }
  const blocker = open
    .filter((task) => (dependents.get(task.id) ?? 0) > 0)
    .sort((left, right) => (dependents.get(right.id) ?? 0) - (dependents.get(left.id) ?? 0))[0]
  if (blocker) {
    shortcuts.push({
      id: `tasks-order-${blocker.id}`,
      label: 'Review build order',
      icon: 'workflow',
      prompt: `Review the task dependencies in the ${project.name} build plan, starting with ${taskName(blocker)}, which blocks other tasks. Identify missing or unnecessary prerequisites and tasks that could start earlier.`,
      target: 'tasks',
      action: { kind: 'simple', key: 'review-order' },
    })
  }
  const planned = new Set(workspace.tasks.flatMap((task) => task.sourceCriterionIds))
  const unplanned = (project.acWorkspaceState?.criteria ?? []).filter(
    (criterion) => !planned.has(criterion.id),
  )
  if (unplanned[0]) {
    shortcuts.push({
      id: 'tasks-unplanned-criteria',
      label: 'Plan uncovered criteria',
      icon: 'plus',
      prompt: `Extend the ${project.name} build plan to cover the ${unplanned.length} acceptance ${unplanned.length === 1 ? 'criterion' : 'criteria'} that no task references, starting with "${unplanned[0].title}". Keep existing tasks and their progress unchanged.`,
      target: 'tasks',
      action: { kind: 'simple', key: 'cover-criteria' },
    })
  }
  const largest = [...open].sort(
    (left, right) => right.implementationScope.length - left.implementationScope.length,
  )[0]
  if (largest && largest.implementationScope.length >= LARGE_TASK_SCOPE_ITEMS) {
    shortcuts.push(splitTask(largest))
  }
  if (open[0]) shortcuts.push(clarifyChecks(open[0]))
  return finalizeShortcuts(shortcuts)
}

/**
 * Suggests next steps for the open artifact from the project's own data. It is
 * deterministic: no AI request is made, so nothing can arrive late or for
 * another artifact. While an artifact is still being written, suggestions come
 * from the confirmed scope and make no claims about the unfinished content.
 */
export function generateContextualShortcuts(input: {
  target: ProjectAssistantArtifactTarget
  project: ShortcutProject | null
  selectedContext?: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { target, project } = input
  if (!project) return []
  const selectedContext = input.selectedContext?.target === target ? input.selectedContext : null
  switch (target) {
    case 'prd':
      return buildPrdShortcuts({ project, selectedContext })
    case 'ac':
      return buildAcShortcuts({ project, selectedContext })
    case 'design':
      return buildDesignShortcuts({ project, selectedContext })
    case 'tasks':
      return buildTaskShortcuts({ project, selectedContext })
  }
}

export interface SelectionAction {
  label: string
  action: 'clarity' | 'concise' | 'expand' | 'rewrite'
  prompt: string
}

/** One-step edits of the selected requirement or criterion. */
export function buildSelectionActions(
  selected: SelectedProjectAssistantContext | null,
): SelectionAction[] {
  if (selected?.target === 'prd') {
    const subject = `the selected requirement in the ${stripSectionNumber(selected.context.sectionTitle)} section of the Spec`
    return [
      {
        label: 'Clearer',
        action: 'clarity',
        prompt: `Clarify the wording of ${subject}. Replace vague terms with specific behavior and keep its meaning and scope.`,
      },
      {
        label: 'Concise',
        action: 'concise',
        prompt: `Shorten ${subject}. Remove repetition and filler while keeping every condition and constraint.`,
      },
      {
        label: 'Edge cases',
        action: 'expand',
        prompt: `Expand ${subject} with the validation rules, boundary conditions, and failure handling it needs, without adding new features.`,
      },
      {
        label: 'Testable',
        action: 'rewrite',
        prompt: `Rewrite ${subject} so it names the actor, the trigger, and an observable result that can be tested.`,
      },
    ]
  }
  if (selected?.target === 'ac') {
    const subject = `the selected acceptance criterion "${normalizeSpaces(selected.context.title)}"`
    return [
      {
        label: 'Clearer',
        action: 'clarity',
        prompt: `Clarify the wording of ${subject}. Make each condition unambiguous and keep the behavior it verifies.`,
      },
      {
        label: 'Concise',
        action: 'concise',
        prompt: `Shorten ${subject}. Remove repetition while keeping every condition and the expected result.`,
      },
      {
        label: 'Edge cases',
        action: 'expand',
        prompt: `Expand ${subject} with the validation and boundary conditions it does not verify yet, without changing the feature scope.`,
      },
      {
        label: 'Measurable',
        action: 'rewrite',
        prompt: `Rewrite ${subject} so its precondition, action, and expected result are observable and measurable.`,
      },
    ]
  }
  return []
}
