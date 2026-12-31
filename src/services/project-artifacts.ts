import { z } from 'zod'
import { AcConversationSchema, type AcConversation } from '@/schemas/ac'
import {
  PrdConversationSchema,
  type PrdConversation,
  type ProjectPrdWorkspaceState,
} from '@/schemas/prd'
import { DesignProposalSchema } from '@/schemas/design'
import {
  TaskCliStateSchema,
  TaskConversationSchema,
  TaskPlanProposalSchema,
  type TaskProposalStatus,
  type TaskWorkspaceState,
} from '@/schemas/task'
import { ProjectRecordSchema, type ProjectRecord } from '@/schemas/project'

/**
 * Transitional prototype persistence for deferred workspace artifacts.
 *
 * PostgreSQL is authoritative for project identity, ownership, metadata,
 * lifecycle, P05 Discovery/Tech Stack artifacts, P07 planning artifacts and
 * P08 canonical Spec/Acceptance Criteria documents and versions. This overlay
 * now carries only genuinely deferred responsibilities. The server stores
 * assistant conversations and proposals, so for those a browser copy may only
 * add entries or move a proposal status forward, never hide what was saved:
 *
 * - assistant conversations and proposals for Spec/AC that only this browser
 *   holds,
 * - deferred Design Assistant proposals (metadata only; Design content,
 *   direction, layout and history are canonical PostgreSQL since P09),
 * - deferred Build/Task artifacts,
 * - deferred Build downstream status and task graph preview.
 *
 * Invariants:
 * - The active overlay schema cannot carry canonical metadata, Spec/AC
 *   documents, versions or generation results, so local data can never
 *   override canonical server state.
 * - Legacy v1 entries are decoded per field; retired canonical fields are
 *   ignored for authority but preserved raw on disk (UD06).
 * - It is never read to decide whether a project exists; callers must first
 *   load an authorized canonical project from the server.
 * - Malformed owner/project/field entries are skipped independently so one
 *   corrupt deferred artifact cannot discard unrelated valid entries.
 * - It does not read, migrate, or delete the legacy `specenter.mock-projects.*`
 *   prototype libraries.
 */
export const TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY = 'specenter.project-artifacts.v1'

const DeferredPrdConversationsSchema = z.object({
  conversations: z.array(PrdConversationSchema),
  activeConversationId: z.string(),
})

const DeferredAcConversationsSchema = z.object({
  conversations: z.array(AcConversationSchema),
  activeConversationId: z.string(),
})

/**
 * Deferred-only Build metadata. It can never carry canonical plan content,
 * phases, dependencies, progress, board ordering, layout, version history,
 * generation result, source provenance or freshness state.
 */
const DeferredBuildStateSchema = z
  .object({
    conversations: z.array(TaskConversationSchema).optional(),
    activeConversationId: z.string().nullable().optional(),
    proposals: z.array(TaskPlanProposalSchema).optional(),
    cli: TaskCliStateSchema.optional(),
    processedEventIds: z.array(z.string()).optional(),
  })
  .strict()
export type DeferredBuildState = z.infer<typeof DeferredBuildStateSchema>

const ProjectArtifactOverlaySchema = ProjectRecordSchema.pick({
  featureCanvasState: true,
  initialPrdHandoff: true,
  projectAssistantState: true,
  mainPreview: true,
})
  .extend({
    prdConversations: DeferredPrdConversationsSchema.optional(),
    acConversations: DeferredAcConversationsSchema.optional(),
    /** Deferred Design Assistant proposals (metadata only; never HTML authority). */
    designProposals: z.array(DesignProposalSchema).optional(),
    /** Deferred Build conversations/proposals/CLI simulation only. */
    buildDeferredState: DeferredBuildStateSchema.optional(),
  })
  .partial()
  .strict()

export type ProjectArtifactOverlay = z.infer<typeof ProjectArtifactOverlaySchema>

type ArtifactFieldKey = keyof ProjectArtifactOverlay

const PREVIEW_FIELD_KEYS = ['mainPreview'] as const

const LEGACY_PLANNING_FIELD_KEYS = ['featureCanvasState', 'initialPrdHandoff'] as const

/** Canonical Spec/AC authority retired from this overlay in P08. */
const RETIRED_P08_FIELD_KEYS = [
  'prdWorkspaceState',
  'acWorkspaceState',
  'acceptanceCriteriaGenerationResult',
  'downstreamArtifactStatus',
  'acceptancePreview',
] as const

/**
 * Canonical Design authority retired from this overlay in P09. Raw values stay
 * on disk for UD06; they are never read back as authority.
 */
const RETIRED_P09_FIELD_KEYS = ['designGenerationResult', 'designDirection'] as const

/**
 * Canonical Build authority retired from this overlay in P10. Raw values stay
 * on disk for UD06; deferred Build conversations/proposals/CLI state are
 * salvaged into the explicit deferred-only projection.
 */
const RETIRED_P10_FIELD_KEYS = [
  'taskGenerationResult',
  'taskWorkspaceState',
  'buildDownstreamStatus',
  'taskGraphPreview',
] as const

const DEFERRED_ARTIFACT_FIELD_KEYS = [
  'prdConversations',
  'acConversations',
  'projectAssistantState',
  'designProposals',
  'buildDeferredState',
] as const satisfies readonly ArtifactFieldKey[]

const ARTIFACT_FIELD_KEYS: readonly ArtifactFieldKey[] = [
  ...DEFERRED_ARTIFACT_FIELD_KEYS,
  ...PREVIEW_FIELD_KEYS,
]

const RETIRED_P05_FIELD_KEYS = [
  'discoveryDraft',
  'confirmedDiscovery',
  'techStackDraft',
  'featureGenerationHandoff',
] as const

const RawEnvelopeSchema = z.object({
  version: z.literal(1),
  owners: z.record(z.string(), z.unknown()),
})

type RawEnvelope = z.infer<typeof RawEnvelopeSchema>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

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

function readRawEnvelope(): RawEnvelope {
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
    const validated = RawEnvelopeSchema.safeParse(parsed)
    return validated.success ? validated.data : { version: 1, owners: {} }
  } catch {
    return { version: 1, owners: {} }
  }
}

function writeRawEnvelope(owners: Record<string, unknown>): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    throw new Error('Workspace changes could not be saved in this browser.')
  }
  try {
    storage.setItem(
      TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
      JSON.stringify({ version: 1, owners }),
    )
  } catch {
    throw new Error('Workspace changes could not be saved in this browser.')
  }
}

/**
 * Decodes one legacy or current project entry into the active deferred-only
 * overlay. Retired canonical fields are ignored for authority; legacy
 * conversations are salvaged into the deferred conversation fields so the
 * assistant transcript is not lost.
 */
function decodeProjectEntry(raw: unknown): ProjectArtifactOverlay | null {
  if (!isRecord(raw)) {
    return null
  }
  const candidate: Record<string, unknown> = {}
  for (const key of [...ARTIFACT_FIELD_KEYS, ...LEGACY_PLANNING_FIELD_KEYS]) {
    if (raw[key] !== undefined) {
      candidate[key] = raw[key]
    }
  }
  if (candidate.prdConversations === undefined) {
    const salvaged = salvageConversations(raw.prdWorkspaceState, PrdConversationSchema)
    if (salvaged) candidate.prdConversations = salvaged
  }
  if (candidate.acConversations === undefined) {
    const salvaged = salvageConversations(raw.acWorkspaceState, AcConversationSchema)
    if (salvaged) candidate.acConversations = salvaged
  }
  if (candidate.buildDeferredState === undefined && isRecord(raw.taskWorkspaceState)) {
    // Deferred-only salvage: conversations, unaccepted proposals and the
    // prototype CLI simulation are preserved; canonical plan content,
    // progress, layout and history are never promoted from LocalStorage.
    const legacy = raw.taskWorkspaceState
    const salvaged: DeferredBuildState = {}
    const conversations = z.array(TaskConversationSchema).safeParse(legacy.conversations)
    if (conversations.success && conversations.data.length > 0) {
      salvaged.conversations = conversations.data
    }
    if (typeof legacy.activeConversationId === 'string' || legacy.activeConversationId === null) {
      salvaged.activeConversationId = legacy.activeConversationId
    }
    const proposals = z.array(TaskPlanProposalSchema).safeParse(legacy.proposals)
    if (proposals.success && proposals.data.length > 0) {
      salvaged.proposals = proposals.data
    }
    const cli = TaskCliStateSchema.safeParse(legacy.cli)
    if (cli.success) {
      salvaged.cli = cli.data
    }
    const processed = z.array(z.string()).safeParse(legacy.processedEventIds)
    if (processed.success && processed.data.length > 0) {
      salvaged.processedEventIds = processed.data
    }
    if (Object.keys(salvaged).length > 0) candidate.buildDeferredState = salvaged
  }
  if (candidate.designProposals === undefined && isRecord(raw.designGenerationResult)) {
    // Only deferred proposal metadata is salvaged; legacy Design content and
    // history are never promoted to canonical authority.
    const parsed = z.array(DesignProposalSchema).safeParse(raw.designGenerationResult.proposals)
    if (parsed.success && parsed.data.length > 0) candidate.designProposals = parsed.data
  }
  if (Object.keys(candidate).length === 0) {
    return null
  }

  const direct = ProjectArtifactOverlaySchema.safeParse(candidate)
  if (direct.success) {
    return Object.keys(direct.data).length > 0 ? direct.data : null
  }

  const salvaged: Record<string, unknown> = {}
  for (const key of Object.keys(ProjectArtifactOverlaySchema.shape) as ArtifactFieldKey[]) {
    const value = candidate[key]
    if (value === undefined) continue
    const parsedField = ProjectArtifactOverlaySchema.shape[key].safeParse(value)
    if (parsedField.success && parsedField.data !== undefined) {
      salvaged[key] = parsedField.data
    }
  }
  const salvagedParse = ProjectArtifactOverlaySchema.safeParse(salvaged)
  if (!salvagedParse.success || Object.keys(salvagedParse.data).length === 0) {
    return null
  }
  return salvagedParse.data
}

function salvageConversations<T>(
  legacyWorkspace: unknown,
  conversationSchema: z.ZodType<T>,
): { conversations: T[]; activeConversationId: string } | null {
  if (!isRecord(legacyWorkspace)) return null
  const parsed = z.array(conversationSchema).safeParse(legacyWorkspace.conversations)
  if (!parsed.success || parsed.data.length === 0) return null
  return {
    conversations: parsed.data,
    activeConversationId:
      typeof legacyWorkspace.activeConversationId === 'string'
        ? legacyWorkspace.activeConversationId
        : '',
  }
}

function readOwnerProjects(
  envelope: RawEnvelope,
  canonicalOwnerId: string,
): Record<string, unknown> | null {
  const ownerProjects = envelope.owners[canonicalOwnerId]
  return isRecord(ownerProjects) ? ownerProjects : null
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
  const envelope = readRawEnvelope()
  const ownerProjects = readOwnerProjects(envelope, canonicalOwnerId)
  if (!ownerProjects) {
    return null
  }
  return decodeProjectEntry(ownerProjects[projectId])
}

export function writeProjectArtifactOverlay(
  canonicalOwnerId: string,
  projectId: string,
  overlay: ProjectArtifactOverlay,
): void {
  const validated = ProjectArtifactOverlaySchema.parse(overlay)
  const envelope = readRawEnvelope()
  const existingOwnerProjects = readOwnerProjects(envelope, canonicalOwnerId) ?? {}
  const existingEntry = existingOwnerProjects[projectId]
  const nextEntry: Record<string, unknown> = isRecord(existingEntry) ? { ...existingEntry } : {}

  // Replace only active deferred fields. Retired canonical fields and any
  // unrecognized raw keys remain untouched on disk rather than being deleted.
  for (const key of ARTIFACT_FIELD_KEYS) {
    delete nextEntry[key]
  }
  for (const key of ARTIFACT_FIELD_KEYS) {
    if (validated[key] !== undefined) nextEntry[key] = validated[key]
  }

  writeRawEnvelope({
    ...envelope.owners,
    [canonicalOwnerId]: {
      ...existingOwnerProjects,
      [projectId]: nextEntry,
    },
  })
}

/**
 * Writes only the deferred conversation fields for one project, preserving
 * every other deferred artifact. Canonical documents/versions are never
 * written here.
 */
export function writeDeferredConversations(
  canonicalOwnerId: string,
  projectId: string,
  conversations: {
    prd?: { conversations: PrdConversation[]; activeConversationId: string }
    ac?: { conversations: AcConversation[]; activeConversationId: string }
  },
): void {
  const existing = readProjectArtifactOverlay(canonicalOwnerId, projectId) ?? {}
  writeProjectArtifactOverlay(canonicalOwnerId, projectId, {
    ...existing,
    ...(conversations.prd ? { prdConversations: conversations.prd } : {}),
    ...(conversations.ac ? { acConversations: conversations.ac } : {}),
  })
}

/**
 * Writes only the deferred Design proposal metadata for one project,
 * preserving every other deferred artifact. Canonical Design content cannot be
 * written here.
 */
export function writeDeferredDesignProposals(
  canonicalOwnerId: string,
  projectId: string,
  proposals: NonNullable<ProjectArtifactOverlay['designProposals']>,
): void {
  const existing = readProjectArtifactOverlay(canonicalOwnerId, projectId) ?? {}
  writeProjectArtifactOverlay(canonicalOwnerId, projectId, {
    ...existing,
    designProposals: proposals,
  })
}

export function removeProjectArtifactOverlay(canonicalOwnerId: string, projectId: string): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return
  }
  const envelope = readRawEnvelope()
  const ownerProjects = readOwnerProjects(envelope, canonicalOwnerId)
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
  const envelope = readRawEnvelope()
  const nextOwners: Record<string, unknown> = {}
  let changed = false
  for (const [ownerId, ownerProjects] of Object.entries(envelope.owners)) {
    if (!isRecord(ownerProjects) || !(projectId in ownerProjects)) {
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

function defaultPrdConversation(projectId: string): PrdConversation {
  const nowIso = new Date().toISOString()
  return {
    id: `conv_${projectId}_default`,
    projectId,
    title: 'Spec Assistant',
    messages: [],
    proposals: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

function defaultAcConversation(projectId: string): AcConversation {
  const nowIso = new Date().toISOString()
  return {
    id: `conv_ac_${projectId}`,
    projectId,
    title: 'Acceptance criteria assistant',
    messages: [],
    proposals: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

/** Proposal statuses of every workspace, ordered so that none ever moves back. */
const PROPOSAL_PROGRESS: Record<TaskProposalStatus, number> = {
  ready: 0,
  applying: 1,
  'apply-failed': 2,
  outdated: 3,
  discarded: 4,
  applied: 5,
}

/** Saved entries first, then whatever only this browser holds. */
function mergeById<T extends { id: string }>(
  saved: readonly T[],
  local: readonly T[],
  combine: (savedItem: T, localItem: T) => T,
  keepLocalOnly: (localItem: T) => boolean = () => true,
): T[] {
  const localById = new Map(local.map((item) => [item.id, item]))
  const merged = saved.map((item) => {
    const other = localById.get(item.id)
    localById.delete(item.id)
    return other ? combine(item, other) : item
  })
  return [...merged, ...[...localById.values()].filter(keepLocalOnly)]
}

function mergeProposals<T extends { id: string; status: TaskProposalStatus }>(
  saved: readonly T[],
  local: readonly T[],
): T[] {
  return mergeById(saved, local, (proposal, other) =>
    PROPOSAL_PROGRESS[other.status] > PROPOSAL_PROGRESS[proposal.status]
      ? { ...proposal, status: other.status }
      : proposal,
  )
}

function mergeConversations<
  P extends { id: string; status: TaskProposalStatus },
  C extends { id: string; updatedAt: string; messages: unknown[]; proposals: P[] },
>(saved: readonly C[], local: readonly C[]): C[] {
  if (saved.length === 0) return [...local]
  return mergeById(
    saved,
    local,
    (conversation, other) => ({
      ...(other.updatedAt > conversation.updatedAt ? other : conversation),
      proposals: mergeProposals(conversation.proposals, other.proposals),
    }),
    // A browser copy often holds only the empty starter conversation.
    (other) => other.messages.length > 0 || other.proposals.length > 0,
  )
}

function firstKnownId(
  items: ReadonlyArray<{ id: string }>,
  ...candidates: Array<string | null | undefined>
): string | undefined {
  return candidates.find((id) => items.some((item) => item.id === id)) ?? items[0]?.id ?? undefined
}

/** Compatibility projection: canonical document + saved and local conversations. */
export function composePrdWorkspaceConversations(
  workspace: ProjectPrdWorkspaceState,
  deferred: { conversations: PrdConversation[]; activeConversationId: string } | undefined,
): ProjectPrdWorkspaceState {
  const merged = mergeConversations(workspace.conversations, deferred?.conversations ?? [])
  const conversations =
    merged.length > 0 ? merged : [defaultPrdConversation(workspace.document.projectId)]
  return {
    ...workspace,
    conversations,
    activeConversationId:
      firstKnownId(conversations, workspace.activeConversationId, deferred?.activeConversationId) ??
      `conv_${workspace.document.projectId}_default`,
  }
}

export function composeAcWorkspaceConversations<
  W extends {
    projectId: string
    conversations: AcConversation[]
    activeConversationId: string
  },
>(
  workspace: W,
  deferred: { conversations: AcConversation[]; activeConversationId: string } | undefined,
): W {
  const merged = mergeConversations(workspace.conversations, deferred?.conversations ?? [])
  const conversations = merged.length > 0 ? merged : [defaultAcConversation(workspace.projectId)]
  return {
    ...workspace,
    conversations,
    activeConversationId:
      firstKnownId(conversations, workspace.activeConversationId, deferred?.activeConversationId) ??
      `conv_ac_${workspace.projectId}`,
  }
}

export function mergeProjectWithOverlay(
  canonicalProject: ProjectRecord,
  overlay: ProjectArtifactOverlay | null,
): ProjectRecord {
  if (!overlay) {
    return canonicalProject
  }
  const parsed = ProjectArtifactOverlaySchema.safeParse(overlay)
  if (!parsed.success) {
    return canonicalProject
  }
  const activeOverlay = parsed.data
  const hasDeferredArtifact = DEFERRED_ARTIFACT_FIELD_KEYS.some(
    (key) => activeOverlay[key] !== undefined,
  )

  // Start from the canonical project and add only deferred fields, so
  // canonical artifacts and metadata always win over browser-local data.
  const merged: Record<string, unknown> = { ...canonicalProject }
  // The server stores the assistant chat; the browser copy only fills a gap.
  if (!canonicalProject.projectAssistantState && activeOverlay.projectAssistantState) {
    merged.projectAssistantState = activeOverlay.projectAssistantState
  }
  if (canonicalProject.prdWorkspaceState) {
    merged.prdWorkspaceState = composePrdWorkspaceConversations(
      canonicalProject.prdWorkspaceState,
      activeOverlay.prdConversations,
    )
  }
  if (canonicalProject.acWorkspaceState) {
    merged.acWorkspaceState = composeAcWorkspaceConversations(
      canonicalProject.acWorkspaceState,
      activeOverlay.acConversations,
    )
  }
  const canonical = canonicalProject.downstreamArtifactStatus
  if (canonical) {
    // Canonical downstream state always wins; browser-local Build freshness is
    // retired and can never override it.
    merged.downstreamArtifactStatus = {
      acNeedsReview: canonical.acNeedsReview,
      tasksNeedsReview: canonical.tasksNeedsReview,
      affectedRequirementIds: canonical.affectedRequirementIds,
      ...(canonical.lastAcSyncedPrdRevision
        ? { lastAcSyncedPrdRevision: canonical.lastAcSyncedPrdRevision }
        : {}),
      ...(canonical.acknowledgedPrdRevision
        ? { acknowledgedPrdRevision: canonical.acknowledgedPrdRevision }
        : {}),
      ...(canonical.lastTasksSyncedAcRevision
        ? { lastTasksSyncedAcRevision: canonical.lastTasksSyncedAcRevision }
        : {}),
    }
  }
  // Design Assistant proposals attach to the canonical artifact. Legacy
  // browser-local Design content is never used as a fallback.
  if (canonicalProject.designGenerationResult) {
    merged.designGenerationResult = {
      ...canonicalProject.designGenerationResult,
      proposals: mergeProposals(
        canonicalProject.designGenerationResult.proposals ?? [],
        activeOverlay.designProposals ?? [],
      ),
    }
  }
  // Deferred Build metadata (conversations, unaccepted proposals, prototype CLI
  // simulation) attaches to the canonical workspace. It can never override
  // canonical plan content, progress, layout, history or freshness.
  if (canonicalProject.taskWorkspaceState) {
    merged.taskWorkspaceState = composeTaskWorkspaceDeferred(
      canonicalProject.taskWorkspaceState,
      activeOverlay.buildDeferredState,
    )
  }
  if (canonicalProject.planningStage === 'workspace' && !canonicalProject.featureCanvasState) {
    for (const key of LEGACY_PLANNING_FIELD_KEYS) {
      if (canonicalProject[key] == null && activeOverlay[key] !== undefined) {
        merged[key] = activeOverlay[key]
      }
    }
  }
  if (hasDeferredArtifact) {
    if (canonicalProject.planningStage === 'features' && !canonicalProject.featureCanvasState) {
      // Legacy Discovery/Tech Stack previews are `brief`; only a deferred
      // Feature Canvas preview may supersede the canonical Feature Seed preview.
      if (activeOverlay.mainPreview?.kind === 'features') {
        merged.mainPreview = activeOverlay.mainPreview
      }
    }
    // Build previews are canonical; a browser-local preview never wins.
  }
  return ProjectRecordSchema.parse(merged)
}

/** Merges deferred-only Build metadata into the canonical workspace shape. */
export function composeTaskWorkspaceDeferred(
  workspace: TaskWorkspaceState,
  deferred: DeferredBuildState | undefined,
): TaskWorkspaceState {
  const local = deferred?.conversations ?? []
  // A starter conversation without messages is not something to keep.
  const saved = workspace.conversations.filter((conversation) => conversation.messages.length > 0)
  const conversations =
    saved.length === 0
      ? local
      : mergeById(
          saved,
          local,
          (item, other) => (other.updatedAt > item.updatedAt ? other : item),
          (other) => other.messages.length > 0,
        )
  return {
    ...workspace,
    conversations,
    activeConversationId:
      firstKnownId(conversations, workspace.activeConversationId, deferred?.activeConversationId) ??
      null,
    proposals: mergeProposals(workspace.proposals, deferred?.proposals ?? []),
    cli: deferred?.cli ?? workspace.cli,
    processedEventIds: deferred?.processedEventIds ?? [],
  }
}

/** Extracts the deferred-only Build projection from a workspace-shaped state. */
export function extractDeferredBuildState(workspace: TaskWorkspaceState): DeferredBuildState {
  return DeferredBuildStateSchema.parse({
    conversations: workspace.conversations,
    activeConversationId: workspace.activeConversationId,
    proposals: workspace.proposals,
    cli: workspace.cli,
    processedEventIds: workspace.processedEventIds,
  })
}

/**
 * Writes only the deferred Build metadata for one project, preserving every
 * other deferred artifact. Canonical Build content cannot be written here.
 */
export function writeDeferredBuildState(
  canonicalOwnerId: string,
  projectId: string,
  state: DeferredBuildState,
): void {
  const existing = readProjectArtifactOverlay(canonicalOwnerId, projectId) ?? {}
  writeProjectArtifactOverlay(canonicalOwnerId, projectId, {
    ...existing,
    buildDeferredState: state,
  })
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
  const envelope = readRawEnvelope()
  return projects.map((project) => {
    const ownerProjects = readOwnerProjects(envelope, project.ownerId)
    const overlay = ownerProjects ? decodeProjectEntry(ownerProjects[project.id]) : null
    return mergeProjectWithOverlay(project, overlay)
  })
}

export function isRetiredPlanningOverlayField(key: string): boolean {
  return [
    ...RETIRED_P05_FIELD_KEYS,
    ...LEGACY_PLANNING_FIELD_KEYS,
    ...RETIRED_P08_FIELD_KEYS,
    ...RETIRED_P09_FIELD_KEYS,
    ...RETIRED_P10_FIELD_KEYS,
  ].some((field) => field === key)
}
