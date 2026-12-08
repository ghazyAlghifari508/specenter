import type { ProjectRecord } from '@/schemas/project'
import { hasCommittedPrd } from './project-lifecycle'

/**
 * Authoritative artifact availability for a project.
 *
 * Availability is derived only from the canonical committed artifacts, so the
 * workspace navbar, the artifact route guards, generation eligibility and the
 * reference-page return navigation cannot disagree, and no independent unlock
 * flag can drift after a refresh, a failure or a project switch.
 *
 * Generation eligibility is a different question: generating the acceptance
 * criteria only requires the committed PRD, while the Acceptance Criteria
 * workspace stays locked until the criteria artifact itself is committed.
 */

export type ProjectArtifactId = 'prd' | 'ac' | 'tasks'

/** A valid destination for a requested artifact: the artifact itself, or where to go instead. */
export type ProjectArtifactDestination = ProjectArtifactId | 'initial-planning'

export interface ProjectArtifactAvailability {
  prd: boolean
  ac: boolean
  tasks: boolean
}

export type ArtifactAvailabilitySource = Pick<
  ProjectRecord,
  | 'planningStage'
  | 'acWorkspaceState'
  | 'acceptanceCriteriaGenerationResult'
  | 'taskWorkspaceState'
  | 'taskGenerationResult'
>

export const NO_ARTIFACT_AVAILABILITY: ProjectArtifactAvailability = {
  prd: false,
  ac: false,
  tasks: false,
}

const ROUTE_BY_DESTINATION = {
  prd: '/projects/$projectId/prd',
  ac: '/projects/$projectId/ac',
  tasks: '/projects/$projectId/tasks',
  'initial-planning': '/projects/$projectId',
} as const

export function artifactDestinationRoute(destination: ProjectArtifactDestination) {
  return ROUTE_BY_DESTINATION[destination]
}

/**
 * A committed acceptance-criteria artifact: the generation result, or a persisted
 * workspace state that actually holds criteria. In-flight generation, streaming
 * output, empty initialized workspaces and previews are not artifacts.
 */
export function hasCommittedAcceptanceCriteria(
  project: Pick<ProjectRecord, 'acWorkspaceState' | 'acceptanceCriteriaGenerationResult'>,
): boolean {
  return (
    Boolean(project.acceptanceCriteriaGenerationResult) ||
    (project.acWorkspaceState?.criteria.length ?? 0) > 0
  )
}

/** A committed task artifact: the generation result, or a persisted task workspace with tasks. */
export function hasCommittedTasks(
  project: Pick<ProjectRecord, 'taskWorkspaceState' | 'taskGenerationResult'>,
): boolean {
  return (
    Boolean(project.taskGenerationResult) || (project.taskWorkspaceState?.tasks.length ?? 0) > 0
  )
}

/**
 * Availability matrix: the PRD unlocks with the committed initial PRD, the
 * acceptance criteria unlock once their own artifact is committed, and tasks
 * unlock only after both prerequisites are committed.
 */
export function resolveArtifactAvailability(
  project: ArtifactAvailabilitySource | null | undefined,
): ProjectArtifactAvailability {
  // An unloaded project is not a project without artifacts: callers must only
  // render availability after the project record itself is available.
  if (!project) {
    return NO_ARTIFACT_AVAILABILITY
  }
  const prd = hasCommittedPrd(project)
  const ac = prd && hasCommittedAcceptanceCriteria(project)
  return { prd, ac, tasks: ac && hasCommittedTasks(project) }
}

/**
 * Resolves the valid destination for a requested artifact workspace: the
 * requested artifact when it is available, otherwise the closest available
 * predecessor, otherwise the initial planning destination. Never another project.
 */
export function resolveArtifactDestination(
  project: ArtifactAvailabilitySource,
  requested: ProjectArtifactId,
): ProjectArtifactDestination {
  const availability = resolveArtifactAvailability(project)
  if (requested === 'prd') {
    return availability.prd ? 'prd' : 'initial-planning'
  }
  if (requested === 'ac') {
    return availability.ac ? 'ac' : availability.prd ? 'prd' : 'initial-planning'
  }
  return availability.tasks
    ? 'tasks'
    : availability.ac
      ? 'ac'
      : availability.prd
        ? 'prd'
        : 'initial-planning'
}
