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

const MAX_SHORTCUTS = 4

function compactLabel(value: string, max = 26): string {
  const stripped = value
    .replace(/^\d+(?:\.\d+)*[.)]?\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (stripped.length <= max) return stripped
  const cut = stripped.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > 12 ? cut.slice(0, space) : cut).trim()}…`
}

function selectedStackLabel(draft: ProjectTechStackDraft): string | null {
  const selections = draft.selections
    .map((selection) => {
      const category = draft.categories.find((item) => item.id === selection.categoryId)
      const technology = resolveTechnology(selection.technologyId, draft.customTechnologies)
      if (technology) return technology.name
      if (selection.customContext?.trim()) return selection.customContext.trim()
      return category?.name ?? null
    })
    .filter((value): value is string => Boolean(value))
  if (selections.length === 0) return null
  const listed = selections.slice(0, 6).join(', ')
  return selections.length > 6 ? `${listed}, and ${selections.length - 6} more` : listed
}

function projectPurpose(project: ProjectRecord): string | null {
  const raw =
    project.confirmedDiscovery?.ideaText ||
    project.confirmedDiscovery?.analysisSummary ||
    project.description
  const cleaned = raw?.replace(/\s+/g, ' ').trim()
  if (!cleaned || cleaned.toLowerCase() === project.name.toLowerCase()) return null
  return cleaned.length > 140 ? `${cleaned.slice(0, 137).trim()}...` : cleaned
}

function withPurpose(shortcut: ContextualShortcut, purpose: string | null): ContextualShortcut {
  if (!purpose || shortcut.action.kind === 'tech-stack') return shortcut
  const trimmed = shortcut.prompt.replace(/\s+$/, '')
  if (trimmed.toLowerCase().includes(purpose.toLowerCase())) return shortcut
  const purposeText = /[.!?]$/.test(purpose) ? purpose : `${purpose}.`
  return {
    ...shortcut,
    prompt: `${trimmed.endsWith('.') ? trimmed : `${trimmed}.`} Keep the change aligned with the confirmed project purpose: ${purposeText}`,
  }
}

function techStackShortcut(project: ProjectRecord): ContextualShortcut {
  const stackLabel = project.techStackDraft ? selectedStackLabel(project.techStackDraft) : null
  return {
    id: 'prd-change-tech-stack',
    label: 'Change technology stack',
    icon: 'settings',
    prompt:
      `I want to revise the confirmed technology stack for ${project.name}` +
      `${stackLabel ? ` (currently ${stackLabel})` : ''}. ` +
      'Help me identify the technology to replace or add, then direct me to the existing canonical Tech Stack editing workflow so the change is saved through the Tech Stack draft and its normal save and revision validation. ' +
      'Do not treat this Spec conversation as a technology change.',
    target: 'prd',
    action: { kind: 'tech-stack', key: 'open-tech-stack' },
  }
}

interface FeatureEntry {
  id: string
  title: string
  moduleTitle: string | null
  parentFeatureId?: string | null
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

function uniqueById(shortcuts: readonly ContextualShortcut[]): ContextualShortcut[] {
  const seen = new Set<string>()
  const result: ContextualShortcut[] = []
  for (const shortcut of shortcuts) {
    if (seen.has(shortcut.id)) continue
    seen.add(shortcut.id)
    result.push(shortcut)
  }
  return result
}

function blockExistsInDocument(node: PrdJsonNode, blockId: string): boolean {
  if (node.attrs?.blockId === blockId) return true
  return (node.content ?? []).some((child) => blockExistsInDocument(child, blockId))
}

function buildPrdShortcuts(input: {
  project: ProjectRecord
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  const document = project.prdWorkspaceState?.document
  if (!document) return []
  const nodes = project.featureCanvasState?.nodes ?? []
  const features = derivePrdTopics(nodes)
  const headings = new Map<string, string>()
  collectHeadings(document.content, headings)
  const documentText = collectDocumentText(document.content)
  const orderedFeatures = prioritizeMentionedFeatures(features, documentText)
  const sectionForFeature = featureSectionFor(orderedFeatures, document.sectionMappings, headings)

  const selectedCandidate =
    input.selectedContext?.target === 'prd' ? input.selectedContext.context : null
  const selectedValid = Boolean(
    selectedCandidate &&
    selectedCandidate.projectId === project.id &&
    selectedCandidate.documentId === document.id &&
    selectedCandidate.baseRevision === document.documentRevision &&
    (!selectedCandidate.sectionId || headings.has(selectedCandidate.sectionId)) &&
    (!selectedCandidate.blockId ||
      blockExistsInDocument(document.content, selectedCandidate.blockId)),
  )
  const selected = selectedValid ? selectedCandidate : null
  const selectedFeature = selected?.sectionId
    ? orderedFeatures.find(
        (feature) => sectionForFeature.get(feature.id)?.sectionId === selected.sectionId,
      )
    : undefined
  const shortcuts: ContextualShortcut[] = []
  const entityLimit = MAX_SHORTCUTS - 1

  if (selected) {
    const sectionTitle = stripSectionNumber(selected.sectionTitle)
    const excerpt = selected.selectedText.trim()
    const sectionFeatures = selected.sectionId
      ? orderedFeatures.filter(
          (candidate) => sectionForFeature.get(candidate.id)?.sectionId === selected.sectionId,
        )
      : []
    if (selectedFeature) {
      const sectionLabel = sectionForFeature.get(selectedFeature.id)?.title ?? sectionTitle
      shortcuts.push({
        id: `prd-revise-${selectedFeature.id}`,
        label: `Revise ${compactLabel(selectedFeature.title)}`,
        icon: 'pencil',
        prompt: `Revise the functional requirements for ${selectedFeature.title} in the ${sectionLabel} section of the ${project.name} Spec${
          excerpt ? `, starting with the selected requirement: "${excerpt}"` : ''
        }. Clarify the expected behavior and constraints while preserving existing workflows.`,
        target: 'prd',
        action: { kind: 'simple', key: 'revise-feature' },
      })
      const otherFeature = sectionFeatures.find((candidate) => candidate.id !== selectedFeature.id)
      if (otherFeature) {
        shortcuts.push({
          id: `prd-extend-${otherFeature.id}`,
          label: `Extend ${compactLabel(otherFeature.title)}`,
          icon: 'plus',
          prompt: `Extend the functional requirements for ${otherFeature.title} in ${sectionLabel} of the ${project.name} Spec. Add specific behaviors, conditions, and expected outcomes without rewriting unrelated sections.`,
          target: 'prd',
          action: { kind: 'simple', key: 'extend-feature' },
        })
      } else if (excerpt) {
        shortcuts.push({
          id: `prd-extend-${selectedFeature.id}`,
          label: 'Add detail to selection',
          icon: 'plus',
          prompt: `Extend the selected requirement in ${sectionTitle} of the ${project.name} Spec: "${excerpt}". Include validation, error handling, and boundary conditions without inventing new features.`,
          target: 'prd',
          action: { kind: 'simple', key: 'extend-selection' },
        })
      }
    } else if (excerpt) {
      shortcuts.push({
        id: `prd-clarify-${selected.sectionId ?? 'excerpt'}`,
        label: 'Clarify selected requirement',
        icon: 'pencil',
        prompt: `Clarify the selected requirement in ${sectionTitle} of the ${project.name} Spec: "${excerpt}". Revise it to be more specific and testable while preserving the confirmed scope.`,
        target: 'prd',
        action: { kind: 'simple', key: 'clarify-selection' },
      })
      shortcuts.push({
        id: `prd-extend-${selected.sectionId ?? 'excerpt'}`,
        label: 'Add detail to selection',
        icon: 'plus',
        prompt: `Extend the selected requirement in ${sectionTitle} of the ${project.name} Spec: "${excerpt}". Include validation, error handling, and boundary conditions without inventing new features.`,
        target: 'prd',
        action: { kind: 'simple', key: 'extend-selection' },
      })
    }

    if (selected.sectionId && sectionFeatures.length > 1 && shortcuts.length < entityLimit) {
      shortcuts.push({
        id: `prd-revise-workflow-${selected.sectionId}`,
        label: `Revise ${compactLabel(sectionTitle)} workflow`,
        icon: 'workflow',
        prompt: `Revise the requirements for ${sectionTitle} in ${project.name} (${sectionFeatures
          .slice(0, 4)
          .map((candidate) => candidate.title)
          .join(
            ', ',
          )}). Clarify the end-to-end workflow and status transitions while preserving confirmed scope.`,
        target: 'prd',
        action: { kind: 'simple', key: 'revise-workflow' },
      })
    }
  }

  if (!selected) {
    const featureActions: Array<'extend' | 'revise' | 'update'> = ['extend', 'revise', 'update']
    orderedFeatures.slice(0, entityLimit).forEach((feature, index) => {
      const actionVerb = featureActions[index % featureActions.length]!
      const sectionLabel =
        sectionForFeature.get(feature.id)?.title ?? feature.moduleTitle ?? 'the Spec'
      const labelVerb =
        actionVerb === 'extend' ? 'Extend' : actionVerb === 'revise' ? 'Revise' : 'Update'
      const icon: ShortcutIconKey =
        actionVerb === 'extend' ? 'plus' : actionVerb === 'revise' ? 'pencil' : 'workflow'
      const prompt =
        actionVerb === 'extend'
          ? `Extend the functional requirements for ${feature.title} in the ${sectionLabel} section of the ${project.name} Spec. Add specific behaviors, conditions, and expected outcomes without rewriting unrelated sections.`
          : actionVerb === 'revise'
            ? `Revise the functional requirements for ${feature.title} in the ${sectionLabel} section of the ${project.name} Spec. Clarify the expected behavior and constraints while preserving existing workflows.`
            : `Update the workflow requirements for ${feature.title} in the ${sectionLabel} section of the ${project.name} Spec. Make the required steps, state changes, and expected outcomes explicit while preserving existing behavior.`
      shortcuts.push({
        id: `prd-${actionVerb}-${feature.id}`,
        label: `${labelVerb} ${compactLabel(feature.title)}`,
        icon,
        prompt,
        target: 'prd',
        action: { kind: 'simple', key: `${actionVerb}-feature` },
      })
    })
    if (shortcuts.length === 0) {
      for (const mapping of document.sectionMappings) {
        if (shortcuts.length >= entityLimit) break
        const title = stripSectionNumber(mapping.headingText)
        shortcuts.push({
          id: `prd-section-${mapping.sectionId}`,
          label: `Update ${compactLabel(title)}`,
          icon: 'file-text',
          prompt: `Update the ${title} section of the ${project.name} Spec. Clarify the requirements and expected outcomes while preserving the confirmed project scope.`,
          target: 'prd',
          action: { kind: 'simple', key: 'update-section' },
        })
      }
    }
  }

  const purpose = projectPurpose(project)
  const deduped = uniqueById(shortcuts)
    .slice(0, entityLimit)
    .map((shortcut) => withPurpose(shortcut, purpose))
  return [...deduped, techStackShortcut(project)]
}

function acWorkspaceFor(project: ProjectRecord) {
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
  project: ProjectRecord
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  const workspace = acWorkspaceFor(project)
  if (!workspace || workspace.criteria.length === 0) return []
  const criteria = workspace.criteria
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

  const shortcuts: ContextualShortcut[] = []

  if (activeCriterion) {
    const idLabel = activeCriterion.displayId || activeCriterion.id
    shortcuts.push({
      id: `ac-revise-${activeCriterion.id}`,
      label: `Revise ${compactLabel(activeCriterion.title, 22)}`,
      icon: 'pencil',
      prompt: `Revise acceptance criterion ${idLabel} (${activeCriterion.title}) in ${project.name}. Clarify the given, when, and then steps so the expected behavior is explicit without changing the feature scope.`,
      target: 'ac',
      action: { kind: 'simple', key: 'revise-criterion' },
    })
    shortcuts.push({
      id: `ac-add-condition-${activeCriterion.id}`,
      label: 'Add acceptance condition',
      icon: 'plus',
      prompt: `Extend acceptance criterion ${idLabel} (${activeCriterion.title}) in ${project.name} with an additional explicit condition or state. Keep the existing scenario and make the new state verifiable.`,
      target: 'ac',
      action: { kind: 'simple', key: 'add-condition' },
    })
  }

  const featureSlots = activeCriterion || selectedValid ? 1 : 2
  const chosenFeatures = [...prioritizedFeatures]
  if (activeFeature && chosenFeatures[0] !== activeFeature) {
    chosenFeatures.unshift(activeFeature)
  }
  for (const feature of chosenFeatures.slice(0, featureSlots)) {
    if (shortcuts.length >= MAX_SHORTCUTS) break
    const featureCriteria = criteria.filter((criterion) => criterion.featureId === feature.id)
    shortcuts.push({
      id: `ac-add-${feature.id}`,
      label: `Add ${compactLabel(feature.title, 20)} criteria`,
      icon: 'plus',
      prompt: `Add testable acceptance criteria for ${feature.title} in ${project.name} using the confirmed Spec, covering the missing validation and error-handling scenarios without duplicating existing criteria${
        featureCriteria.length > 0
          ? ` (existing: ${featureCriteria
              .slice(0, 3)
              .map((criterion) => criterion.displayId || criterion.title)
              .join(', ')})`
          : ''
      }.`,
      target: 'ac',
      action: { kind: 'simple', key: 'add-criteria' },
    })
  }

  const reviseTarget =
    activeCriterion ??
    (activeFeature
      ? criteria.find((criterion) => criterion.featureId === activeFeature.id)
      : undefined) ??
    (prioritizedFeatures[0]
      ? criteria.find((criterion) => criterion.featureId === prioritizedFeatures[0]!.id)
      : undefined) ??
    criteria[0]
  if (!activeCriterion && reviseTarget && shortcuts.length < MAX_SHORTCUTS) {
    const idLabel = reviseTarget.displayId || reviseTarget.id
    shortcuts.push({
      id: `ac-revise-status-${reviseTarget.id}`,
      label: `Revise ${compactLabel(reviseTarget.title, 20)}`,
      icon: 'workflow',
      prompt: `Revise acceptance criterion ${idLabel} (${reviseTarget.title}) in ${project.name} so the allowed state transitions and expected results are explicit.`,
      target: 'ac',
      action: { kind: 'simple', key: 'revise-transitions' },
    })
  }

  if (shortcuts.length === 0 && criteria.length > 0) {
    const first = criteria[0]!
    const idLabel = first.displayId || first.id
    shortcuts.push({
      id: `ac-validate-${first.id}`,
      label: `Extend ${compactLabel(first.title, 22)}`,
      icon: 'plus',
      prompt: `Add testable validation acceptance criteria for ${first.title} (${idLabel}) in ${project.name}, covering invalid or incomplete input without duplicating existing criteria.`,
      target: 'ac',
      action: { kind: 'simple', key: 'add-criteria' },
    })
  }

  return uniqueById(shortcuts).slice(0, MAX_SHORTCUTS)
}

function designHeadingShortcut(
  projectName: string,
  screen: { id: string; name: string },
): ContextualShortcut {
  return {
    id: `design-heading-${screen.id}`,
    label: `Edit ${compactLabel(screen.name, 18)} heading`,
    icon: 'type',
    prompt: `Change the heading of the ${screen.name} screen in ${projectName} to "New heading". Replace "New heading" with the exact new heading text.`,
    target: 'design',
    action: { kind: 'simple', key: 'edit-frame-heading' },
  }
}

function buildDesignShortcuts(input: {
  project: ProjectRecord
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  const artifact = project.designGenerationResult
  if (!artifact || artifact.screens.length === 0) return []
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
        const rawLabel =
          normalizeElementText(description.text).slice(0, 40) ||
          selected.elementLabel ||
          description.tag
        const elementLabel = compactLabel(rawLabel, 18)
        if (description.textEditable) {
          shortcuts.push({
            id: `design-edit-element-${selectedScreen.id}-${selected.elementId ?? elementLabel}`,
            label: `Edit ${elementLabel}`,
            icon: 'type',
            prompt: `Change the text of the ${description.tag} ${rawLabel} in the ${selectedScreen.name} screen of ${project.name} to "New text".`,
            target: 'design',
            action: { kind: 'simple', key: 'edit-element-text' },
          })
        }
        shortcuts.push({
          id: `design-remove-element-${selectedScreen.id}-${selected.elementId ?? elementLabel}`,
          label: `Remove ${elementLabel}`,
          icon: 'trash',
          prompt: `Remove the selected ${description.tag} "${rawLabel}" from the ${selectedScreen.name} screen in ${project.name}.`,
          target: 'design',
          action: { kind: 'simple', key: 'remove-element' },
        })
      }
    }
    if (
      selected.scope === 'frame' &&
      selectedScreen.html &&
      firstHeadingTarget(selectedScreen.html)
    ) {
      shortcuts.push(designHeadingShortcut(project.name, selectedScreen))
    }
    if (shortcuts.length > 0) return uniqueById(shortcuts).slice(0, MAX_SHORTCUTS)
  }

  const shortcuts: ContextualShortcut[] = []
  for (const screen of screens) {
    if (shortcuts.length >= MAX_SHORTCUTS) break
    if (!screen.html || !firstHeadingTarget(screen.html)) continue
    shortcuts.push(designHeadingShortcut(project.name, screen))
  }
  return uniqueById(shortcuts).slice(0, MAX_SHORTCUTS)
}

function taskWorkspaceFor(project: ProjectRecord) {
  if (project.taskWorkspaceState) return project.taskWorkspaceState
  if (!project.taskGenerationResult) return null
  return initializeTaskWorkspace(project.id, project.taskGenerationResult)
}

function buildTaskShortcuts(input: {
  project: ProjectRecord
  selectedContext: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { project } = input
  const workspace = taskWorkspaceFor(project)
  if (!workspace || workspace.tasks.length === 0) return []
  const taskContext =
    input.selectedContext?.target === 'tasks' ? input.selectedContext.context : null
  const selected = taskContext
    ? workspace.tasks.find((task) => task.id === taskContext.selectedTaskIds[0])
    : undefined
  if (!selected) return []
  const idLabel = selected.displayId || selected.id
  return [
    {
      id: `tasks-split-${selected.id}`,
      label: `Split ${idLabel}`,
      icon: 'split',
      prompt: `Split task ${idLabel} (${selected.title}) in ${project.name} into smaller implementation tasks while preserving its requirement references, dependencies, and intended outcome.`,
      target: 'tasks',
      action: { kind: 'simple', key: 'split-task' },
    },
  ]
}

export function generateContextualShortcuts(input: {
  target: ProjectAssistantArtifactTarget
  project: ProjectRecord | null
  selectedContext?: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { target, project } = input
  if (!project) return []
  const selectedContext = input.selectedContext?.target === target ? input.selectedContext : null
  const shortcuts =
    target === 'prd'
      ? buildPrdShortcuts({ project, selectedContext })
      : target === 'ac'
        ? buildAcShortcuts({ project, selectedContext })
        : target === 'design'
          ? buildDesignShortcuts({ project, selectedContext })
          : buildTaskShortcuts({ project, selectedContext })
  return uniqueById(shortcuts).slice(0, MAX_SHORTCUTS)
}
