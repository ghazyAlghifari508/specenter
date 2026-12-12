import type { ImplementationTask } from '@/schemas/task'
import type { ProjectRecord } from '@/schemas/project'
import { isValidDependencyGraph } from './dependency-validation'

export interface ImplementationReadiness {
  /** Conservative project-level handoff readiness; independent of Done progress. */
  available: boolean
  reasons: string[]
}

export interface ExportAvailability {
  available: boolean
  artifactIds: string[]
}

function hasStackSelection(project: ProjectRecord): boolean {
  const draft = project.techStackDraft
  if (!draft) {
    return false
  }
  return draft.selections.length > 0 || Object.keys(draft.customTechnologies).length > 0
}

function hasPrd(project: ProjectRecord): boolean {
  return Boolean(
    project.prdWorkspaceState?.document ||
    (project.initialPrdHandoff && project.initialPrdHandoff.sections.length > 0),
  )
}

function hasAc(project: ProjectRecord): boolean {
  return (
    (project.acWorkspaceState?.criteria.length ?? 0) > 0 ||
    Boolean(project.acceptanceCriteriaGenerationResult)
  )
}

/**
 * Planning completeness, not implementation progress: a newly generated plan
 * with every task To do is eligible. All checks use current project data.
 */
export function getImplementationReadiness(
  project: ProjectRecord | null | undefined,
  tasks: readonly ImplementationTask[],
): ImplementationReadiness {
  const reasons: string[] = []
  if (!project) {
    return { available: false, reasons: ['Project is unavailable.'] }
  }
  if (!project.id || !project.name.trim()) {
    reasons.push('Project identity is incomplete.')
  }
  if (!project.confirmedDiscovery) {
    reasons.push('Discovery has not been confirmed.')
  }
  if (!hasStackSelection(project)) {
    reasons.push('No technology stack is selected.')
  }
  if (!hasPrd(project)) {
    reasons.push('Spec is unavailable.')
  }
  if (!hasAc(project)) {
    reasons.push('Acceptance criteria are unavailable.')
  }
  if (tasks.length === 0) {
    reasons.push('Task plan is empty.')
  } else if (!isValidDependencyGraph(tasks, project.id)) {
    reasons.push('Task dependencies are invalid.')
  }
  if (
    project.downstreamArtifactStatus?.acNeedsReview ||
    project.downstreamArtifactStatus?.tasksNeedsReview ||
    tasks.some((task) => task.reviewState.required)
  ) {
    reasons.push('Applicable review requirements are unresolved.')
  }
  return { available: reasons.length === 0, reasons }
}

/** Export stays available for any actual planning artifact, even a partial plan. */
export function getExportAvailability(
  project: ProjectRecord | null | undefined,
): ExportAvailability {
  if (!project) {
    return { available: false, artifactIds: [] }
  }
  const artifactIds: string[] = []
  if (project.confirmedDiscovery || project.discoveryDraft) {
    artifactIds.push('discovery')
  }
  if (project.featureCanvasState || project.featureGenerationHandoff) {
    artifactIds.push('features')
  }
  if (project.techStackDraft) {
    artifactIds.push('tech-stack')
  }
  if (project.prdWorkspaceState || project.initialPrdHandoff) {
    artifactIds.push('prd')
  }
  if (project.acWorkspaceState || project.acceptanceCriteriaGenerationResult) {
    artifactIds.push('ac')
  }
  if (project.taskWorkspaceState || project.taskGenerationResult) {
    artifactIds.push('tasks')
  }
  return { available: artifactIds.length > 0, artifactIds }
}
