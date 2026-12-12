import type { ProjectRecord } from '@/schemas/project'
import {
  resolveConfirmedCapabilities,
  resolveConfirmedTechnologySelections,
} from '@/features/tech-stack/domain/stack-capabilities'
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

export type ProjectArtifactId = 'prd' | 'ac' | 'design' | 'tasks'

/** A valid destination for a requested artifact: the artifact itself, or where to go instead. */
export type ProjectArtifactDestination = ProjectArtifactId | 'initial-planning'

export interface ProjectArtifactAvailability {
  prd: boolean
  ac: boolean
  design: boolean
  tasks: boolean
}

export type ArtifactAvailabilitySource = Pick<
  ProjectRecord,
  | 'planningStage'
  | 'acWorkspaceState'
  | 'acceptanceCriteriaGenerationResult'
  | 'designGenerationResult'
  | 'taskWorkspaceState'
  | 'taskGenerationResult'
  | 'techStackDraft'
  | 'featureCanvasState'
>

export const NO_ARTIFACT_AVAILABILITY: ProjectArtifactAvailability = {
  prd: false,
  ac: false,
  design: false,
  tasks: false,
}

const ROUTE_BY_DESTINATION = {
  prd: '/projects/$projectId/prd',
  ac: '/projects/$projectId/ac',
  design: '/projects/$projectId/design',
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

/** A committed Design artifact: a persisted generation result holding at least one screen. */
export function hasCommittedDesign(
  project: Pick<ProjectRecord, 'designGenerationResult'>,
): boolean {
  return (project.designGenerationResult?.screens.length ?? 0) > 0
}

export type DesignApplicability = 'applicable' | 'not-applicable'

/**
 * Whether a Design artifact applies to this project, derived only from the
 * confirmed tech-stack selections: a confirmed stack with no client
 * rendering surface (API-only, CLI, worker, data-processing) is
 * not-applicable. An empty or unconfirmed stack is treated as applicable
 * (success-first, matching `hasConfirmedClientSurface` in task generation),
 * so UI projects are never wrongly locked out of Design.
 */
export function resolveDesignApplicability(
  project: Pick<ProjectRecord, 'techStackDraft' | 'featureCanvasState'>,
): DesignApplicability {
  const selections = resolveConfirmedTechnologySelections(project)
  if (selections.length === 0) {
    return 'applicable'
  }
  return resolveConfirmedCapabilities(project).clientRendering ? 'applicable' : 'not-applicable'
}

export type DesignGenerationEligibilityReason =
  | 'missing-spec'
  | 'missing-ac'
  | 'not-applicable'
  | 'already-committed'

export interface DesignGenerationEligibility {
  eligible: boolean
  reason?: DesignGenerationEligibilityReason
}

/**
 * Whether Design generation may start now. This is separate from
 * availability: a UI project with Spec + AC committed is *eligible* while
 * Design (and therefore Tasks) are still locked. Checks committed
 * artifacts only — generation state, previews and drafts never count.
 */
export function resolveDesignGenerationEligibility(
  project: ArtifactAvailabilitySource,
): DesignGenerationEligibility {
  if (hasCommittedDesign(project)) {
    return { eligible: false, reason: 'already-committed' }
  }
  if (!hasCommittedPrd(project)) {
    return { eligible: false, reason: 'missing-spec' }
  }
  if (!hasCommittedAcceptanceCriteria(project)) {
    return { eligible: false, reason: 'missing-ac' }
  }
  if (resolveDesignApplicability(project) === 'not-applicable') {
    return { eligible: false, reason: 'not-applicable' }
  }
  return { eligible: true }
}

/**
 * Availability matrix: Spec unlocks with the committed initial PRD,
 * Acceptance Criteria with their own artifact, Design with a committed
 * Design artifact, and Tasks only after AC plus (Design committed, Design
 * not-applicable, or a legacy committed task plan that predates Design).
 * Legacy projects keep their Tasks accessible without a fabricated Design.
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
  const design = ac && hasCommittedDesign(project)
  const tasksCommitted = hasCommittedTasks(project)
  // Legacy: committed Tasks with no Design artifact (created before R38.33).
  // New projects cannot reach committed Tasks without Design because the
  // workspace action resolver gates Generate Tasks behind Design.
  const legacyTasks = tasksCommitted && !design
  const designNotApplicable = resolveDesignApplicability(project) === 'not-applicable'
  return {
    prd,
    ac,
    design,
    tasks: ac && tasksCommitted && (design || designNotApplicable || legacyTasks),
  }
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
  if (requested === 'design') {
    return availability.design
      ? 'design'
      : availability.ac
        ? 'ac'
        : availability.prd
          ? 'prd'
          : 'initial-planning'
  }
  return availability.tasks
    ? 'tasks'
    : availability.design
      ? 'design'
      : availability.ac
        ? 'ac'
        : availability.prd
          ? 'prd'
          : 'initial-planning'
}
