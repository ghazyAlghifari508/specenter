import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantWorkspaceUpdate, ProjectService } from '@/services/projects'
import type { ProjectAssistantProposalRecord } from './domain/proposals'

/**
 * Writes the artifact an applied Spec, Criteria or Build proposal produced,
 * through that artifact's own revision-checked save. Saving the assistant state
 * keeps only conversations and proposals, so it cannot stand in for this.
 */
export async function saveAppliedProposal(
  projectService: ProjectService,
  project: ProjectRecord,
  record: ProjectAssistantProposalRecord,
  update: ProjectAssistantWorkspaceUpdate,
): Promise<ProjectRecord> {
  const target = { ownerId: project.ownerId, projectId: project.id }

  if (record.target === 'prd' && update.target === 'prd') {
    const heading = record.proposal.affectedSections[0]?.heading
    return projectService.savePrdWorkspace({
      ...target,
      prdWorkspaceState: update.state,
      ...(project.prdWriteRevision !== undefined
        ? { expectedWriteRevision: project.prdWriteRevision }
        : {}),
      mutation: {
        kind: 'proposal',
        baseRevision: record.proposal.baseRevision,
        ...(heading ? { title: `Updated ${heading}` } : {}),
      },
    })
  }

  if (record.target === 'ac' && update.target === 'ac') {
    return projectService.saveAcWorkspace({
      ...target,
      acWorkspaceState: update.state,
      ...(project.acWriteRevision !== undefined
        ? { expectedWriteRevision: project.acWriteRevision }
        : {}),
      mutation: { kind: 'proposal', baseRevision: record.proposal.baseRevision },
    })
  }

  if (record.target === 'tasks' && update.target === 'tasks') {
    return projectService.applyBuildProposal({
      ...target,
      proposalId: record.proposal.id,
      basePlanRevision: record.proposal.basePlanRevision,
      sourceRevisionFingerprint: record.proposal.sourceRevisionFingerprint,
      instruction: record.proposal.instruction,
      changes: record.proposal.changes,
      expectedPlanWriteRevision: project.taskWorkspaceState?.planWriteRevision ?? 0,
    })
  }

  throw new Error('This proposal cannot be applied here.')
}
