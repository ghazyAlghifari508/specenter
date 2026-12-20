import '@tanstack/react-start/server-only'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'
import { DiscoveryDraftSchema, type DiscoveryDraft } from '@/schemas/discovery'
import {
  CanonicalProjectRecordSchema,
  type CanonicalProjectRecord,
  type ProjectMainPreview,
} from '@/schemas/project'
import type { ProjectRow } from './store'

function parseStoredDiscoveryDraft(row: ProjectRow): DiscoveryDraft | null {
  if (row.discoveryDraft === null || row.discoveryDraft === undefined) {
    return null
  }
  const parsed = DiscoveryDraftSchema.safeParse(row.discoveryDraft)
  if (!parsed.success) {
    throw new Error('Stored project discovery draft is invalid')
  }
  return parsed.data
}

function deriveMainPreview(
  row: ProjectRow,
  discoveryDraft: DiscoveryDraft | null,
): ProjectMainPreview {
  if (row.planningStage === 'workspace') {
    return {
      kind: 'prd',
      documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
      overviewHeading: 'Product overview',
      guidanceText: discoveryDraft?.analysisSummary || row.description || 'Project workspace',
    }
  }
  return {
    kind: 'brief',
    documentLabel: 'Idea Brief',
    overviewHeading: 'Idea summary',
    guidanceText: discoveryDraft?.analysisSummary || row.description,
  }
}

/**
 * Maps a canonical database row into the validated, client-safe project
 * contract. Only canonical P04 columns are projected; deferred workspace
 * artifact fields stay in the transitional browser overlay.
 */
export function toProjectRecord(row: ProjectRow): CanonicalProjectRecord {
  const discoveryDraft = parseStoredDiscoveryDraft(row)
  return CanonicalProjectRecordSchema.parse({
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    description: row.description,
    lifecycle: row.lifecycle,
    planningStage: row.planningStage,
    isDraft: row.isDraft,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    mainPreview: deriveMainPreview(row, discoveryDraft),
    acceptancePreview: null,
    taskGraphPreview: null,
    discoveryDraft,
    confirmedDiscovery: null,
  })
}
