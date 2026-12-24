import type { AcProposal, AcWorkspaceState } from '@/schemas/ac'
import type { DesignProposal } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantState,
  ScopeProposal,
} from '@/schemas/project-assistant'
import type { PrdProposal } from '@/schemas/prd'
import type { TaskPlanProposal, TaskWorkspaceState } from '@/schemas/task'
import type { ProjectAssistantWorkspaceUpdate } from '@/services/projects'
import { applyAcProposal, updateAcProposalStatus } from '@/features/ac/domain/diff'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import {
  applyDesignProposalToArtifact,
  setDesignProposalStatus,
} from '@/features/design/domain/content-revision'
import {
  applyPrdAssistantProposal,
  mapPrdProposalStatus,
} from '@/features/prd/domain/apply-assistant-proposal'
import {
  applyProposalChanges,
  initializeTaskWorkspace,
  markProposalStatus as updateTaskProposalStatus,
} from '@/features/tasks/domain/task-commands'

export type ProjectAssistantProposalRecord =
  | { target: 'prd'; proposal: PrdProposal }
  | { target: 'ac'; proposal: AcProposal }
  | { target: 'design'; proposal: DesignProposal }
  | { target: 'tasks'; proposal: TaskPlanProposal }
  | { target: 'scope'; proposal: ScopeProposal }

export interface ProjectAssistantProposalView {
  id: string
  target: ProjectAssistantArtifactTarget | 'scope'
  label: string
  status: 'ready' | 'outdated' | 'applying' | 'applied' | 'discarded' | 'apply-failed'
  summary: string
}

export type ApplyProjectAssistantProposalResult = {
  update: ProjectAssistantWorkspaceUpdate
  result: 'applied' | 'outdated' | 'failed'
} | null

export function findProjectAssistantProposalRecord(
  project: ProjectRecord,
  proposalId: string,
): ProjectAssistantProposalRecord | null {
  for (const conversation of project.prdWorkspaceState?.conversations ?? []) {
    const proposal = conversation.proposals.find(
      (candidate) => candidate.id === proposalId && candidate.target === 'prd',
    )
    if (proposal) return { target: 'prd', proposal }
  }
  for (const conversation of project.acWorkspaceState?.conversations ?? []) {
    const proposal = conversation.proposals.find(
      (candidate) => candidate.id === proposalId && candidate.target === 'ac',
    )
    if (proposal) return { target: 'ac', proposal }
  }
  const designProposal = project.designGenerationResult?.proposals?.find(
    (candidate) => candidate.id === proposalId && candidate.target === 'design',
  )
  if (designProposal) return { target: 'design', proposal: designProposal }
  const taskProposal = project.taskWorkspaceState?.proposals.find(
    (candidate) => candidate.id === proposalId && candidate.target === 'tasks',
  )
  if (taskProposal) return { target: 'tasks', proposal: taskProposal }
  const scopeProposal = (project.projectAssistantState?.scopeProposals ?? []).find(
    (candidate) => candidate.id === proposalId,
  )
  return scopeProposal ? { target: 'scope', proposal: scopeProposal } : null
}

export function getProjectAssistantProposalViews(
  project: ProjectRecord,
): Record<string, ProjectAssistantProposalView> {
  const views: Record<string, ProjectAssistantProposalView> = {}
  for (const conversation of project.prdWorkspaceState?.conversations ?? []) {
    for (const proposal of conversation.proposals) {
      views[proposal.id] = {
        id: proposal.id,
        target: 'prd',
        label: 'Spec revision',
        status: proposal.status,
        summary:
          proposal.affectedSections.map((section) => section.heading).join(', ') ||
          proposal.assistantSummary,
      }
    }
  }
  for (const conversation of project.acWorkspaceState?.conversations ?? []) {
    for (const proposal of conversation.proposals) {
      const added = proposal.changes.filter((change) => change.kind === 'add').length
      const modified = proposal.changes.filter((change) => change.kind === 'modify').length
      const removed = proposal.changes.filter((change) => change.kind === 'remove').length
      views[proposal.id] = {
        id: proposal.id,
        target: 'ac',
        label: 'AC revision',
        status: proposal.status,
        summary: `${added} added · ${modified} updated · ${removed} removed`,
      }
    }
  }
  for (const proposal of project.designGenerationResult?.proposals ?? []) {
    views[proposal.id] = {
      id: proposal.id,
      target: 'design',
      label: 'Design revision',
      status: proposal.status,
      summary: proposal.assistantSummary,
    }
  }
  for (const proposal of project.taskWorkspaceState?.proposals ?? []) {
    views[proposal.id] = {
      id: proposal.id,
      target: 'tasks',
      label: 'Task revision',
      status: proposal.status,
      summary: proposal.instruction || `${proposal.summary.added} task changes`,
    }
  }
  for (const proposal of project.projectAssistantState?.scopeProposals ?? []) {
    const added = proposal.changes.filter((change) => change.kind === 'add').length
    const modified = proposal.changes.filter((change) => change.kind === 'modify').length
    const removed = proposal.changes.filter((change) => change.kind === 'remove').length
    views[proposal.id] = {
      id: proposal.id,
      target: 'scope',
      label: 'Scope changes',
      status: proposal.status,
      summary: `${added} added · ${modified} updated · ${removed} removed`,
    }
  }
  return views
}

export function applyProjectAssistantProposal(
  project: ProjectRecord,
  proposalId: string,
  nowIso = new Date().toISOString(),
): ApplyProjectAssistantProposalResult {
  const record = findProjectAssistantProposalRecord(project, proposalId)
  if (!record || record.proposal.projectId !== project.id) return null
  if (record.target === 'scope') return null

  if (record.target === 'prd') {
    const workspace = project.prdWorkspaceState
    if (!workspace) return null
    const result = applyPrdAssistantProposal(
      workspace,
      record.proposal,
      project.initialPrdHandoff?.featureTraceability,
      nowIso,
    )
    if (result.kind === 'unavailable') return null
    return {
      update: { target: 'prd', state: result.state },
      result: result.kind,
    }
  }

  if (record.target === 'ac') {
    const workspace = getAcWorkspace(project)
    if (!workspace) return null
    const validFeatureIds = new Set(
      project.featureCanvasState?.nodes
        .filter((node) => node.kind === 'feature')
        .map((node) => node.id) ?? [],
    )
    const validRequirementIds = new Set(
      project.prdWorkspaceState?.document.sectionMappings.map((mapping) => mapping.sectionId) ?? [],
    )
    const applied = applyAcProposal(workspace, record.proposal, {
      validFeatureIds,
      validRequirementIds,
    })
    if (applied) {
      return { update: { target: 'ac', state: applied }, result: 'applied' }
    }
    const stale = record.proposal.baseRevision !== workspace.revision
    return {
      update: {
        target: 'ac',
        state: updateAcProposalStatus(workspace, proposalId, stale ? 'outdated' : 'apply-failed'),
      },
      result: stale ? 'outdated' : 'failed',
    }
  }

  if (record.target === 'design') {
    const artifact = project.designGenerationResult
    if (!artifact) return null
    const outcome = applyDesignProposalToArtifact(artifact, record.proposal, nowIso)
    return {
      update: { target: 'design', state: outcome.artifact },
      result: outcome.kind,
    }
  }

  const workspace = getTaskWorkspace(project)
  if (!workspace) return null
  const applied = applyProposalChanges(workspace, record.proposal, nowIso)
  if (applied.changed) {
    return { update: { target: 'tasks', state: applied.state }, result: 'applied' }
  }
  const stale =
    record.proposal.basePlanRevision !== workspace.planRevision ||
    record.proposal.sourceRevisionFingerprint !==
      `${workspace.source.prdRevision}|${workspace.source.acRevision}|${workspace.source.featureRevision}|${workspace.source.stackRevision}`
  return {
    update: {
      target: 'tasks',
      state: updateTaskProposalStatus(workspace, proposalId, stale ? 'outdated' : 'apply-failed'),
    },
    result: stale ? 'outdated' : 'failed',
  }
}

export function discardProjectAssistantProposal(
  project: ProjectRecord,
  proposalId: string,
): ProjectAssistantWorkspaceUpdate | null {
  const record = findProjectAssistantProposalRecord(project, proposalId)
  if (!record || record.proposal.projectId !== project.id || record.proposal.status === 'applied') {
    return null
  }
  if (record.target === 'scope') return null
  if (record.target === 'prd' && project.prdWorkspaceState) {
    return {
      target: 'prd',
      state: mapPrdProposalStatus(project.prdWorkspaceState, proposalId, 'discarded'),
    }
  }
  if (record.target === 'ac') {
    const workspace = getAcWorkspace(project)
    return workspace
      ? { target: 'ac', state: updateAcProposalStatus(workspace, proposalId, 'discarded') }
      : null
  }
  if (record.target === 'design') {
    const artifact = project.designGenerationResult
    return artifact
      ? {
          target: 'design',
          state: setDesignProposalStatus(artifact, proposalId, 'discarded'),
        }
      : null
  }
  if (record.target === 'tasks') {
    const workspace = getTaskWorkspace(project)
    return workspace
      ? { target: 'tasks', state: updateTaskProposalStatus(workspace, proposalId, 'discarded') }
      : null
  }
  return null
}

function getAcWorkspace(project: ProjectRecord): AcWorkspaceState | null {
  if (project.acWorkspaceState) return project.acWorkspaceState
  return project.acceptanceCriteriaGenerationResult
    ? createAcWorkspaceFromGeneration(
        project.id,
        project.acceptanceCriteriaGenerationResult,
        undefined,
        project.featureCanvasState?.nodes ?? [],
      )
    : null
}

function getTaskWorkspace(project: ProjectRecord): TaskWorkspaceState | null {
  if (project.taskWorkspaceState) return project.taskWorkspaceState
  return project.taskGenerationResult
    ? initializeTaskWorkspace(project.id, project.taskGenerationResult)
    : null
}

export function getActiveProjectAssistantConversation(
  state: ProjectAssistantState | null,
): ProjectAssistantState['conversations'][number] | null {
  return (
    state?.conversations.find((conversation) => conversation.id === state.activeConversationId) ??
    null
  )
}
