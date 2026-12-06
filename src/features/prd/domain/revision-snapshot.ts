import type { ProjectPrdWorkspaceState, PrdVersion } from '@/schemas/prd'
import { extractTocHeadings } from './document-identity'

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
