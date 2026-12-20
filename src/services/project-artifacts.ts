import { z } from 'zod'
import { ProjectRecordSchema, type ProjectRecord } from '@/schemas/project'

/**
 * Transitional prototype persistence for deferred workspace artifacts.
 *
 * PostgreSQL is authoritative for project identity, ownership, metadata,
 * lifecycle, revision, and the canonical Discovery draft. Until P05–P10 migrate
 * workspace artifacts, the remaining artifact fields live in a browser-local
 * overlay keyed by the canonical (server-derived) owner and project id.
 *
 * Invariants:
 * - The overlay schema cannot carry canonical metadata columns, so local data
 *   can never override ownership, name, lifecycle, planning stage, revision,
 *   or server timestamps.
 * - It is never read to decide whether a project exists; callers must first
 *   load an authorized canonical project from the server.
 * - It does not read, migrate, or delete the legacy `specenter.mock-projects.*`
 *   prototype libraries.
 * - It is account-scoped, so switching accounts cannot expose another
 *   account's local artifacts.
 */
export const TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY = 'specenter.project-artifacts.v1'

const ProjectArtifactOverlaySchema = ProjectRecordSchema.pick({
  discoveryDraft: true,
  confirmedDiscovery: true,
  techStackDraft: true,
  featureGenerationHandoff: true,
  featureCanvasState: true,
  wireframeState: true,
  initialPrdHandoff: true,
  prdWorkspaceState: true,
  acWorkspaceState: true,
  acceptanceCriteriaGenerationResult: true,
  taskGenerationResult: true,
  taskWorkspaceState: true,
  projectAssistantState: true,
  designGenerationResult: true,
  designDirection: true,
  downstreamArtifactStatus: true,
  mainPreview: true,
  acceptancePreview: true,
  taskGraphPreview: true,
})
  .partial()
  .strict()

export type ProjectArtifactOverlay = z.infer<typeof ProjectArtifactOverlaySchema>

type ArtifactFieldKey = keyof ProjectArtifactOverlay

const ARTIFACT_FIELD_KEYS: readonly ArtifactFieldKey[] = [
  'discoveryDraft',
  'confirmedDiscovery',
  'techStackDraft',
  'featureGenerationHandoff',
  'featureCanvasState',
  'wireframeState',
  'initialPrdHandoff',
  'prdWorkspaceState',
  'acWorkspaceState',
  'acceptanceCriteriaGenerationResult',
  'taskGenerationResult',
  'taskWorkspaceState',
  'projectAssistantState',
  'designGenerationResult',
  'designDirection',
  'downstreamArtifactStatus',
  'mainPreview',
  'acceptancePreview',
  'taskGraphPreview',
]

const ProjectArtifactsEnvelopeSchema = z.object({
  version: z.literal(1),
  owners: z.record(z.string(), z.record(z.string(), ProjectArtifactOverlaySchema)),
})

type ProjectArtifactsEnvelope = z.infer<typeof ProjectArtifactsEnvelopeSchema>

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readEnvelope(): ProjectArtifactsEnvelope {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return { version: 1, owners: {} }
  }

  let raw: string | null = null
  try {
    raw = storage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
  } catch {
    return { version: 1, owners: {} }
  }
  if (!raw) {
    return { version: 1, owners: {} }
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    const validated = ProjectArtifactsEnvelopeSchema.safeParse(parsed)
    return validated.success ? validated.data : { version: 1, owners: {} }
  } catch {
    return { version: 1, owners: {} }
  }
}

function writeEnvelope(envelope: ProjectArtifactsEnvelope): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    throw new Error('Workspace changes could not be saved in this browser.')
  }
  try {
    storage.setItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY, JSON.stringify(envelope))
  } catch {
    throw new Error('Workspace changes could not be saved in this browser.')
  }
}

export function extractArtifactOverlay(project: ProjectRecord): ProjectArtifactOverlay {
  const source = project as Partial<Record<ArtifactFieldKey, unknown>>
  const overlay: Partial<Record<ArtifactFieldKey, unknown>> = {}
  for (const key of ARTIFACT_FIELD_KEYS) {
    const value = source[key]
    if (value !== undefined) {
      overlay[key] = value
    }
  }
  return ProjectArtifactOverlaySchema.parse(overlay)
}

export function readProjectArtifactOverlay(
  canonicalOwnerId: string,
  projectId: string,
): ProjectArtifactOverlay | null {
  const envelope = readEnvelope()
  const overlay = envelope.owners[canonicalOwnerId]?.[projectId]
  return overlay ?? null
}

export function writeProjectArtifactOverlay(
  canonicalOwnerId: string,
  projectId: string,
  overlay: ProjectArtifactOverlay,
): void {
  const validated = ProjectArtifactOverlaySchema.parse(overlay)
  const envelope = readEnvelope()
  const ownerProjects = envelope.owners[canonicalOwnerId] ?? {}
  writeEnvelope({
    version: 1,
    owners: {
      ...envelope.owners,
      [canonicalOwnerId]: {
        ...ownerProjects,
        [projectId]: validated,
      },
    },
  })
}

export function removeProjectArtifactOverlay(canonicalOwnerId: string, projectId: string): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return
  }
  const envelope = readEnvelope()
  const ownerProjects = envelope.owners[canonicalOwnerId]
  if (!ownerProjects || !(projectId in ownerProjects)) {
    return
  }
  const nextOwnerProjects = Object.fromEntries(
    Object.entries(ownerProjects).filter(([id]) => id !== projectId),
  )
  const nextOwners = { ...envelope.owners }
  if (Object.keys(nextOwnerProjects).length === 0) {
    delete nextOwners[canonicalOwnerId]
  } else {
    nextOwners[canonicalOwnerId] = nextOwnerProjects
  }
  try {
    if (Object.keys(nextOwners).length === 0) {
      storage.removeItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
    } else {
      storage.setItem(
        TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
        JSON.stringify({ version: 1, owners: nextOwners }),
      )
    }
  } catch {
    // Removal is best-effort cleanup; the canonical project is already deleted.
  }
}

/**
 * Removes transitional artifacts for a deleted project across owner buckets.
 * Project ids are globally unique primary keys (soft-deleted rows retain their
 * id), so this never affects another live project.
 */
export function removeProjectArtifactOverlayEverywhere(projectId: string): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return
  }
  const envelope = readEnvelope()
  const nextOwners: ProjectArtifactsEnvelope['owners'] = {}
  let changed = false
  for (const [ownerId, ownerProjects] of Object.entries(envelope.owners)) {
    if (!(projectId in ownerProjects)) {
      nextOwners[ownerId] = ownerProjects
      continue
    }
    changed = true
    const remaining = Object.fromEntries(
      Object.entries(ownerProjects).filter(([id]) => id !== projectId),
    )
    if (Object.keys(remaining).length > 0) {
      nextOwners[ownerId] = remaining
    }
  }
  if (!changed) {
    return
  }
  try {
    if (Object.keys(nextOwners).length === 0) {
      storage.removeItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
    } else {
      storage.setItem(
        TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
        JSON.stringify({ version: 1, owners: nextOwners }),
      )
    }
  } catch {
    // Best-effort cleanup; server deletion already prevents any resurrection.
  }
}

export function mergeProjectWithOverlay(
  canonicalProject: ProjectRecord,
  overlay: ProjectArtifactOverlay | null,
): ProjectRecord {
  if (!overlay) {
    return canonicalProject
  }
  // `overlay` is validated against the artifact-only schema and therefore
  // cannot contain canonical metadata keys.
  return ProjectRecordSchema.parse({ ...canonicalProject, ...overlay })
}

/** Applies the canonical owner's verified local overlay to a server project. */
export function applyProjectArtifactOverlay(canonicalProject: ProjectRecord): ProjectRecord {
  const overlay = readProjectArtifactOverlay(canonicalProject.ownerId, canonicalProject.id)
  return mergeProjectWithOverlay(canonicalProject, overlay)
}

export function applyProjectArtifactOverlays(projects: ProjectRecord[]): ProjectRecord[] {
  if (projects.length === 0) {
    return projects
  }
  const envelope = readEnvelope()
  return projects.map((project) => {
    const overlay = envelope.owners[project.ownerId]?.[project.id] ?? null
    return mergeProjectWithOverlay(project, overlay)
  })
}
