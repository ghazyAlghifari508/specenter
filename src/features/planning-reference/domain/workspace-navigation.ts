import {
  resolveArtifactDestination,
  type ArtifactAvailabilitySource,
} from '@/features/projects/domain/artifact-availability'

export type WorkspaceReturnTarget = 'prd' | 'ac' | 'design' | 'tasks'

export type WorkspaceReferenceStage = 'discovery' | 'tech-stack' | 'features'

export function parseWorkspaceReturnTarget(value: unknown): WorkspaceReturnTarget | undefined {
  return value === 'prd' || value === 'ac' || value === 'design' || value === 'tasks'
    ? value
    : undefined
}

/** Routes a return target to the matching artifact workspace route. */
export function workspaceArtifactRoute(target: WorkspaceReturnTarget): string {
  switch (target) {
    case 'ac':
      return '/projects/$projectId/ac'
    case 'design':
      return '/projects/$projectId/design'
    case 'tasks':
      return '/projects/$projectId/tasks'
    default:
      return '/projects/$projectId/prd'
  }
}

/** Routes an editable planning stage to its read-only workspace reference route. */
export function workspaceReferenceRoute(stage: WorkspaceReferenceStage): string {
  switch (stage) {
    case 'tech-stack':
      return '/projects/$projectId/workspace/tech-stack'
    case 'features':
      return '/projects/$projectId/workspace/features'
    default:
      return '/projects/$projectId/workspace/discovery'
  }
}

/** Routes an editable planning stage to its original initial-planning route. */
export function planningStageRoute(stage: WorkspaceReferenceStage): string {
  switch (stage) {
    case 'tech-stack':
      return '/projects/$projectId/tech-stack'
    case 'features':
      return '/projects/$projectId/features'
    default:
      return '/projects/$projectId/discovery'
  }
}

/**
 * Validates a requested workspace return target against the project's committed
 * artifacts, using the same authoritative availability logic as the navbar and the
 * workspace route guards. Falls back to the committed PRD, never to another project.
 */
export function resolveWorkspaceReturnTarget(
  project: ArtifactAvailabilitySource,
  requested?: WorkspaceReturnTarget,
): WorkspaceReturnTarget {
  const destination = resolveArtifactDestination(project, requested ?? 'prd')
  return destination === 'initial-planning' ? 'prd' : destination
}
