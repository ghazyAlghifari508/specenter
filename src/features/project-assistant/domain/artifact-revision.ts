import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantArtifactTarget } from '@/schemas/project-assistant'

/** Revision of the saved artifact, or an empty string while there is none. */
export function getArtifactBaseRevision(
  project: ProjectRecord,
  target: ProjectAssistantArtifactTarget,
): string {
  if (target === 'prd') return project.prdWorkspaceState?.document.documentRevision ?? ''
  if (target === 'ac') {
    return (
      project.acWorkspaceState?.revision ??
      (project.acceptanceCriteriaGenerationResult
        ? createAcWorkspaceFromGeneration(
            project.id,
            project.acceptanceCriteriaGenerationResult,
            undefined,
            project.featureCanvasState?.nodes ?? [],
          ).revision
        : '') ??
      ''
    )
  }
  if (target === 'design') return project.designGenerationResult?.versionId ?? ''
  return (
    project.taskWorkspaceState?.planRevision ??
    (project.taskGenerationResult
      ? initializeTaskWorkspace(project.id, project.taskGenerationResult).planRevision
      : '') ??
    ''
  )
}
