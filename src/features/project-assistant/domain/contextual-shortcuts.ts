import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectAssistantArtifactTarget,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'

export type ShortcutIconKey =
  | 'search'
  | 'list-checks'
  | 'file-text'
  | 'panels-top-left'
  | 'layout-grid'
  | 'workflow'
  | 'git-branch'
  | 'align-left'
  | 'shield-check'

export interface ContextualShortcut {
  id: string
  label: string
  icon: ShortcutIconKey
  prompt: string
  target: ProjectAssistantArtifactTarget
  quickAction?: string
  contextualAction?: string
}

function compactLabel(value: string, max = 30): string {
  const stripped = value
    .replace(/^\d+(?:\.\d+)*[.)]?\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (stripped.length <= max) return stripped
  const cut = stripped.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > 12 ? cut.slice(0, space) : cut).trim()}…`
}

function lowerFirst(value: string): string {
  if (!value) return value
  return value[0]!.toLowerCase() + value.slice(1)
}

export function generateContextualShortcuts(input: {
  target: ProjectAssistantArtifactTarget
  project: ProjectRecord | null
  selectedContext?: SelectedProjectAssistantContext | null
}): ContextualShortcut[] {
  const { target, project } = input
  if (!project) return []

  const featureNodes = project.featureCanvasState?.nodes ?? []
  const features = featureNodes
    .filter((node) => node.kind === 'feature')
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))

  if (target === 'prd') {
    const document = project.prdWorkspaceState?.document ?? null
    if (!document) return []
    const headings = extractTocHeadings(document.content).filter((heading) => heading.level <= 3)
    const shortcuts: ContextualShortcut[] = []
    for (const heading of headings.slice(0, 2)) {
      shortcuts.push({
        id: `prd-section-${heading.sectionId}`,
        label: `Review ${compactLabel(heading.text)}`,
        icon: 'search',
        prompt: `Review the ${heading.text} section of the ${project.name} Spec. Identify unclear requirements, missing decisions, and gaps against the confirmed project scope. Do not add requirements beyond the confirmed scope.`,
        target: 'prd',
        quickAction: 'review',
      })
    }
    if (features.length > 0) {
      const featureNames = features.slice(0, 4).map((feature) => feature.title)
      shortcuts.push({
        id: 'prd-scope-consistency',
        label: 'Check scope consistency',
        icon: 'git-branch',
        prompt: `Check whether the ${project.name} Spec covers the confirmed scope: ${featureNames.join(', ')}. Identify gaps or conflicts without adding unconfirmed features.`,
        target: 'prd',
        quickAction: 'scope',
      })
    }
    shortcuts.push({
      id: 'prd-missing-requirements',
      label: 'Find missing requirements',
      icon: 'list-checks',
      prompt:
        features.length > 0
          ? `Find missing requirements in the ${project.name} Spec against the confirmed features: ${features
              .slice(0, 4)
              .map((feature) => feature.title)
              .join(', ')}.`
          : `Find missing requirements and open decisions in the ${project.name} Spec.`,
      target: 'prd',
      quickAction: 'missing',
    })
    return shortcuts.slice(0, 4)
  }

  if (target === 'ac') {
    const workspace =
      project.acWorkspaceState ??
      (project.acceptanceCriteriaGenerationResult
        ? createAcWorkspaceFromGeneration(
            project.id,
            project.acceptanceCriteriaGenerationResult,
            undefined,
            featureNodes,
          )
        : null)
    if (!workspace || workspace.criteria.length === 0) return []
    const criteria = workspace.criteria
    const linkedFeatureIds = new Set(
      criteria.map((criterion) => criterion.featureId).filter(Boolean) as string[],
    )
    const candidateFeatures = features.filter((feature) => linkedFeatureIds.has(feature.id))
    const focusFeature =
      candidateFeatures.find((feature) => /\b(payment|checkout|billing)\b/i.test(feature.title)) ??
      candidateFeatures[0] ??
      features[0]
    const focusCriteria = focusFeature
      ? criteria.filter((criterion) => criterion.featureId === focusFeature.id)
      : criteria
    const shortcuts: ContextualShortcut[] = []

    if (focusFeature) {
      const isPayment = /\bpayment\b/i.test(focusFeature.title)
      shortcuts.push({
        id: `ac-edge-${focusFeature.id}`,
        label: isPayment
          ? 'Check payment failures'
          : `Check ${compactLabel(focusFeature.title, 22)} edge cases`,
        icon: 'shield-check',
        prompt: `Review the acceptance criteria for ${focusFeature.title} in ${project.name}. Check validation, failure, and edge-case scenarios against the Spec without duplicating existing criteria.`,
        target: 'ac',
        quickAction: 'edge-cases',
      })
    }
    const focusTitles = focusCriteria
      .slice(0, 3)
      .map((criterion) => criterion.displayId || criterion.title)
    shortcuts.push({
      id: 'ac-testability',
      label: 'Review testability',
      icon: 'search',
      prompt: `Review the ${criteria.length} acceptance criteria in ${project.name} for testability and vague wording${focusTitles.length > 0 ? `, starting with ${focusTitles.join(', ')}` : ''}. Identify criteria that are hard to verify without inventing new product behaviour.`,
      target: 'ac',
    })
    const requirementCount = project.prdWorkspaceState?.document.sectionMappings.length ?? 0
    shortcuts.push({
      id: 'ac-spec-alignment',
      label: 'Align with Spec',
      icon: 'git-branch',
      prompt: `Compare the acceptance criteria in ${project.name} with the current Spec${requirementCount > 0 ? ` (${requirementCount} mapped sections)` : ''} and point out missing or conflicting coverage.`,
      target: 'ac',
    })
    return shortcuts.slice(0, 3)
  }

  if (target === 'design') {
    const artifact = project.designGenerationResult
    const screens = artifact?.screens ?? []
    if (!artifact || screens.length === 0) return []
    const shortcuts: ContextualShortcut[] = []
    const nodeById = new Map(featureNodes.map((node) => [node.id, node]))
    for (const screen of screens.slice(0, 2)) {
      const linkedFeatures = screen.featureIds
        .map((id) => nodeById.get(id)?.title)
        .filter((title): title is string => Boolean(title))
      const subject =
        linkedFeatures.length > 0
          ? linkedFeatures.slice(0, 2).join(' and ')
          : `${screen.name} layout`
      const isCheckout = /\b(checkout|payment)\b/i.test(screen.name)
      shortcuts.push({
        id: `design-review-${screen.id}`,
        label: isCheckout
          ? `Review ${compactLabel(screen.name, 20)} flow`
          : `Review ${compactLabel(screen.name, 20)} layout`,
        icon: 'panels-top-left',
        prompt: isCheckout
          ? `Review the ${screen.name} screen in ${project.name}. Check whether users can understand ${lowerFirst(subject)} and the primary action using the current design and acceptance criteria. Identify issues without inventing new screens or requirements.`
          : `Review the ${screen.name} screen in ${project.name}. Check whether the layout and primary actions are clear for ${lowerFirst(subject)} using the current design and acceptance criteria. Identify usability issues without inventing new requirements.`,
        target: 'design',
      })
    }
    if (screens.length > 1) {
      shortcuts.push({
        id: 'design-navigation',
        label: 'Align screen navigation',
        icon: 'layout-grid',
        prompt: `Review navigation consistency across ${screens
          .slice(0, 4)
          .map((screen) => screen.name)
          .join(
            ', ',
          )} in ${project.name}. Identify mismatched labels or flow gaps while preserving the current structure.`,
        target: 'design',
      })
    }
    return shortcuts.slice(0, 3)
  }

  // Build
  const taskWorkspace =
    project.taskWorkspaceState ??
    (project.taskGenerationResult
      ? initializeTaskWorkspace(project.id, project.taskGenerationResult)
      : null)
  if (!taskWorkspace || taskWorkspace.tasks.length === 0) return []
  const taskContext = input.selectedContext?.target === 'tasks' ? input.selectedContext : null
  const selectedTask = taskContext
    ? taskWorkspace.tasks.find((task) => task.id === taskContext.context.selectedTaskIds[0])
    : undefined
  const shortcuts: ContextualShortcut[] = []
  if (selectedTask) {
    const idLabel = selectedTask.displayId || selectedTask.id
    shortcuts.push({
      id: `tasks-split-${selectedTask.id}`,
      label: `Split ${idLabel}`,
      icon: 'git-branch',
      prompt: `Split ${selectedTask.title} (${idLabel}) into smaller implementation tasks while preserving its acceptance criteria references and dependencies.`,
      target: 'tasks',
    })
    shortcuts.push({
      id: `tasks-review-${selectedTask.id}`,
      label: `Review ${idLabel} dependencies`,
      icon: 'shield-check',
      prompt: `Review the dependencies for ${selectedTask.title} (${idLabel}) in ${project.name}. Identify prerequisite risks and ordering issues without changing the plan.`,
      target: 'tasks',
    })
  } else {
    shortcuts.push({
      id: 'tasks-dependencies',
      label: 'Review task dependencies',
      icon: 'shield-check',
      prompt: `Review the task dependencies in the ${project.name} build plan. Identify prerequisite risks and ordering issues without changing the plan.`,
      target: 'tasks',
    })
    shortcuts.push({
      id: 'tasks-order',
      label: 'Review build order',
      icon: 'workflow',
      prompt: `Review the phase and implementation order of the ${project.name} build plan. Point out ordering risks using the current tasks and dependencies.`,
      target: 'tasks',
    })
  }
  return shortcuts
}
