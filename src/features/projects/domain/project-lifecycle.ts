import type { ProjectRecord } from '@/schemas/project'

/**
 * A committed PRD is what moves a project into the workspace phase. Pending or
 * failed initial PRD generation leaves the project in its editable planning stage.
 */
export function hasCommittedPrd(project: Pick<ProjectRecord, 'planningStage'>): boolean {
  return project.planningStage === 'workspace'
}

/**
 * Raised when an obsolete initial-planning mutation is attempted against a project
 * whose planning workflow is already complete. The workspace remains editable through
 * its artifact revision and assistant mechanisms; only initial planning is closed.
 */
export class PlanningWorkflowLockedError extends Error {
  constructor() {
    super(
      'Initial planning is already complete for this project. Review the confirmed decisions from the workspace reference pages instead.',
    )
    this.name = 'PlanningWorkflowLockedError'
  }
}
