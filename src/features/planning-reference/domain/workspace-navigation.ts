import type { ProjectRecord } from '@/schemas/project'

export type WorkspaceReturnTarget = 'prd' | 'ac' | 'tasks'

export type WorkspaceReferenceStage = 'discovery' | 'tech-stack' | 'features'

export function parseWorkspaceReturnTarget(value: unknown): WorkspaceReturnTarget | undefined {
  return value === 'prd' || value === 'ac' || value === 'tasks' ? value : undefined
}

/** Routes a return target to the matching artifact workspace route. */
export function workspaceArtifactRoute(target: WorkspaceReturnTarget): string {
  switch (target) {
    case 'ac':
      return '/projects/$projectId/ac'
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
 * Validates a requested workspace return target against the project's available
 * artifacts. Falls back to the committed PRD, and never points at another project.
 */
export function resolveWorkspaceReturnTarget(
  project: Pick<
    ProjectRecord,
    | 'planningStage'
    | 'acWorkspaceState'
    | 'acceptanceCriteriaGenerationResult'
    | 'taskWorkspaceState'
    | 'taskGenerationResult'
    | 'taskGraphPreview'
  >,
  requested?: WorkspaceReturnTarget,
): WorkspaceReturnTarget {
  if (
    requested === 'ac' &&
    Boolean(project.acWorkspaceState ?? project.acceptanceCriteriaGenerationResult)
  ) {
    return 'ac'
  }
  if (
    requested === 'tasks' &&
    Boolean(project.taskWorkspaceState ?? project.taskGenerationResult ?? project.taskGraphPreview)
  ) {
    return 'tasks'
  }
  return 'prd'
}
