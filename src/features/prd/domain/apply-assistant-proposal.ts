import type { ProjectPrdWorkspaceState, PrdProposal, PrdVersion } from '@/schemas/prd'
import type { PrdFeatureTraceability } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  computeContentRevision,
  computeMeaningfulRequirementRevision,
  normalizeBlockIdentities,
  reconcileSectionMappings,
} from './document-identity'
import { ensureCurrentRevisionArchived } from './revision-snapshot'

export type PrdAssistantProposalApplyResult =
  | { kind: 'applied'; state: ProjectPrdWorkspaceState }
  | { kind: 'outdated'; state: ProjectPrdWorkspaceState }
  | { kind: 'unavailable'; state: ProjectPrdWorkspaceState }

export function applyPrdAssistantProposal(
  state: ProjectPrdWorkspaceState,
  proposal: PrdProposal,
  featureTraceability: PrdFeatureTraceability[] = [],
  nowIso = new Date().toISOString(),
): PrdAssistantProposalApplyResult {
  if (proposal.projectId !== state.document.projectId || proposal.target !== 'prd') {
    return { kind: 'unavailable', state }
  }
  if (proposal.status !== 'ready') {
    return { kind: 'unavailable', state }
  }
  if (proposal.baseRevision !== state.document.documentRevision) {
    return {
      kind: 'outdated',
      state: mapPrdProposalStatus(state, proposal.id, 'outdated'),
    }
  }

  const withCheckpoint = ensureCurrentRevisionArchived(state, nowIso)
  const nextContent = normalizeBlockIdentities(proposal.proposedContent)
  const nextRevision = computeContentRevision(nextContent)
  const nextMeaningful = computeMeaningfulRequirementRevision(nextContent)
  const nextMappings = reconcileSectionMappings(
    nextContent,
    proposal.proposedMappings,
    featureTraceability,
  )
  const aiVersion: PrdVersion = {
    id: `ver_${state.document.projectId}_ai_${Date.parse(nowIso)}`,
    documentId: state.document.id,
    projectId: state.document.projectId,
    revision: nextRevision,
    meaningfulRevision: nextMeaningful,
    content: nextContent,
    sectionMappings: nextMappings,
    source: 'ai-assisted',
    title: proposal.affectedSections[0]
      ? `Updated ${proposal.affectedSections[0].heading}`
      : 'AI-assisted revision',
    createdAt: nowIso,
  }

  const nextState: ProjectPrdWorkspaceState = {
    ...withCheckpoint,
    document: {
      ...withCheckpoint.document,
      content: nextContent,
      documentRevision: nextRevision,
      meaningfulRevision: nextMeaningful,
      sectionMappings: nextMappings,
      updatedAt: nowIso,
    },
    versions: [...withCheckpoint.versions, aiVersion],
    conversations: withCheckpoint.conversations.map((conversation) => ({
      ...conversation,
      proposals: conversation.proposals.map((item) =>
        item.id === proposal.id
          ? { ...item, status: 'applied' as const }
          : item.status === 'ready' && item.baseRevision !== nextRevision
            ? { ...item, status: 'outdated' as const }
            : item,
      ),
    })),
  }
  return { kind: 'applied', state: nextState }
}

export function mapPrdProposalStatus(
  state: ProjectPrdWorkspaceState,
  proposalId: string,
  status: PrdProposal['status'],
): ProjectPrdWorkspaceState {
  return {
    ...state,
    conversations: state.conversations.map((conversation) => ({
      ...conversation,
      proposals: conversation.proposals.map((proposal) =>
        proposal.id === proposalId ? { ...proposal, status } : proposal,
      ),
    })),
  }
}
