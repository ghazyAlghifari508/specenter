import type { PrdFeatureTraceability } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectPrdWorkspaceState, PrdVersion } from '@/schemas/prd'
import {
  computeContentRevision,
  computeMeaningfulRequirementRevision,
  extractTocHeadings,
  normalizeBlockIdentities,
  reconcileSectionMappings,
} from './document-identity'

export function ensureCurrentRevisionArchived(
  state: ProjectPrdWorkspaceState,
  nowIso: string,
): ProjectPrdWorkspaceState {
  const latestVersion = state.versions[state.versions.length - 1]
  if (latestVersion && latestVersion.revision === state.document.documentRevision) {
    return state
  }

  const headings = extractTocHeadings(state.document.content)
  const snapshot: PrdVersion = {
    id: `ver_${state.document.projectId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    documentId: state.document.id,
    projectId: state.document.projectId,
    revision: state.document.documentRevision,
    meaningfulRevision: state.document.meaningfulRevision,
    content: state.document.content,
    sectionMappings: state.document.sectionMappings,
    source: 'manual',
    title: headings[0] ? `Edited ${headings[0].text}` : 'Manual changes',
    createdAt: nowIso,
  }

  return { ...state, versions: [...state.versions, snapshot] }
}

export function restorePrdVersion(
  state: ProjectPrdWorkspaceState,
  version: PrdVersion,
  featureTraceability: readonly PrdFeatureTraceability[] = [],
  nowIso = new Date().toISOString(),
): ProjectPrdWorkspaceState | null {
  if (
    version.projectId !== state.document.projectId ||
    !state.versions.some((candidate) => candidate.id === version.id)
  ) {
    return null
  }

  const preserved = ensureCurrentRevisionArchived(state, nowIso)
  const content = normalizeBlockIdentities(version.content)
  const revision = computeContentRevision(content)
  const meaningfulRevision = computeMeaningfulRequirementRevision(content)
  const sectionMappings = reconcileSectionMappings(
    content,
    version.sectionMappings,
    featureTraceability,
  )
  const restoredVersion: PrdVersion = {
    id: `ver_${state.document.projectId}_restore_${Date.parse(nowIso)}_${preserved.versions.length + 1}`,
    documentId: preserved.document.id,
    projectId: state.document.projectId,
    revision,
    meaningfulRevision,
    content,
    sectionMappings,
    source: 'restored',
    title: `Restored ${version.title}`,
    createdAt: nowIso,
    restoredFromVersionId: version.id,
  }

  return {
    ...preserved,
    document: {
      ...preserved.document,
      content,
      documentRevision: revision,
      meaningfulRevision,
      sectionMappings,
      updatedAt: nowIso,
    },
    versions: [...preserved.versions, restoredVersion],
    conversations: preserved.conversations.map((conversation) => ({
      ...conversation,
      proposals: conversation.proposals.map((proposal) =>
        proposal.status === 'ready' && proposal.baseRevision !== revision
          ? { ...proposal, status: 'outdated' }
          : proposal,
      ),
    })),
  }
}
