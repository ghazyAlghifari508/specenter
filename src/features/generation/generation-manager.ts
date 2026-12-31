import type { QueryClient } from '@tanstack/react-query'
import type {
  InitialPrdHandoff,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeCoverage, validateAcWorkspace } from '@/features/ac/domain/criteria'
import { detectWorkspaceDrift } from '@/features/ac/domain/drift'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { SpecProvisionalDocument } from '@/features/prd/domain/generation/provisional-document'
import {
  BuildDraftChangesSchema,
  listDraftStatusChanges,
  type BuildDraftChanges,
} from '@/features/tasks/domain/generation/draft-workspace'
import {
  createQueuedBuildPlan,
  queueBuildUnits,
  reconcileBuildProvisional,
  settleBuildUnits,
  summarizeBuildUnits,
  unfinishedBuildUnits,
  type BuildProvisionalDocument,
} from '@/features/tasks/domain/generation/provisional-plan'
import {
  DesignDraftChangesSchema,
  EMPTY_DESIGN_DRAFT_CHANGES,
  mergeDraftEdits,
  mergeDraftLayout,
  resolveDraftEdits,
  type DesignDraftChanges,
  type DesignDraftLayoutPatch,
} from '@/features/design/domain/generation/draft-changes'
import { validateDesignScreenHtml } from '@/features/design/domain/html-safety'
import {
  queueDesignFrames,
  reconcileDesignProvisional,
  settleDesignFrames,
  summarizeDesignFrames,
  unfinishedDesignFrames,
  type DesignProvisionalDocument,
} from '@/features/design/domain/generation/provisional-design'
import {
  hasCommittedAcceptanceCriteria,
  hasCommittedDesign,
  hasCommittedTasks,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { projectQueryKeys } from '@/features/projects/hooks/use-projects'
import {
  createProjectAssistantConversation,
  migrateProjectAssistantConversations,
  upsertProjectAssistantMessage,
} from '@/features/project-assistant/domain/project-assistant'
import { getActiveProjectAssistantConversation } from '@/features/project-assistant/domain/proposals'
import {
  resetAssistantPersistenceQueues,
  runAssistantPersistence,
} from '@/features/project-assistant/domain/assistant-persistence-queue'
import {
  buildGenerationCompletion,
  buildGenerationStartMessages,
  createAcGenerationContext,
  createBuildGenerationContext,
  createDesignGenerationContext,
  createSpecGenerationContext,
  resolveCommittedArtifactRevision,
  type GenerationConversationContext,
  type GenerationConversationStart,
} from './domain/generation-conversation'
import type { AcWorkspaceState } from '@/schemas/ac'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type {
  AcceptanceCriteriaGenerationResult,
  PrdDocument,
  ProjectPrdWorkspaceState,
} from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantExecutionStep,
  ProjectAssistantGenerationMetadata,
  ProjectAssistantMessage,
  ProjectAssistantState,
} from '@/schemas/project-assistant'
import type { TaskGenerationResult } from '@/schemas/task'
import type {
  AcceptanceCriteriaGenerationService,
  AcGenerationOutcome,
  AcGenerationServiceResult,
} from '@/services/acceptance-criteria-generation'
import type { DesignGenerationService } from '@/services/design-generation'
import type {
  DurableGenerationHandle,
  PrdGenerationOutcome,
  PrdGenerationResult,
  PrdGenerationService,
  ServerOperationListener,
} from '@/services/prd-generation'
import type { ProjectService } from '@/services/projects'
import type { TaskGenerationService } from '@/services/task-generation'
import {
  cancelAiOperationFn,
  getAiOperationStatusFn,
  recoverAcGenerationFn,
  recoverBuildGenerationFn,
  recoverDesignGenerationFn,
  recoverSpecGenerationFn,
} from '@/services/ai-functions'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import {
  DOCUMENT_GENERATION_POLL_INTERVAL_MS,
  waitForDurableOperation,
} from '@/services/workspace-generation'
import { serverProjectService } from '@/services/project-client'
import { serverSpecGenerationService } from '@/services/spec-generation-client'
import { serverAcGenerationService } from '@/services/ac-generation-client'
import { serverDesignGenerationService } from '@/services/design-generation-client'
import { serverTaskGenerationService } from '@/services/build-generation-client'

export type GenerationTarget = ProjectAssistantArtifactTarget

export type GenerationStatus =
  | 'preparing'
  | 'generating'
  | 'saving'
  | 'completed'
  | 'failed'
  | 'cancelled'

type ActiveGenerationStatus = Extract<GenerationStatus, 'preparing' | 'generating' | 'saving'>

export type GenerationFailureKind =
  | 'generation'
  | 'save-failed'
  | 'precondition'
  | 'insufficient-usage'
  | 'offline'
  | 'interrupted'
  | 'source-conflict'

export interface GenerationProgress {
  prd?: { handoff?: InitialPrdHandoff; provisional?: SpecProvisionalDocument }
  ac?: { result: AcceptanceCriteriaGenerationResult }
  design?: { provisional: DesignProvisionalDocument }
  tasks?: { provisional: BuildProvisionalDocument }
}

/** Projects the persisted namespaced progress onto the client progress shape. */
function progressFromOperation(operation: AiOperationPublicRecord): GenerationProgress | null {
  const progress = operation.progress
  if (!progress) return null
  const mapped: GenerationProgress = {}
  if (progress.prd) mapped.prd = { provisional: progress.prd }
  if (progress.ac) mapped.ac = { result: progress.ac }
  if (progress.design) mapped.design = { provisional: progress.design }
  if (progress.build) mapped.tasks = { provisional: progress.build }
  return mapped.prd || mapped.ac || mapped.design || mapped.tasks ? mapped : null
}

export interface GenerationTargetOperation {
  projectId: string
  target: GenerationTarget
  operationId: string
  status: GenerationStatus
  /** Last active status; tells which step an ended operation was in. */
  phase?: ActiveGenerationStatus
  /** What the server reported last; unset until it registered the operation. */
  serverState?: 'queued' | 'running'
  /** Provider attempts the server started for this operation. */
  attempt?: number
  error?: string
  failureKind?: GenerationFailureKind
  canUpgrade?: boolean
  sourceRevision?: string
  progress?: GenerationProgress
  startedAt: string
  updatedAt: string
}

export type GenerationOperationsSnapshot = Partial<
  Record<GenerationTarget, GenerationTargetOperation>
>

export interface GenerationProjectConfig {
  ownerId: string
  projectId: string
  queryClient: QueryClient | null
  /** Explicit runtime services; omitted fields inherit the existing config or the production defaults. */
  projectService?: ProjectService
  prdGenerationService?: PrdGenerationService
  acGenerationService?: AcceptanceCriteriaGenerationService
  designGenerationService?: DesignGenerationService
  taskGenerationService?: TaskGenerationService
  planTier?: string
  prdDelayMs?: number
  acDelayMs?: number
  designGenerationDelayMs?: number
  taskGenerationDelayMs?: number
  simulatePrdOutcome?: PrdGenerationOutcome
  simulateAcOutcome?: AcGenerationOutcome
}

/** Runtime configuration after defaults and inherited overrides are resolved. */
export interface ResolvedGenerationProjectConfig extends GenerationProjectConfig {
  projectService: ProjectService
  prdGenerationService: PrdGenerationService
  acGenerationService: AcceptanceCriteriaGenerationService
  designGenerationService: DesignGenerationService
  taskGenerationService: TaskGenerationService
}

type GenerationReporter = (progress: GenerationProgress) => void

type GenerationExecutor = (
  operationId: string,
  signal: AbortSignal,
  reportProgress: GenerationReporter,
  onServerOperation: ServerOperationListener,
) => Promise<unknown>

/** Generates only these Design frames or Build features of a retained draft. */
export interface DraftUnitRetry {
  operationId: string
  unitIds: string[]
}

/** State a new attempt inherits from the attempt it replaces. */
export interface GenerationContinuation {
  conversationId: string
  /** Previous draft, readable until the new attempt delivers its own content. */
  progress?: GenerationProgress
  /** Frames or features of the previous draft that are generated again. */
  unitRetry?: DraftUnitRetry
}

type GenerationRestart = (continuation: GenerationContinuation) => StartGenerationResult

interface GenerationExecution {
  serverOperationId?: string
  cancelRequested: boolean
  serverCancelSent: boolean
}

interface InternalOperation {
  snapshot: GenerationTargetOperation
  controller?: AbortController
  pendingResult?: unknown
  retry?: GenerationExecutor
  saveResult?: (result: unknown, operationId: string) => Promise<ProjectRecord>
  /** Starts a fresh generation after a terminal durable failure. */
  restart?: GenerationRestart
  /** Identity of the request/response pair; shared by every attempt. */
  conversationId: string
  /** Bookkeeping of the current attempt, isolated from earlier ones. */
  execution?: GenerationExecution
  conversationContext?: GenerationConversationContext
  startConversation?: GenerationConversationStart
  completedAssistant?: boolean
  /** Durable server operation id, set once the server owns the operation. */
  serverOperationId?: string
  /** Last answer read for this operation and the snapshot it was read from. */
  answer?: { snapshot: GenerationTargetOperation; value: LiveGenerationAnswer }
  /** Draft this attempt continues; still valid when the attempt never wrote one. */
  unitRetry?: DraftUnitRetry
  /**
   * Set while a new Spec or AC attempt still shows the draft of the stopped one.
   * That draft stays readable, but it is not this attempt's progress.
   */
  showsEarlierDraft?: boolean
}

function isDurableHandle(value: unknown): value is DurableGenerationHandle {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { mode?: unknown }).mode === 'durable' &&
    typeof (value as { operationId?: unknown }).operationId === 'string'
  )
}

class GenerationSourceChangedError extends Error {
  readonly code = 'source-changed'

  constructor(message: string) {
    super(message)
    this.name = 'GenerationSourceChangedError'
  }
}

class GenerationArtifactExistsError extends Error {
  readonly code = 'existing-artifact'

  constructor(message: string) {
    super(message)
    this.name = 'GenerationArtifactExistsError'
  }
}

/** An operation without its streamed content. */
export type GenerationOperationPhase = Omit<GenerationTargetOperation, 'progress' | 'updatedAt'>
export type GenerationPhasesSnapshot = Partial<Record<GenerationTarget, GenerationOperationPhase>>

interface ProjectGenerationState {
  operations: GenerationOperationsSnapshot
  /** Keeps its identity while only streamed content changes. */
  phases: GenerationPhasesSnapshot
  internals: Partial<Record<GenerationTarget, InternalOperation>>
  /** Changes made on the Design draft; `applied` once they are in the Design. */
  designDraft?: { changes: DesignDraftChanges; applied: boolean }
  /** The same for the Build draft. */
  buildDraft?: { changes: BuildDraftChanges; applied: boolean }
  listeners: Set<() => void>
}

const EMPTY_OPERATIONS: GenerationOperationsSnapshot = {}
const STATES = new Map<string, ProjectGenerationState>()
const CONFIGS = new Map<string, ResolvedGenerationProjectConfig>()
const STORAGE_PREFIX = 'specenter:generation:'
const DESIGN_DRAFT_STORAGE_PREFIX = 'specenter:design-draft-changes:'
const BUILD_DRAFT_STORAGE_PREFIX = 'specenter:build-draft-changes:'

function nowIso(): string {
  return new Date().toISOString()
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function getState(projectId: string): ProjectGenerationState {
  let state = STATES.get(projectId)
  if (!state) {
    state = { operations: {}, phases: {}, internals: {}, listeners: new Set() }
    STATES.set(projectId, state)
  }
  return state
}

function emit(projectId: string): void {
  const state = STATES.get(projectId)
  if (!state) return
  for (const listener of state.listeners) {
    listener()
  }
}

export function isActiveGenerationStatus(status: GenerationStatus): boolean {
  return status === 'preparing' || status === 'generating' || status === 'saving'
}

function buildOperationsSnapshot(state: ProjectGenerationState): GenerationOperationsSnapshot {
  const next: GenerationOperationsSnapshot = {}
  for (const target of ['prd', 'ac', 'design', 'tasks'] as const) {
    const internal = state.internals[target]
    if (internal) {
      next[target] = internal.snapshot
    }
  }
  return Object.keys(next).length > 0 ? next : EMPTY_OPERATIONS
}

function buildPhasesSnapshot(operations: GenerationOperationsSnapshot): GenerationPhasesSnapshot {
  const phases: GenerationPhasesSnapshot = {}
  for (const target of ['prd', 'ac', 'design', 'tasks'] as const) {
    const operation = operations[target]
    if (!operation) continue
    const { progress: _progress, updatedAt: _updatedAt, ...phase } = operation
    phases[target] = phase
  }
  return phases
}

function refreshSnapshots(state: ProjectGenerationState): void {
  state.operations = buildOperationsSnapshot(state)
  const phases = buildPhasesSnapshot(state.operations)
  if (JSON.stringify(phases) !== JSON.stringify(state.phases)) state.phases = phases
}

function updateOperation(
  projectId: string,
  target: GenerationTarget,
  patch: Partial<GenerationTargetOperation>,
): InternalOperation | null {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return null
  const { status } = patch
  const active = status === 'preparing' || status === 'generating' || status === 'saving'
  internal.snapshot = {
    ...internal.snapshot,
    ...patch,
    ...(active ? { phase: status } : {}),
    updatedAt: nowIso(),
  }
  refreshSnapshots(state)
  persistActiveOperations(projectId, state)
  emit(projectId)
  return internal
}

/** Clears everything the previous attempt reported. */
const NEW_ATTEMPT = {
  status: 'preparing',
  serverState: undefined,
  attempt: undefined,
  error: undefined,
  failureKind: undefined,
  canUpgrade: undefined,
} as const satisfies Partial<GenerationTargetOperation>

function setNewOperation(projectId: string, internal: InternalOperation): InternalOperation {
  const state = getState(projectId)
  state.internals[internal.snapshot.target] = internal
  refreshSnapshots(state)
  persistActiveOperations(projectId, state)
  emit(projectId)
  return internal
}

function clearOperation(projectId: string, target: GenerationTarget): void {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return
  internal.controller?.abort()
  delete state.internals[target]
  refreshSnapshots(state)
  persistActiveOperations(projectId, state)
  emit(projectId)
}

function storageAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined'
}

/** SessionStorage recovery is scoped by authenticated account and project. */
function generationStorageKey(projectId: string): string {
  const ownerId = CONFIGS.get(projectId)?.ownerId ?? 'anonymous'
  return `${STORAGE_PREFIX}${ownerId}:${projectId}`
}

/**
 * Only deferred (non-durable) targets use SessionStorage. Spec, AC, Design and
 * Build operations are recovered from the authoritative server operation
 * record, so no target is stored here any more; the mechanism remains for a
 * future non-durable target and never proves that Build work exists.
 */
const SESSION_DEFERRED_TARGETS: readonly GenerationTarget[] = []

function persistActiveOperations(projectId: string, state: ProjectGenerationState): void {
  if (!storageAvailable()) return
  try {
    const active = Object.values(state.internals)
      .filter((item): item is InternalOperation => Boolean(item))
      .filter((item) => SESSION_DEFERRED_TARGETS.includes(item.snapshot.target))
      .filter((item) => isActiveGenerationStatus(item.snapshot.status))
      .map((item) => ({
        target: item.snapshot.target,
        operationId: item.snapshot.operationId,
        status: item.snapshot.status,
        startedAt: item.snapshot.startedAt,
      }))
    const key = generationStorageKey(projectId)
    if (active.length === 0) {
      window.sessionStorage.removeItem(key)
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(active))
    }
  } catch {
    // Session storage is best-effort recovery only.
  }
}

function recoverInterruptedOperations(projectId: string): void {
  if (!storageAvailable()) return
  const key = generationStorageKey(projectId)
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return
    window.sessionStorage.removeItem(key)
    const parsed = JSON.parse(raw) as Array<{
      target?: unknown
      operationId?: unknown
      startedAt?: unknown
    }>
    if (!Array.isArray(parsed)) return
    const state = getState(projectId)
    for (const entry of parsed) {
      if (
        typeof entry.target !== 'string' ||
        !SESSION_DEFERRED_TARGETS.includes(entry.target as GenerationTarget)
      ) {
        continue
      }
      const target = entry.target as GenerationTarget
      if (state.internals[target]) continue
      const operationId =
        typeof entry.operationId === 'string' ? entry.operationId : createId('gen')
      const startedAt = typeof entry.startedAt === 'string' ? entry.startedAt : nowIso()
      const snapshot: GenerationTargetOperation = {
        projectId,
        target,
        operationId,
        status: 'failed',
        failureKind: 'interrupted',
        error: 'Generation was interrupted when the page reloaded. Try again.',
        startedAt,
        updatedAt: nowIso(),
      }
      state.internals[target] = { snapshot, conversationId: operationId }
    }
    refreshSnapshots(state)
    emit(projectId)
  } catch {
    // Ignore malformed recovery state.
  }
}

export function configureGenerationProject(
  projectId: string,
  config: GenerationProjectConfig,
): void {
  const existingConfig = CONFIGS.get(projectId)
  const sameIdentity =
    existingConfig !== undefined &&
    existingConfig.ownerId === config.ownerId &&
    existingConfig.queryClient === config.queryClient
  const inherited = sameIdentity ? existingConfig : undefined
  // Nested boundaries pass only their explicit overrides; omitted services
  // inherit the outer boundary's selection instead of silently reverting to
  // production defaults. A fresh project/session resolves the real defaults.
  const resolved: ResolvedGenerationProjectConfig = {
    ownerId: config.ownerId,
    projectId: config.projectId,
    queryClient: config.queryClient,
    projectService: config.projectService ?? inherited?.projectService ?? serverProjectService,
    prdGenerationService:
      config.prdGenerationService ?? inherited?.prdGenerationService ?? serverSpecGenerationService,
    acGenerationService:
      config.acGenerationService ?? inherited?.acGenerationService ?? serverAcGenerationService,
    designGenerationService:
      config.designGenerationService ??
      inherited?.designGenerationService ??
      serverDesignGenerationService,
    taskGenerationService:
      config.taskGenerationService ??
      inherited?.taskGenerationService ??
      serverTaskGenerationService,
    planTier: config.planTier ?? inherited?.planTier,
    prdDelayMs: config.prdDelayMs ?? inherited?.prdDelayMs,
    acDelayMs: config.acDelayMs ?? inherited?.acDelayMs,
    designGenerationDelayMs: config.designGenerationDelayMs ?? inherited?.designGenerationDelayMs,
    taskGenerationDelayMs: config.taskGenerationDelayMs ?? inherited?.taskGenerationDelayMs,
    simulatePrdOutcome: config.simulatePrdOutcome ?? inherited?.simulatePrdOutcome,
    simulateAcOutcome: config.simulateAcOutcome ?? inherited?.simulateAcOutcome,
  }

  if (existingConfig && !sameIdentity) {
    // A new owner or a fresh application session: abort and discard this
    // project's in-memory generation state so another account can never
    // observe or apply it.
    const state = getState(projectId)
    for (const internal of Object.values(state.internals)) {
      internal?.controller?.abort()
    }
    state.internals = {}
    delete state.designDraft
    delete state.buildDraft
    refreshSnapshots(state)
    CONFIGS.set(projectId, resolved)
    recoverInterruptedOperations(projectId)
    restoreDesignDraftChanges(projectId)
    restoreBuildDraftChanges(projectId)
    emit(projectId)
    return
  }
  CONFIGS.set(projectId, resolved)
  if (!existingConfig) {
    recoverInterruptedOperations(projectId)
    restoreDesignDraftChanges(projectId)
    restoreBuildDraftChanges(projectId)
  }
}

export function subscribeGenerationProject(projectId: string, listener: () => void): () => void {
  const state = getState(projectId)
  state.listeners.add(listener)
  return () => {
    state.listeners.delete(listener)
  }
}

export function getGenerationOperations(projectId: string): GenerationOperationsSnapshot {
  return STATES.get(projectId)?.operations ?? EMPTY_OPERATIONS
}

const EMPTY_PHASES: GenerationPhasesSnapshot = {}

export function getGenerationPhases(projectId: string): GenerationPhasesSnapshot {
  return STATES.get(projectId)?.phases ?? EMPTY_PHASES
}

export function isGenerationActive(
  operation: Pick<GenerationTargetOperation, 'status'> | undefined,
): boolean {
  return Boolean(operation && isActiveGenerationStatus(operation.status))
}

function getCachedProject(config: ResolvedGenerationProjectConfig): ProjectRecord | null {
  const cached = config.queryClient?.getQueryData<ProjectRecord>(
    projectQueryKeys.detail(config.ownerId, config.projectId),
  )
  return cached?.id === config.projectId ? cached : null
}

/**
 * The server locks the project row for every write, so a lower assistant write
 * revision means an older copy. Its answer can still arrive last; caching it
 * would make the server reject every later conversation write as stale.
 */
function applyProjectUpdate(config: ResolvedGenerationProjectConfig, updated: ProjectRecord): void {
  if (!config.queryClient) return
  config.queryClient.setQueryData<ProjectRecord>(
    projectQueryKeys.detail(config.ownerId, updated.id),
    (cached) =>
      cached && (updated.assistantWriteRevision ?? 0) < (cached.assistantWriteRevision ?? 0)
        ? cached
        : updated,
  )
}

async function resolveLatestProject(
  config: ResolvedGenerationProjectConfig,
): Promise<ProjectRecord | null> {
  const cached = getCachedProject(config)
  if (cached) return cached
  try {
    return await config.projectService.getProject({
      ownerId: config.ownerId,
      projectId: config.projectId,
    })
  } catch {
    return null
  }
}

interface GenerationConversationEvent {
  id: string
  role: ProjectAssistantMessage['role']
  content: string
  generation: ProjectAssistantGenerationMetadata
}

const ASSISTANT_MESSAGE_ID = /^gen_(.+)_assistant$/

function generationAssistantMessageId(conversationId: string): string {
  return `gen_${conversationId}_assistant`
}

/**
 * Conversation identity of the newest unfinished response for a target. The
 * artifact is not committed when an operation is recovered, so that response
 * belongs to the recovered operation and is continued instead of duplicated.
 */
function findUnfinishedConversationId(
  project: ProjectRecord,
  target: GenerationTarget,
): string | null {
  let newest: { id: string; createdAt: string } | null = null
  for (const conversation of project.projectAssistantState?.conversations ?? []) {
    for (const message of conversation.messages) {
      const generation = message.generation
      if (generation?.kind !== 'completion' || generation.target !== target) continue
      if (generation.status === undefined || generation.status === 'complete') continue
      const id = ASSISTANT_MESSAGE_ID.exec(message.id)?.[1]
      if (id && (!newest || message.createdAt >= newest.createdAt)) {
        newest = { id, createdAt: message.createdAt }
      }
    }
  }
  return newest?.id ?? null
}

const GENERATION_CONTEXT_LABEL: Record<GenerationTarget, string> = {
  prd: 'Reading project scope',
  ac: 'Reading the specification',
  design: 'Reading specification and criteria',
  tasks: 'Reading specification and criteria',
}

const GENERATION_WRITE_LABEL: Record<GenerationTarget, string> = {
  prd: 'Writing specification',
  ac: 'Writing acceptance criteria',
  design: 'Generating designs',
  tasks: 'Generating tasks',
}

const GENERATION_WRITE_KIND: Record<
  GenerationTarget,
  NonNullable<ProjectAssistantExecutionStep['kind']>
> = {
  prd: 'write',
  ac: 'write',
  design: 'design',
  tasks: 'plan',
}

const GENERATION_SAVE_LABEL: Record<GenerationTarget, string> = {
  prd: 'Saving specification',
  ac: 'Saving acceptance criteria',
  design: 'Saving designs',
  tasks: 'Saving build plan',
}

/** The last step once the artifact is stored. */
const GENERATION_DONE_LABEL: Record<GenerationTarget, string> = {
  prd: 'Specification generated',
  ac: 'Acceptance criteria generated',
  design: 'Designs generated',
  tasks: 'Build plan generated',
}

type GenerationPhase = 'preparing' | 'generating' | 'saving' | 'complete'
type GenerationInterruption = 'error' | 'cancelled'

/**
 * The independently generated parts of a draft: the frames of a Design or the
 * features of a Build plan. Null while the draft has none.
 */
interface DraftUnits {
  ready: number
  total: number
  unfinished: string[]
  queue: (unitIds: readonly string[]) => GenerationProgress
}

function draftUnits(progress: GenerationProgress | null | undefined): DraftUnits | null {
  const design = progress?.design?.provisional
  if (design?.frames) {
    return {
      ...summarizeDesignFrames(design),
      unfinished: unfinishedDesignFrames(design).map((frame) => frame.id),
      queue: (ids) => ({ design: { provisional: queueDesignFrames(design, ids) } }),
    }
  }
  const build = progress?.tasks?.provisional
  if (build) {
    const { ready, total } = summarizeBuildUnits(build)
    return {
      ready,
      total,
      unfinished: unfinishedBuildUnits(build).map((unit) => unit.featureId),
      queue: (ids) => ({ tasks: { provisional: queueBuildUnits(build, ids) } }),
    }
  }
  return null
}

interface BuildStepDetails {
  ready: number
  total: number
  tasks: number
}

/** Counts only settled features. The canvas shows which ones are being planned. */
function buildStepLabel({ ready, total, tasks }: BuildStepDetails, complete: boolean): string {
  const features = total === 1 ? 'feature' : 'features'
  if (complete)
    return `Generated ${tasks} ${tasks === 1 ? 'task' : 'tasks'} for ${total} ${features}`
  return `${GENERATION_WRITE_LABEL.tasks} · ${ready} of ${total} ${features} ready`
}

/** Unit of the content a Spec or criteria draft is counted in. */
const WRITTEN_UNIT: Partial<Record<GenerationTarget, readonly [one: string, many: string]>> = {
  prd: ['section', 'sections'],
  ac: ['criterion', 'criteria'],
}

/** Explains a partial result by what the user has and what is missing. */
function partialInterruptionMessage(
  internal: InternalOperation,
  failureKind: GenerationFailureKind,
  fallback: string,
): string {
  if (failureKind !== 'generation' && failureKind !== 'interrupted') return fallback
  // A request the server never accepted produced nothing; its own reason counts.
  if (!internal.serverOperationId) return fallback
  const units = draftUnits(internal.snapshot.progress)
  if (!units) return fallback
  const { ready, total } = units
  const missing = total - ready
  if (ready === 0 || missing === 0) return fallback
  const unit = internal.snapshot.target === 'tasks' ? 'feature' : 'frame'
  return `${ready} of ${total} ${unit}s are ready. ${
    missing === 1 ? `One ${unit} needs` : `${missing} ${unit}s need`
  } a retry.`
}

/** Draft of an operation that ended: its unfinished parts stop loading. */
function settledProgress(internal: InternalOperation): Pick<GenerationTargetOperation, 'progress'> {
  const { progress } = internal.snapshot
  if (progress?.design) {
    return {
      progress: { design: { provisional: settleDesignFrames(progress.design.provisional) } },
    }
  }
  if (progress?.tasks) {
    return { progress: { tasks: { provisional: settleBuildUnits(progress.tasks.provisional) } } }
  }
  return { progress }
}

/** Measured parts of an operation, for its step labels. */
interface GenerationStepDetails {
  /** Sections of a Spec, or criteria, that exist so far. */
  written?: number
  /** Known once the Design screens were planned. */
  frames?: { ready: number; total: number }
  build?: BuildStepDetails
}

/**
 * Steps mirror real operation state. They are never simulated reasoning: the
 * active step is the lifecycle phase the operation reported last, later phases
 * wait as pending, and every number comes from content the worker persisted. An
 * interrupted operation lists only what it reached. Ids are stable for the
 * whole operation while labels may gain detail.
 */
export function generationSteps(
  target: GenerationTarget,
  phase: GenerationPhase,
  options: GenerationStepDetails & {
    interruption?: GenerationInterruption
    /** The server registered the operation but no worker has started it. */
    queued?: boolean
    /** Provider attempt of a target that is written in a single response. */
    attempt?: number
  } = {},
): ProjectAssistantExecutionStep[] {
  const { interruption, queued, attempt = 1, written = 0, frames, build } = options
  const complete = phase === 'complete'
  const unit = WRITTEN_UNIT[target]
  const writeLabel = build
    ? buildStepLabel(build, complete)
    : [
        GENERATION_WRITE_LABEL[target],
        ...(frames ? [`${frames.ready} of ${frames.total} ready`] : []),
        ...(unit && written > 0 ? [`${written} ${unit[written === 1 ? 0 : 1]}`] : []),
        ...(unit && attempt > 1 && phase === 'generating' && !interruption
          ? [`attempt ${attempt}`]
          : []),
      ].join(' · ')
  const order: Array<Omit<ProjectAssistantExecutionStep, 'state'> & { id: string }> = [
    { id: 'context', kind: 'context', label: GENERATION_CONTEXT_LABEL[target] },
    ...(target === 'design'
      ? [{ id: 'plan', kind: 'plan', label: 'Planning screens' } as const]
      : []),
    { id: 'write', kind: GENERATION_WRITE_KIND[target], label: writeLabel },
    {
      id: 'save',
      kind: 'save',
      label: (complete ? GENERATION_DONE_LABEL : GENERATION_SAVE_LABEL)[target],
    },
  ]
  // Until the plan exists, planning is the only work that is happening.
  const work = target === 'design' && !frames ? 'plan' : 'write'
  const current = phase === 'saving' ? 'save' : phase === 'generating' || queued ? work : 'context'
  const position = complete ? order.length : order.findIndex((step) => step.id === current)
  return order.flatMap((step, index): ProjectAssistantExecutionStep[] => {
    if (index < position || (step.id === 'plan' && frames)) return [{ ...step, state: 'complete' }]
    if (index > position) return interruption ? [] : [{ ...step, state: 'pending' }]
    return [
      {
        ...step,
        ...(queued && phase === 'preparing' && !interruption ? { label: 'Waiting to start' } : {}),
        state: interruption ?? 'active',
      },
    ]
  })
}

/**
 * Counts of one operation. While it runs they come from its draft. The last
 * draft can be older than the finished result, so afterwards they come from the
 * committed artifact, and a finished set of frames or features is complete by
 * definition: the server never finishes with a missing one.
 */
function generationStepDetails(
  project: ProjectRecord | null,
  progress: GenerationProgress | undefined,
  phase: GenerationPhase,
): GenerationStepDetails {
  const complete = phase === 'complete'
  const finished = complete || phase === 'saving'
  const written = complete
    ? (project?.prdWorkspaceState?.document.sectionMappings.length ?? 0)
    : (progress?.prd?.provisional?.sections.length ?? 0)
  const criteria = complete
    ? (project?.acWorkspaceState?.criteria.length ?? 0)
    : (progress?.ac?.result.criteria.length ?? 0)
  const details: GenerationStepDetails = {}
  if (progress?.prd && phase !== 'saving') details.written = written
  if (progress?.ac && phase !== 'saving') details.written = criteria
  if (progress?.design) {
    const { ready, total } = summarizeDesignFrames(progress.design.provisional)
    details.frames = { ready: finished ? total : ready, total }
  }
  if (progress?.tasks) {
    const { ready, total, tasks } = summarizeBuildUnits(progress.tasks.provisional)
    details.build = {
      ready: finished ? total : ready,
      total,
      tasks: complete ? (project?.taskWorkspaceState?.tasks.length ?? tasks) : tasks,
    }
  }
  return details
}

/** Steps of an operation as it was last reported. */
export function operationSteps(
  { target, progress, serverState, attempt }: GenerationTargetOperation,
  project: ProjectRecord | null,
  phase: GenerationPhase,
  interruption?: GenerationInterruption,
): ProjectAssistantExecutionStep[] {
  return generationSteps(target, phase, {
    ...generationStepDetails(project, progress, phase),
    queued: serverState === 'queued',
    ...(attempt ? { attempt } : {}),
    ...(interruption ? { interruption } : {}),
  })
}

function currentSteps(
  { snapshot, showsEarlierDraft }: InternalOperation,
  phase: GenerationPhase,
  interruption?: GenerationInterruption,
): ProjectAssistantExecutionStep[] {
  const config = CONFIGS.get(snapshot.projectId)
  const own = showsEarlierDraft ? { ...snapshot, progress: undefined } : snapshot
  return operationSteps(own, config ? getCachedProject(config) : null, phase, interruption)
}

/**
 * Assistant streamed text is persisted from the provider-authored provisional
 * summary. Writes are coalesced so a token stream never becomes a database
 * write per token; the newest text is always remembered so the next event or
 * phase change publishes it.
 */
const ASSISTANT_TEXT_THROTTLE = new Map<string, { text: string; published: string; at: number }>()
const ASSISTANT_TEXT_MIN_INTERVAL_MS = 1_200
const GENERATION_STOPPED_MESSAGE = 'Generation stopped.'

function lastAssistantText(projectId: string, operationId: string): string {
  return ASSISTANT_TEXT_THROTTLE.get(`${projectId}:${operationId}`)?.text ?? ''
}

function clearAssistantText(projectId: string, operationId: string): void {
  ASSISTANT_TEXT_THROTTLE.delete(`${projectId}:${operationId}`)
}

function findEventConversationId(
  state: ProjectAssistantState,
  event: GenerationConversationEvent,
): string | null {
  const byMessage = state.conversations.find((conversation) =>
    conversation.messages.some((message) => message.id === event.id),
  )
  if (byMessage) return byMessage.id
  const byOperation = state.conversations.find((conversation) =>
    conversation.messages.some(
      (message) =>
        message.generation?.operationId === event.generation.operationId ||
        message.generationOperationId === event.generation.operationId,
    ),
  )
  if (byOperation) return byOperation.id
  return getActiveProjectAssistantConversation(state)?.id ?? null
}

function sameGenerationMetadata(
  existing: ProjectAssistantGenerationMetadata | undefined,
  incoming: ProjectAssistantGenerationMetadata,
): boolean {
  if (!existing) return false
  if (
    existing.kind !== incoming.kind ||
    existing.operationId !== incoming.operationId ||
    existing.target !== incoming.target ||
    existing.sourceRevision !== incoming.sourceRevision
  ) {
    return false
  }
  if (existing.kind === 'completion' && incoming.kind === 'completion') {
    return (
      existing.status === incoming.status &&
      existing.projectId === incoming.projectId &&
      existing.artifactRevision === incoming.artifactRevision &&
      JSON.stringify(existing.steps ?? []) === JSON.stringify(incoming.steps ?? [])
    )
  }
  if (existing.kind === 'artifact' && incoming.kind === 'artifact') {
    return (
      existing.projectId === incoming.projectId &&
      existing.artifactRevision === incoming.artifactRevision
    )
  }
  return true
}

function sameGenerationEvent(
  existing: ProjectAssistantMessage,
  incoming: GenerationConversationEvent,
): boolean {
  if (
    existing.role !== incoming.role ||
    existing.content !== incoming.content ||
    existing.target !== incoming.generation.target
  ) {
    return false
  }
  return sameGenerationMetadata(existing.generation, incoming.generation)
}

function appendAssistantEvents(
  config: ResolvedGenerationProjectConfig,
  events: readonly GenerationConversationEvent[],
): Promise<void> {
  if (events.length === 0) return Promise.resolve()
  return runAssistantPersistence(config.projectId, async () => {
    try {
      await writeAssistantEvents(config, events, await resolveLatestProject(config))
    } catch (error) {
      // Generation progress must not fail because a conversation write failed.
      if (errorCode(error) !== 'stale') return
      // The open copy was behind. The events still apply to the saved one.
      try {
        const saved = await config.projectService.getProject({
          ownerId: config.ownerId,
          projectId: config.projectId,
        })
        if (saved) applyProjectUpdate(config, saved)
        await writeAssistantEvents(config, events, saved)
      } catch {
        // The workspace still shows the operation; only its message is missing.
      }
    }
  })
}

async function writeAssistantEvents(
  config: ResolvedGenerationProjectConfig,
  events: readonly GenerationConversationEvent[],
  latest: ProjectRecord | null,
): Promise<void> {
  if (!latest) return
  const projectId = latest.id
  const migrated =
    latest.projectAssistantState ??
    migrateProjectAssistantConversations(
      projectId,
      {
        prd: latest.prdWorkspaceState?.conversations ?? [],
        ac: latest.acWorkspaceState?.conversations ?? [],
        tasks: latest.taskWorkspaceState?.conversations ?? [],
        activeConversationIds: {
          prd: latest.prdWorkspaceState?.activeConversationId,
          ac: latest.acWorkspaceState?.activeConversationId,
          tasks: latest.taskWorkspaceState?.activeConversationId ?? undefined,
        },
      },
      events[0]!.generation.target,
    )

  let state: ProjectAssistantState = migrated
  if (!getActiveProjectAssistantConversation(state)) {
    state = createProjectAssistantConversation(state, events[0]!.generation.target)
  }
  let nextState = state
  const timestamp = nowIso()
  for (const event of events) {
    const conversationId = findEventConversationId(nextState, event)
    if (!conversationId) return
    const conversation = nextState.conversations.find((item) => item.id === conversationId)
    if (!conversation) return
    const existing = conversation.messages.find((message) => message.id === event.id)
    if (existing && sameGenerationEvent(existing, event)) continue
    nextState = upsertProjectAssistantMessage(
      nextState,
      conversationId,
      existing
        ? {
            ...existing,
            content: event.content,
            createdAt: timestamp,
            target: event.generation.target,
            generation: event.generation,
          }
        : {
            id: event.id,
            role: event.role,
            content: event.content,
            createdAt: timestamp,
            target: event.generation.target,
            generation: event.generation,
          },
    )
  }
  if (nextState === state) return
  const updated = await config.projectService.saveProjectAssistantState({
    ownerId: config.ownerId,
    projectId,
    expectedAssistantWriteRevision: latest.assistantWriteRevision ?? 0,
    projectAssistantState: nextState,
  })
  applyProjectUpdate(config, updated)
}

function buildStartConversationEvents(
  conversationId: string,
  operationId: string,
  target: GenerationTarget,
  projectId: string,
  sourceRevision: string | undefined,
  start: GenerationConversationStart,
): GenerationConversationEvent[] {
  const revision = sourceRevision ? { sourceRevision } : {}
  return [
    {
      id: `gen_${conversationId}_request`,
      role: 'user',
      content: start.instruction,
      generation: { kind: 'request', operationId, target, ...revision },
    },
    {
      id: generationAssistantMessageId(conversationId),
      role: 'assistant',
      content: start.preparation,
      generation: {
        kind: 'completion',
        operationId,
        target,
        projectId,
        status: 'thinking',
        steps: generationSteps(target, 'preparing'),
        ...revision,
      },
    },
  ]
}

/** Builds the current state of the operation's single evolving response. */
function buildResponseEvent(
  internal: InternalOperation,
  args: {
    content: string
    status: 'thinking' | 'streaming' | 'error' | 'cancelled'
    phase: Exclude<GenerationPhase, 'complete'>
  },
): GenerationConversationEvent {
  const { operationId, target, projectId, sourceRevision } = internal.snapshot
  return {
    id: generationAssistantMessageId(internal.conversationId),
    role: 'assistant',
    content: args.content,
    generation: {
      kind: 'completion',
      operationId,
      target,
      projectId,
      status: args.status,
      steps: currentSteps(
        internal,
        args.phase,
        args.status === 'error' || args.status === 'cancelled' ? args.status : undefined,
      ),
      ...(sourceRevision ? { sourceRevision } : {}),
    },
  }
}

function buildCompletionConversationEvent(
  internal: InternalOperation,
  args: { content: string; artifactRevision: string },
): GenerationConversationEvent {
  const { operationId, target, projectId, sourceRevision } = internal.snapshot
  return {
    id: generationAssistantMessageId(internal.conversationId),
    role: 'assistant',
    content: args.content,
    generation: {
      kind: 'completion',
      operationId,
      target,
      projectId,
      status: 'complete',
      artifactRevision: args.artifactRevision,
      steps: currentSteps(internal, 'complete'),
      ...(sourceRevision ? { sourceRevision } : {}),
    },
  }
}

function mapFailureKind(code: unknown): GenerationFailureKind {
  if (code === 'insufficient-usage') return 'insufficient-usage'
  if (code === 'offline' || code === 'network-interrupted') return 'offline'
  if (code === 'not-applicable' || code === 'missing-prerequisites') return 'precondition'
  if (code === 'interrupted') return 'interrupted'
  if (code === 'stale' || code === 'conflict' || code === 'source-changed') return 'source-conflict'
  return 'generation'
}

function errorCanUpgrade(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'canUpgrade' in error &&
    error.canUpgrade === true
  )
}

function errorCode(error: unknown): unknown {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return error.code
  }
  return undefined
}

function phaseOf(internal: InternalOperation): ActiveGenerationStatus {
  return internal.snapshot.phase ?? 'preparing'
}

/** Current state of the response that belongs to a live operation. */
export interface LiveGenerationAnswer {
  status: 'thinking' | 'streaming' | 'complete' | 'error' | 'cancelled'
  steps: ProjectAssistantExecutionStep[]
  error?: string
  /** Present once the operation was interrupted. */
  interruption?: { failureKind?: GenerationFailureKind; canUpgrade?: boolean }
}

/**
 * Reads the response of a live operation directly from its state. The stored
 * message is written only when the phase changes, so counters neither wait for
 * a save nor cause one.
 */
export function getLiveGenerationAnswer(
  projectId: string,
  target: GenerationTarget,
  messageId: string,
): LiveGenerationAnswer | null {
  const internal = STATES.get(projectId)?.internals[target]
  if (!internal || generationAssistantMessageId(internal.conversationId) !== messageId) return null
  const { snapshot, answer: previous } = internal
  if (previous?.snapshot === snapshot) return previous.value
  const next = readGenerationAnswer(internal)
  const value =
    previous && JSON.stringify(previous.value) === JSON.stringify(next) ? previous.value : next
  internal.answer = { snapshot, value }
  return value
}

const DRAFT_NOT_SAVED = 'The draft so far is not saved.'

/** Whether an ended operation left something readable in the workspace. */
function hasDraft(progress: GenerationProgress | undefined): boolean {
  const units = draftUnits(progress)
  if (units) return units.ready > 0
  return Boolean(
    progress?.prd?.provisional?.sections.length || progress?.ac?.result.criteria.length,
  )
}

function readGenerationAnswer(internal: InternalOperation): LiveGenerationAnswer {
  const { status, error, failureKind, canUpgrade, progress } = internal.snapshot
  if (status === 'completed') {
    return { status: 'complete', steps: currentSteps(internal, 'complete') }
  }
  const phase = phaseOf(internal)
  if (status === 'failed' || status === 'cancelled') {
    const interruption = status === 'failed' ? 'error' : 'cancelled'
    return {
      status: interruption,
      steps: currentSteps(internal, phase, interruption),
      ...(error ? { error: hasDraft(progress) ? `${error} ${DRAFT_NOT_SAVED}` : error } : {}),
      interruption: {
        ...(failureKind ? { failureKind } : {}),
        ...(canUpgrade ? { canUpgrade } : {}),
      },
    }
  }
  return {
    status: status === 'preparing' ? 'thinking' : 'streaming',
    steps: currentSteps(internal, phase),
  }
}

function publishActivePhase(
  config: ResolvedGenerationProjectConfig,
  internal: InternalOperation,
): void {
  if (!internal.startConversation) return
  const { projectId, operationId } = internal.snapshot
  const text = lastAssistantText(projectId, operationId)
  const phase = phaseOf(internal)
  void appendAssistantEvents(config, [
    buildResponseEvent(internal, {
      content: text,
      status: phase === 'preparing' ? 'thinking' : 'streaming',
      phase,
    }),
  ])
}

/**
 * Applies a progress snapshot to the live operation and, for Spec, publishes
 * the provider-authored summary into the single evolving assistant message.
 */
function applyProgress(
  projectId: string,
  target: GenerationTarget,
  operationId: string,
  progress: GenerationProgress,
): void {
  const config = CONFIGS.get(projectId)
  const current = getState(projectId).internals[target]
  if (!config || !current || current.snapshot.operationId !== operationId) return
  // Polling repeats the last snapshot while the provider is quiet. Subscribers
  // are only notified when the received content actually changed.
  if (progress.design) {
    const previous = current.snapshot.progress?.design?.provisional
    const provisional = reconcileDesignProvisional(previous, progress.design.provisional)
    if (provisional !== previous) {
      updateOperation(projectId, target, { progress: { design: { provisional } } })
    }
  } else if (progress.tasks) {
    const previous = current.snapshot.progress?.tasks?.provisional
    const provisional = reconcileBuildProvisional(previous, progress.tasks.provisional)
    if (provisional !== previous) {
      updateOperation(projectId, target, { progress: { tasks: { provisional } } })
    }
  } else if (JSON.stringify(current.snapshot.progress) !== JSON.stringify(progress)) {
    updateOperation(projectId, target, { progress })
  }
  const summary = progress.prd?.provisional?.summary?.trim() ?? ''
  if (!summary) return
  const key = `${projectId}:${operationId}`
  const previous = ASSISTANT_TEXT_THROTTLE.get(key)
  if (previous?.published === summary) return
  const now = Date.now()
  if (previous && now - previous.at < ASSISTANT_TEXT_MIN_INTERVAL_MS) {
    ASSISTANT_TEXT_THROTTLE.set(key, { ...previous, text: summary })
    return
  }
  ASSISTANT_TEXT_THROTTLE.set(key, { text: summary, published: summary, at: now })
  void appendAssistantEvents(config, [
    buildResponseEvent(current, { content: summary, status: 'streaming', phase: 'generating' }),
  ])
}

function requestServerCancellation(execution: GenerationExecution): void {
  if (!execution.serverOperationId || execution.serverCancelSent) return
  execution.serverCancelSent = true
  // Explicit user cancellation of durable work; a mere navigation abort never
  // reaches this path.
  void cancelAiOperationFn({ data: { operationId: execution.serverOperationId } }).catch(
    () => undefined,
  )
}

async function executeOperation(
  projectId: string,
  target: GenerationTarget,
  operationId: string,
): Promise<void> {
  const config = CONFIGS.get(projectId)
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!config || !internal || internal.snapshot.operationId !== operationId) return
  if (!isActiveGenerationStatus(internal.snapshot.status)) return

  const controller = new AbortController()
  internal.controller = controller
  const execution: GenerationExecution = {
    ...(internal.serverOperationId ? { serverOperationId: internal.serverOperationId } : {}),
    cancelRequested: false,
    serverCancelSent: false,
  }
  internal.execution = execution

  // Start conversation is idempotent per conversation id.
  if (internal.startConversation) {
    void appendAssistantEvents(
      config,
      buildStartConversationEvents(
        internal.conversationId,
        operationId,
        target,
        config.projectId,
        internal.snapshot.sourceRevision,
        internal.startConversation,
      ),
    )
  }

  const isCurrent = () =>
    !controller.signal.aborted &&
    state.internals[target] === internal &&
    internal.execution === execution

  /** Moves between the queued and executing phases, publishing real changes. */
  const setPhase = (
    status: 'preparing' | 'generating',
    server: Pick<GenerationTargetOperation, 'serverState' | 'attempt'> = {},
  ) => {
    if (!isCurrent()) return
    const { snapshot } = internal
    const changed = snapshot.status !== status
    const next = { ...snapshot, ...server }
    if (!changed && next.serverState === snapshot.serverState && next.attempt === snapshot.attempt)
      return
    updateOperation(projectId, target, { status, ...server })
    if (changed) publishActivePhase(config, internal)
  }

  const onServerOperation: ServerOperationListener = ({ id, waiting, attempt }) => {
    execution.serverOperationId = id
    if (execution.cancelRequested) {
      // Stopped while the server was still registering the operation.
      requestServerCancellation(execution)
    }
    if (internal.execution === execution) internal.serverOperationId = id
    // A started operation never returns to the queue; polling only repeats that
    // it is registered before it has read the first status.
    if (waiting && internal.snapshot.serverState === 'running') return
    setPhase(waiting ? 'preparing' : 'generating', {
      serverState: waiting ? 'queued' : 'running',
      ...(attempt ? { attempt } : {}),
    })
  }

  const reportProgress = (progress: GenerationProgress) => {
    if (!isCurrent()) return
    delete internal.showsEarlierDraft
    setPhase('generating')
    applyProgress(projectId, target, operationId, progress)
  }

  const publishInterruption = (
    message: string,
    status: 'error' | 'cancelled',
    phase = phaseOf(internal),
  ) => {
    clearAssistantText(projectId, operationId)
    if (!internal.startConversation) return
    void appendAssistantEvents(config, [
      buildResponseEvent(internal, { content: message, status, phase }),
    ])
  }

  try {
    // A recovered operation that is already executing continues where it is.
    if (internal.snapshot.serverState !== 'running') {
      updateOperation(projectId, target, NEW_ATTEMPT)
    }

    let result: unknown
    if (internal.pendingResult !== undefined) {
      result = internal.pendingResult
    } else {
      if (!internal.retry) throw new Error('Generation request is unavailable.')
      result = await internal.retry(
        operationId,
        controller.signal,
        reportProgress,
        onServerOperation,
      )
    }
    if (isDurableHandle(result)) {
      internal.serverOperationId = result.operationId
    }

    if (!isCurrent()) return

    updateOperation(projectId, target, { status: 'saving' })
    publishActivePhase(config, internal)
    if (!internal.saveResult) throw new Error('Generation could not be saved.')

    let committedProject: ProjectRecord
    try {
      committedProject = await internal.saveResult(result, operationId)
    } catch (saveError) {
      if (controller.signal.aborted) return
      internal.pendingResult = result
      // A stale canonical source is not a save failure: retrying the save
      // cannot succeed until the user reviews the changed planning stage.
      const saveCode = errorCode(saveError)
      const sourceConflict = saveCode === 'stale' || saveCode === 'source-changed'
      const message = sourceConflict
        ? saveError instanceof Error && saveError.message
          ? saveError.message
          : 'The project scope changed before the Spec could be saved. Review Scope and try again.'
        : saveError instanceof Error && saveError.message
          ? `${saveError.message} Retry save.`
          : 'The generated result could not be saved. Retry save.'
      updateOperation(projectId, target, {
        status: 'failed',
        failureKind: sourceConflict ? 'source-conflict' : 'save-failed',
        error: message,
      })
      publishInterruption(message, 'error', 'saving')
      return
    }

    // A stop that raced with a successful save does not undo the save: the
    // artifact is committed, so the operation is reported as completed.
    if (state.internals[target] !== internal) return
    internal.pendingResult = undefined
    const completion =
      internal.conversationContext && committedProject
        ? buildGenerationCompletion(internal.conversationContext, committedProject)
        : null
    if (!completion || !resolveCommittedArtifactRevision(committedProject, target)) {
      const message = 'The generated result could not be saved. Retry save.'
      updateOperation(projectId, target, {
        status: 'failed',
        failureKind: 'save-failed',
        error: message,
      })
      publishInterruption(message, 'error', 'saving')
      return
    }
    clearAssistantText(projectId, operationId)
    updateOperation(projectId, target, {
      status: 'completed',
      failureKind: undefined,
      error: undefined,
    })
    if (!internal.completedAssistant) {
      internal.completedAssistant = true
      await appendAssistantEvents(config, [buildCompletionConversationEvent(internal, completion)])
    }
  } catch (caught) {
    // An aborted attempt was already settled by whoever aborted it.
    if (!isCurrent()) return
    const code = errorCode(caught)
    const phase = phaseOf(internal)
    if (code === 'cancelled') {
      updateOperation(projectId, target, {
        status: 'cancelled',
        failureKind: undefined,
        error: GENERATION_STOPPED_MESSAGE,
        ...settledProgress(internal),
      })
      publishInterruption(GENERATION_STOPPED_MESSAGE, 'cancelled', phase)
      return
    }
    const failureKind = mapFailureKind(code)
    const reported =
      caught instanceof Error && caught.message ? caught.message : "Couldn't complete generation."
    const message = partialInterruptionMessage(internal, failureKind, reported)
    updateOperation(projectId, target, {
      status: 'failed',
      failureKind,
      canUpgrade: errorCanUpgrade(caught),
      error: message,
      ...settledProgress(internal),
    })
    publishInterruption(message, 'error', phase)
  } finally {
    if (internal.controller === controller) {
      internal.controller = undefined
    }
  }
}

export interface StartGenerationResult {
  ok: boolean
  error?: string
  alreadyRunning?: boolean
}

function beginOperation(
  projectId: string,
  args: {
    target: GenerationTarget
    jobIdPrefix: string
    conversationContext: GenerationConversationContext
    startConversation?: GenerationConversationStart
    sourceRevision?: string
    progress?: GenerationProgress
    /** Present when this attempt replaces a failed or cancelled one. */
    continuation?: GenerationContinuation
    retry: GenerationExecutor
    saveResult: (result: unknown, operationId: string) => Promise<ProjectRecord>
    restart?: GenerationRestart
  },
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) {
    return { ok: false, error: 'Generation is not ready for this project yet.' }
  }
  const state = getState(projectId)
  const existing = state.internals[args.target]
  if (existing && isActiveGenerationStatus(existing.snapshot.status)) {
    return { ok: true, alreadyRunning: true }
  }
  if (existing && existing.snapshot.status === 'completed') {
    return { ok: false, error: 'This artifact has already been generated.' }
  }

  if (!args.continuation?.unitRetry) {
    // A new generation replaces the draft these changes were made on.
    if (args.target === 'design') clearDesignDraftChanges(projectId)
    if (args.target === 'tasks') clearBuildDraftChanges(projectId)
  }

  const operationId = createId(args.jobIdPrefix)
  const timestamp = nowIso()
  const snapshot: GenerationTargetOperation = {
    projectId,
    target: args.target,
    operationId,
    status: 'preparing',
    sourceRevision: args.sourceRevision,
    progress: args.continuation?.progress ?? args.progress,
    startedAt: timestamp,
    updatedAt: timestamp,
  }
  const internal: InternalOperation = {
    snapshot,
    conversationContext: args.conversationContext,
    startConversation:
      args.startConversation ?? buildGenerationStartMessages(args.conversationContext),
    conversationId: args.continuation?.conversationId ?? operationId,
    retry: args.retry,
    saveResult: args.saveResult,
    ...(args.restart ? { restart: args.restart } : {}),
    ...(args.continuation?.unitRetry ? { unitRetry: args.continuation.unitRetry } : {}),
    ...(args.continuation?.progress?.prd || args.continuation?.progress?.ac
      ? { showsEarlierDraft: true }
      : {}),
  }
  setNewOperation(projectId, internal)
  void executeOperation(projectId, args.target, operationId)
  return { ok: true }
}

const CANCELLATION_SETTLE_ATTEMPTS = 20
const CANCELLATION_SETTLE_INTERVAL_MS = 500

/**
 * Reads an operation, giving a cancellation in progress time to settle. The
 * server reuses a nonterminal operation for the same source, so restarting
 * before it is terminal would rejoin the generation that is being stopped.
 */
async function readSettledOperation(operationId: string): Promise<AiOperationPublicRecord | null> {
  for (let attempt = 1; ; attempt += 1) {
    const status = await getAiOperationStatusFn({ data: { operationId } }).catch(() => null)
    const operation = status && status.ok ? status.operation : null
    if (operation?.status !== 'cancellation_requested' || attempt >= CANCELLATION_SETTLE_ATTEMPTS) {
      return operation
    }
    await new Promise((resolve) => setTimeout(resolve, CANCELLATION_SETTLE_INTERVAL_MS))
  }
}

/**
 * Decides what a new Design or Build attempt has to generate. The ready parts of
 * the last retained draft are kept; without one, or when nothing is missing,
 * everything is generated again. Null when parts were requested that cannot be
 * generated on their own.
 */
function planUnitRetry(
  internal: InternalOperation,
  operation: AiOperationPublicRecord | null,
  unitIds: readonly string[] | undefined,
): Pick<GenerationContinuation, 'progress' | 'unitRetry'> | null {
  const retained = draftUnits(operation && progressFromOperation(operation))
  const draftOperationId = retained ? operation?.id : internal.unitRetry?.operationId
  const units = retained ?? draftUnits(internal.snapshot.progress)
  // A Build plan always covers the confirmed Scope, so one that never produced
  // anything simply starts again. A Design would be planned from scratch.
  const nothingToKeep = internal.snapshot.target === 'tasks' && units?.ready === 0
  if (!draftOperationId || !units) return unitIds && !nothingToKeep ? null : {}
  const requested = unitIds
    ? units.unfinished.filter((id) => unitIds.includes(id))
    : units.unfinished
  if (requested.length === 0) return unitIds ? null : {}
  return {
    progress: units.queue(requested),
    unitRetry: { operationId: draftOperationId, unitIds: requested },
  }
}

/** Plans the tasks of one unfinished feature again and leaves the others alone. */
export function retryBuildFeature(
  projectId: string,
  featureId: string,
): Promise<StartGenerationResult> {
  return retryGeneration(projectId, 'tasks', [featureId])
}

/** Generates one frame of an unfinished design again and leaves the others alone. */
export function retryDesignFrame(
  projectId: string,
  frameId: string,
): Promise<StartGenerationResult> {
  return retryGeneration(projectId, 'design', [frameId])
}

/**
 * Retries the correct responsibility for the current operation state:
 * - acceptance retry when a result was generated but not saved;
 * - status retry when the durable operation is still queued/running or already
 *   succeeded server-side;
 * - a fresh generation when the durable operation reached a terminal failure.
 *
 * It never restarts a provider request merely because one status request
 * failed.
 */
export async function retryGeneration(
  projectId: string,
  target: GenerationTarget,
  /** Limits the new attempt to these unfinished Design frames or Build features. */
  unitIds?: readonly string[],
): Promise<StartGenerationResult> {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return { ok: false, error: 'Nothing to retry.' }
  if (isActiveGenerationStatus(internal.snapshot.status)) return { ok: true, alreadyRunning: true }
  if (internal.snapshot.status === 'completed') {
    return { ok: false, error: 'This artifact has already been generated.' }
  }

  const resume = (): StartGenerationResult => {
    updateOperation(projectId, target, NEW_ATTEMPT)
    void executeOperation(projectId, target, internal.snapshot.operationId)
    return { ok: true }
  }

  // The provider already produced a result; only saving it failed.
  if (internal.pendingResult !== undefined) {
    return resume()
  }

  if (internal.serverOperationId || internal.unitRetry) {
    const { snapshot } = internal
    const previous = {
      status: snapshot.status,
      error: snapshot.error,
      failureKind: snapshot.failureKind,
      canUpgrade: snapshot.canUpgrade,
      progress: snapshot.progress,
    }
    const draft = draftUnits(snapshot.progress)
    updateOperation(projectId, target, {
      ...NEW_ATTEMPT,
      ...(draft ? { progress: draft.queue(unitIds ?? draft.unfinished) } : {}),
    })
    const operation = internal.serverOperationId
      ? await readSettledOperation(internal.serverOperationId)
      : null
    // Stopped, replaced or signed out while the status was being read.
    if (state.internals[target] !== internal || internal.snapshot.status !== 'preparing') {
      return { ok: false, error: 'Generation was stopped.' }
    }
    if (operation?.status === 'cancellation_requested') {
      updateOperation(projectId, target, previous)
      return { ok: false, error: 'The previous generation is still stopping. Try again shortly.' }
    }
    if (operation && (operation.status === 'queued' || operation.status === 'running')) {
      return resume()
    }
    if (operation && operation.status === 'succeeded') {
      // Acceptance retry: the stored result is authoritative, no new provider call.
      internal.pendingResult = {
        mode: 'durable',
        operationId: operation.id,
        projectId,
        target,
      } satisfies DurableGenerationHandle
      return resume()
    }
    const unitRetry = planUnitRetry(internal, operation, unitIds)
    // Without its status the server draft of this attempt is unknown. Starting
    // over would regenerate parts that are already finished.
    const draftUnknown = Boolean(internal.serverOperationId && !operation && draft)
    if (draftUnknown || !unitRetry) {
      const error = draftUnknown
        ? "Couldn't reach the server. Check your connection and try again."
        : `This ${target === 'tasks' ? 'feature' : 'frame'} can no longer be retried on its own.`
      updateOperation(projectId, target, {
        ...previous,
        error,
        ...(draftUnknown ? { failureKind: 'offline' } : {}),
      })
      return { ok: false, error }
    }
    // Terminal failure/interruption or unavailable status: a new generation is
    // the only correct action. Historical attempt counters are never reset.
    const restart = internal.restart ?? buildRecoveredRestart(projectId, target)
    if (restart) {
      delete state.internals[target]
      const restarted = restart({
        conversationId: internal.conversationId,
        ...((target === 'prd' || target === 'ac') && internal.snapshot.progress
          ? { progress: internal.snapshot.progress }
          : {}),
        ...unitRetry,
      })
      if (!restarted.ok) {
        // Nothing replaced the previous attempt, so its draft stays readable.
        state.internals[target] = internal
        updateOperation(projectId, target, {
          ...previous,
          error: restarted.error ?? previous.error,
        })
      }
      return restarted
    }
    updateOperation(projectId, target, previous)
    return {
      ok: false,
      error: 'Could not retrieve generation status. Open the workspace and start generation again.',
    }
  }

  const draft = draftUnits(internal.snapshot.progress)
  if (draft) {
    updateOperation(projectId, target, { progress: draft.queue(draft.unfinished) })
  }
  return resume()
}

/**
 * Reconstructs a fresh generation for recovered operations that no longer have
 * a live start closure. Uses only the current canonical project state.
 */
function buildRecoveredRestart(
  projectId: string,
  target: GenerationTarget,
): GenerationRestart | undefined {
  const config = CONFIGS.get(projectId)
  const project = config ? getCachedProject(config) : null
  if (!project) return undefined
  if (target === 'prd') {
    const canvasState = project.featureCanvasState
    if (!canvasState) return undefined
    return (continuation) => startSpecGeneration(projectId, { project, canvasState, continuation })
  }
  const prdWorkspaceState = project.prdWorkspaceState
  if (!prdWorkspaceState) return undefined
  if (target === 'ac') {
    return (continuation) =>
      startAcGeneration(projectId, { project, prdWorkspaceState, continuation })
  }
  const acWorkspaceState = project.acWorkspaceState
  if (!acWorkspaceState) return undefined
  if (target === 'design') {
    return (continuation) =>
      startDesignGeneration(projectId, {
        project,
        document: prdWorkspaceState.document,
        acWorkspace: acWorkspaceState,
        continuation,
      })
  }
  return (continuation) =>
    startTaskGeneration(projectId, {
      project,
      workspace: acWorkspaceState,
      document: prdWorkspaceState.document,
      continuation,
    })
}

/**
 * Stops an active generation. The local consumer stops immediately and keeps
 * the draft it already received; the durable server operation is asked to
 * cancel, which aborts the provider request inside the worker.
 */
export function cancelGeneration(projectId: string, target: GenerationTarget): void {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return
  if (!isActiveGenerationStatus(internal.snapshot.status)) return
  const phase = phaseOf(internal)
  if (internal.execution) {
    internal.execution.cancelRequested = true
    requestServerCancellation(internal.execution)
  }
  internal.controller?.abort()
  updateOperation(projectId, target, {
    status: 'cancelled',
    failureKind: undefined,
    error: GENERATION_STOPPED_MESSAGE,
    ...settledProgress(internal),
  })
  clearAssistantText(projectId, internal.snapshot.operationId)
  const config = CONFIGS.get(projectId)
  if (config && internal.startConversation) {
    void appendAssistantEvents(config, [
      buildResponseEvent(internal, {
        content: GENERATION_STOPPED_MESSAGE,
        status: 'cancelled',
        phase,
      }),
    ])
  }
}

export function dismissGeneration(projectId: string, target: GenerationTarget): void {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return
  if (isActiveGenerationStatus(internal.snapshot.status)) return
  clearOperation(projectId, target)
}

const RECOVERY_IN_FLIGHT = new Map<string, Promise<unknown>>()

function draftStorageKey(prefix: string, projectId: string): string {
  const ownerId = CONFIGS.get(projectId)?.ownerId ?? 'anonymous'
  return `${prefix}${ownerId}:${projectId}`
}

function designDraftStorageKey(projectId: string): string {
  return draftStorageKey(DESIGN_DRAFT_STORAGE_PREFIX, projectId)
}

function buildDraftStorageKey(projectId: string): string {
  return draftStorageKey(BUILD_DRAFT_STORAGE_PREFIX, projectId)
}

function restoreDesignDraftChanges(projectId: string): void {
  if (!storageAvailable()) return
  try {
    const raw = window.sessionStorage.getItem(designDraftStorageKey(projectId))
    if (!raw) return
    const parsed = DesignDraftChangesSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) return
    // Stored content is as untrusted as generated content.
    const edits = parsed.data.edits.filter((edit) => validateDesignScreenHtml(edit.html).ok)
    getState(projectId).designDraft = { changes: { ...parsed.data, edits }, applied: false }
  } catch {
    // Unreadable storage holds no recoverable changes.
  }
}

function clearDesignDraftChanges(projectId: string): void {
  delete getState(projectId).designDraft
  if (storageAvailable()) window.sessionStorage.removeItem(designDraftStorageKey(projectId))
}

/** Keeps the changes in memory and in the tab's storage; false if they would not survive a reload. */
function storeDesignDraftChanges(projectId: string, changes: DesignDraftChanges): boolean {
  if (!storageAvailable()) return false
  try {
    window.sessionStorage.setItem(designDraftStorageKey(projectId), JSON.stringify(changes))
  } catch {
    return false
  }
  getState(projectId).designDraft = { changes, applied: false }
  emit(projectId)
  return true
}

export function getDesignDraftChanges(projectId: string): DesignDraftChanges | undefined {
  return getState(projectId).designDraft?.changes
}

/** Stores frame positions, devices and the canvas view of a design that is not accepted yet. */
export function saveDesignDraftLayout(projectId: string, patch: DesignDraftLayoutPatch): void {
  const draft = getState(projectId).designDraft
  if (draft?.applied) return
  storeDesignDraftChanges(
    projectId,
    mergeDraftLayout(draft?.changes ?? EMPTY_DESIGN_DRAFT_CHANGES, patch),
  )
}

/** Stores an edit of a finished frame while the rest of its design is generated. */
export function saveDesignDraftContent(
  projectId: string,
  patches: readonly { id: string; html: string }[],
): { ok: true } | { ok: false; error: string } {
  const state = getState(projectId)
  const generated = state.internals.design?.snapshot.progress?.design?.provisional.screens ?? []
  if (state.designDraft?.applied) {
    return { ok: false, error: 'The design was just saved. Try this change again.' }
  }
  if (patches.some((patch) => !generated.some((screen) => screen.id === patch.id))) {
    return { ok: false, error: 'This frame is not ready to be edited yet.' }
  }
  for (const patch of patches) {
    const validation = validateDesignScreenHtml(patch.html)
    if (!validation.ok) return { ok: false, error: validation.error }
  }
  const changes = mergeDraftEdits(
    state.designDraft?.changes ?? EMPTY_DESIGN_DRAFT_CHANGES,
    generated,
    patches,
  )
  return storeDesignDraftChanges(projectId, changes)
    ? { ok: true }
    : { ok: false, error: "This change couldn't be stored in the browser." }
}

/**
 * Moves the draft changes into the accepted Design through its ordinary layout
 * and content writes, so the generated version stays in the history. An edit is
 * applied only to the content it was made on.
 */
async function commitDesignDraftChanges(
  config: ResolvedGenerationProjectConfig,
  accepted: ProjectRecord,
): Promise<ProjectRecord> {
  const { ownerId, projectId, projectService } = config
  const state = getState(projectId)
  let project = accepted
  const written = new Map<string, string>()
  for (;;) {
    const draft = state.designDraft
    if (!draft || draft.applied || !project.designGenerationResult) return project
    const { changes } = draft
    try {
      const ids = new Set(project.designGenerationResult.screens.map((screen) => screen.id))
      const frames = Object.entries(changes.frames).filter(([id]) => ids.has(id))
      if (frames.length > 0 || changes.canvasState) {
        project = await projectService.updateDesignLayout({
          ownerId,
          projectId,
          screens: frames.map(([id, layout]) => ({ id, ...layout })),
          ...(changes.canvasState ? { canvasState: changes.canvasState } : {}),
          ...(project.designLayoutRevision !== undefined
            ? { expectedLayoutRevision: project.designLayoutRevision }
            : {}),
        })
      }
      const artifact = project.designGenerationResult
      if (!artifact) return project
      const edits = [
        ...resolveDraftEdits(changes, artifact.screens),
        // Edited again while the previous edit of the same frame was written.
        ...changes.edits.flatMap((edit) => {
          const previous = written.get(edit.screenId)
          return previous !== undefined && previous !== edit.html
            ? [{ id: edit.screenId, html: edit.html }]
            : []
        }),
      ]
      if (edits.length > 0) {
        project = await projectService.updateDesignContent({
          ownerId,
          projectId,
          baseVersionId: artifact.versionId,
          screens: edits,
          title: 'Edits made during generation',
          source: 'manual',
          ...(project.designWriteRevision !== undefined
            ? { expectedWriteRevision: project.designWriteRevision }
            : {}),
        })
        for (const edit of edits) written.set(edit.id, edit.html)
      }
    } catch (cause) {
      throw new Error("The design was saved, but your changes to it weren't.", { cause })
    }
    if (state.designDraft === draft) {
      state.designDraft = { changes, applied: true }
      if (storageAvailable()) window.sessionStorage.removeItem(designDraftStorageKey(projectId))
      return project
    }
  }
}

/** Finishes changes whose page closed between acceptance and their write. */
async function recoverDesignDraftChanges(
  config: ResolvedGenerationProjectConfig,
  project: ProjectRecord,
): Promise<void> {
  const state = getState(project.id)
  if (!project.designGenerationResult || state.internals.design) return
  if (!state.designDraft || state.designDraft.applied) return
  try {
    applyProjectUpdate(config, await commitDesignDraftChanges(config, project))
  } catch {
    // The changes stay stored and are tried again when the project is reopened.
  }
}

function restoreBuildDraftChanges(projectId: string): void {
  if (!storageAvailable()) return
  try {
    const raw = window.sessionStorage.getItem(buildDraftStorageKey(projectId))
    const parsed = raw ? BuildDraftChangesSchema.safeParse(JSON.parse(raw)) : null
    if (parsed?.success) {
      getState(projectId).buildDraft = { changes: parsed.data, applied: false }
    }
  } catch {
    // Unreadable storage holds no recoverable changes.
  }
}

function clearBuildDraftChanges(projectId: string): void {
  delete getState(projectId).buildDraft
  if (storageAvailable()) window.sessionStorage.removeItem(buildDraftStorageKey(projectId))
}

/** Changes of a plan that is not accepted yet; undefined once they are part of it. */
export function getBuildDraftChanges(projectId: string): BuildDraftChanges | undefined {
  const draft = getState(projectId).buildDraft
  return draft?.applied ? undefined : draft?.changes
}

/**
 * Stores task states and the view of a Build plan that is not accepted yet.
 * Returns false when the draft is already part of the plan and takes no more.
 */
export function saveBuildDraftChanges(projectId: string, changes: BuildDraftChanges): boolean {
  const state = getState(projectId)
  if (state.buildDraft?.applied) return false
  state.buildDraft = { changes, applied: false }
  if (!storageAvailable()) return true
  try {
    window.sessionStorage.setItem(buildDraftStorageKey(projectId), JSON.stringify(changes))
  } catch {
    // The changes still reach the plan from memory; only a reload would lose them.
  }
  return true
}

/**
 * Moves the draft changes into the accepted plan through its ordinary progress
 * and layout writes. A change made while they are written is written as well.
 */
async function commitBuildDraftChanges(
  config: ResolvedGenerationProjectConfig,
  accepted: ProjectRecord,
): Promise<ProjectRecord> {
  const { ownerId, projectId, projectService } = config
  const state = getState(projectId)
  let project = accepted
  const written = new Set<string>()
  for (;;) {
    const draft = state.buildDraft
    const workspace = project.taskWorkspaceState
    if (!draft || draft.applied || !workspace) return project
    const { changes } = draft
    try {
      const reverted = workspace.tasks
        .filter((task) => written.has(task.id) && !changes.statuses[task.id])
        .map((task) => ({ taskId: task.id, status: 'To do' as const }))
      for (const { taskId, status } of [
        ...listDraftStatusChanges(changes, workspace.tasks),
        ...reverted,
      ]) {
        project = await projectService.mutateBuildProgress({
          ownerId,
          projectId,
          mutation: {
            kind: 'set-status',
            projectId,
            taskId,
            status,
            // The user already confirmed unfinished prerequisites on the draft.
            acknowledgeWarning: true,
            expectedProgressWriteRevision: project.taskWorkspaceState?.progressWriteRevision ?? 0,
          },
        })
        written.add(taskId)
      }
      const { activeView, selectedTaskId, viewport } = changes
      const selectionExists =
        selectedTaskId === null || workspace.tasks.some((task) => task.id === selectedTaskId)
      if (activeView || viewport || selectedTaskId !== undefined) {
        project = await projectService.saveBuildLayout({
          ownerId,
          projectId,
          ...(activeView ? { activeView } : {}),
          ...(viewport ? { viewport, viewportInitialized: true } : {}),
          ...(selectedTaskId !== undefined && selectionExists ? { selectedTaskId } : {}),
          expectedLayoutRevision: project.taskWorkspaceState?.layoutRevision ?? 0,
        })
      }
    } catch (cause) {
      throw new Error("The build plan was saved, but your changes to it weren't.", { cause })
    }
    if (state.buildDraft === draft) {
      state.buildDraft = { changes, applied: true }
      if (storageAvailable()) window.sessionStorage.removeItem(buildDraftStorageKey(projectId))
      return project
    }
  }
}

/** Finishes changes whose page closed between acceptance and their write. */
async function recoverBuildDraftChanges(
  config: ResolvedGenerationProjectConfig,
  project: ProjectRecord,
): Promise<void> {
  const state = getState(project.id)
  if (!project.taskWorkspaceState || state.internals.tasks) return
  if (!state.buildDraft || state.buildDraft.applied) return
  try {
    applyProjectUpdate(config, await commitBuildDraftChanges(config, project))
  } catch {
    // The changes stay stored and are tried again when the project is reopened.
  }
}

function durableAcceptFor(
  target: 'prd' | 'ac' | 'design' | 'tasks',
  projectId: string,
  config: ResolvedGenerationProjectConfig,
): (result: unknown) => Promise<ProjectRecord> {
  return async (result) => {
    if (!isDurableHandle(result)) throw new Error('Generation result is unavailable.')
    if (target === 'prd') {
      const latest = await resolveLatestProject(config)
      if (latest?.prdWorkspaceState) return latest
      const accepted = await config.projectService.acceptSpecGeneration({
        ownerId: config.ownerId,
        projectId,
        operationId: result.operationId,
      })
      applyProjectUpdate(config, accepted)
      return accepted
    }
    if (target === 'design') {
      const latest = await resolveLatestProject(config)
      const accepted = latest?.designGenerationResult
        ? latest
        : await config.projectService.acceptDesignGeneration({
            ownerId: config.ownerId,
            projectId,
            operationId: result.operationId,
          })
      const project = await commitDesignDraftChanges(config, accepted)
      applyProjectUpdate(config, project)
      return project
    }
    if (target === 'tasks') {
      const latest = await resolveLatestProject(config)
      const accepted = latest?.taskWorkspaceState
        ? latest
        : await config.projectService.acceptBuildGeneration({
            ownerId: config.ownerId,
            projectId,
            operationId: result.operationId,
          })
      const project = await commitBuildDraftChanges(config, accepted)
      applyProjectUpdate(config, project)
      return project
    }
    const latest = await resolveLatestProject(config)
    if (latest?.acWorkspaceState) return latest
    const accepted = await config.projectService.acceptAcGeneration({
      ownerId: config.ownerId,
      projectId,
      operationId: result.operationId,
    })
    applyProjectUpdate(config, accepted)
    return accepted
  }
}

function durableRetryFor(
  operationId: string,
  projectId: string,
  target: 'prd' | 'ac' | 'design' | 'tasks',
): GenerationExecutor {
  return async (_operationId, signal, reportProgress, onServerOperation) => {
    const reportDraft = (operation: AiOperationPublicRecord) => {
      const mappedProgress = progressFromOperation(operation)
      if (mappedProgress) reportProgress(mappedProgress)
    }
    const state = await waitForDurableOperation({
      operationId,
      signal,
      ...(target === 'prd' || target === 'ac'
        ? { intervalMs: DOCUMENT_GENERATION_POLL_INTERVAL_MS }
        : {}),
      onServerOperation,
      onPending: reportDraft,
    })
    if (state.kind === 'failed') {
      reportDraft(state.operation)
      // A stopped run reads the same after a reload as it did when it was stopped.
      const error = new Error(
        state.operation.status === 'cancelled'
          ? GENERATION_STOPPED_MESSAGE
          : (state.operation.errorMessage ?? 'Generation failed. Please try again.'),
      ) as Error & { code?: string }
      if (state.operation.errorCode) {
        error.code = state.operation.errorCode
      }
      throw error
    }
    return { mode: 'durable', operationId, projectId, target }
  }
}

/** Hierarchy of a Build operation that has not reported anything yet. */
function queuedProgress(
  project: ProjectRecord,
  target: GenerationTarget,
): GenerationProgress | null {
  const canvasState = project.featureCanvasState
  if (target !== 'tasks' || !canvasState) return null
  const provisional = createQueuedBuildPlan(canvasState.nodes, canvasState.hierarchyRevision)
  return provisional ? { tasks: { provisional } } : null
}

function adoptRecoveredOperation(
  project: ProjectRecord,
  target: 'prd' | 'ac' | 'design' | 'tasks',
  operation: AiOperationPublicRecord,
): void {
  const config = CONFIGS.get(project.id)
  if (!config) return
  const state = getState(project.id)
  if (state.internals[target]) return
  const conversationContext =
    target === 'prd'
      ? project.featureCanvasState
        ? createSpecGenerationContext(project, project.featureCanvasState)
        : null
      : target === 'ac'
        ? project.prdWorkspaceState
          ? createAcGenerationContext(project, project.prdWorkspaceState)
          : null
        : target === 'design'
          ? project.prdWorkspaceState && project.acWorkspaceState
            ? createDesignGenerationContext(
                project,
                project.prdWorkspaceState.document,
                project.acWorkspaceState,
              )
            : null
          : project.prdWorkspaceState && project.acWorkspaceState
            ? createBuildGenerationContext(
                project,
                project.prdWorkspaceState.document,
                project.acWorkspaceState,
              )
            : null
  if (!conversationContext) return
  const sourceRevision =
    target === 'prd'
      ? (project.featureCanvasState?.hierarchyRevision ?? '')
      : target === 'ac'
        ? (project.prdWorkspaceState?.document.documentRevision ?? '')
        : target === 'design'
          ? project.prdWorkspaceState && project.acWorkspaceState
            ? `${project.prdWorkspaceState.document.documentRevision}|${project.acWorkspaceState.revision}`
            : ''
          : (project.acWorkspaceState?.revision ?? '')
  const timestamp = nowIso()
  const started = operation.startedAt !== null
  const running = operation.status === 'running'
  const recoveredProgress = progressFromOperation(operation) ?? queuedProgress(project, target)
  const snapshot: GenerationTargetOperation = {
    projectId: project.id,
    target,
    operationId: operation.id,
    status: running ? 'generating' : 'preparing',
    phase: started ? 'generating' : 'preparing',
    ...(running ? { serverState: 'running', attempt: operation.attemptCount } : {}),
    sourceRevision,
    ...(recoveredProgress ? { progress: recoveredProgress } : {}),
    startedAt: operation.createdAt,
    updatedAt: timestamp,
  }
  const internal: InternalOperation = {
    snapshot,
    serverOperationId: operation.id,
    conversationId: findUnfinishedConversationId(project, target) ?? operation.id,
    conversationContext,
    startConversation: buildGenerationStartMessages(conversationContext),
    saveResult: durableAcceptFor(target, project.id, config),
  }
  if (operation.status === 'succeeded') {
    internal.pendingResult = {
      mode: 'durable',
      operationId: operation.id,
      projectId: project.id,
      target,
    } satisfies DurableGenerationHandle
  } else if (
    operation.status === 'queued' ||
    operation.status === 'running' ||
    operation.status === 'cancellation_requested'
  ) {
    internal.retry = durableRetryFor(operation.id, project.id, target)
  } else {
    snapshot.status = operation.status === 'cancelled' ? 'cancelled' : 'failed'
    const failureKind = mapFailureKind(operation.errorCode)
    snapshot.failureKind = failureKind
    snapshot.error =
      operation.status === 'cancelled'
        ? GENERATION_STOPPED_MESSAGE
        : partialInterruptionMessage(
            internal,
            failureKind,
            operation.errorMessage ?? 'Generation failed.',
          )
    const restart = buildRecoveredRestart(project.id, target)
    if (restart) {
      internal.restart = restart
    }
    state.internals[target] = internal
    refreshSnapshots(state)
    emit(project.id)
    // The page may have closed before the interruption reached the
    // conversation; settle its response instead of leaving it streaming.
    if (internal.conversationId !== operation.id) {
      void appendAssistantEvents(config, [
        buildResponseEvent(internal, {
          content: snapshot.error,
          status: snapshot.status === 'cancelled' ? 'cancelled' : 'error',
          phase: phaseOf(internal),
        }),
      ])
    }
    return
  }
  state.internals[target] = internal
  refreshSnapshots(state)
  emit(project.id)
  void executeOperation(project.id, target, operation.id)
}

/**
 * Ends a response whose operation the server does not know, for example when
 * the page closed before it was registered. Nothing will ever continue it.
 */
function settleAbandonedResponse(
  config: ResolvedGenerationProjectConfig,
  project: ProjectRecord,
  target: GenerationTarget,
): void {
  const conversationId = findUnfinishedConversationId(project, target)
  if (!conversationId) return
  const id = generationAssistantMessageId(conversationId)
  const generation = project.projectAssistantState?.conversations
    .flatMap((conversation) => conversation.messages)
    .find((message) => message.id === id)?.generation
  if (generation?.kind !== 'completion') return
  if (generation.status !== 'thinking' && generation.status !== 'streaming') return
  void appendAssistantEvents(config, [
    {
      id,
      role: 'assistant',
      content: 'Generation was interrupted before it completed. Generate again to continue.',
      generation: {
        ...generation,
        status: 'error',
        steps: generationSteps(target, 'preparing', { interruption: 'error' }),
      },
    },
  ])
}

async function recoverTarget(
  project: ProjectRecord,
  target: 'prd' | 'ac' | 'design' | 'tasks',
): Promise<void> {
  const config = CONFIGS.get(project.id)
  if (!config) return
  if (target === 'prd' && project.prdWorkspaceState) return
  if (target === 'ac' && project.acWorkspaceState) return
  if (target === 'design' && project.designGenerationResult) return
  if (target === 'tasks' && project.taskWorkspaceState) return
  const state = getState(project.id)
  if (state.internals[target]) return
  const recovered =
    target === 'prd'
      ? await recoverSpecGenerationFn({ data: { projectId: project.id } }).catch(() => null)
      : target === 'ac'
        ? await recoverAcGenerationFn({ data: { projectId: project.id } }).catch(() => null)
        : target === 'design'
          ? await recoverDesignGenerationFn({ data: { projectId: project.id } }).catch(() => null)
          : await recoverBuildGenerationFn({ data: { projectId: project.id } }).catch(() => null)
  if (!recovered || !recovered.ok) return
  if (state.internals[target]) return
  const operationId = recovered.operationId ?? recovered.partialOperationId
  if (!operationId) {
    settleAbandonedResponse(config, project, target)
    return
  }
  const status = await getAiOperationStatusFn({ data: { operationId } }).catch(() => null)
  if (!status || !status.ok) return
  adoptRecoveredOperation(project, target, status.operation)
}

/**
 * Owner-scoped durable recovery after refresh or navigation. Reads the
 * authoritative server operation record; SessionStorage is never proof that a
 * Spec/AC/Design operation exists or succeeded, and a running operation is
 * never marked interrupted. Stops polling when the consumer unmounts without
 * cancelling durable server work.
 */
export async function recoverGenerationOperations(project: ProjectRecord): Promise<void> {
  // Pages ask from an effect, which runs before the effect of the surrounding
  // boundary that configures the project when both mount together.
  await Promise.resolve()
  const config = CONFIGS.get(project.id)
  if (!config) return
  const key = `${config.ownerId}:${project.id}`
  let recovery = RECOVERY_IN_FLIGHT.get(key)
  if (!recovery) {
    recovery = Promise.all([
      recoverDesignDraftChanges(config, project),
      recoverBuildDraftChanges(config, project),
      recoverTarget(project, 'prd'),
      recoverTarget(project, 'ac'),
      recoverTarget(project, 'design'),
      recoverTarget(project, 'tasks'),
    ]).finally(() => RECOVERY_IN_FLIGHT.delete(key))
    RECOVERY_IN_FLIGHT.set(key, recovery)
  }
  await recovery
}

export function resetAllGenerationState(): void {
  for (const state of STATES.values()) {
    for (const internal of Object.values(state.internals)) {
      internal?.controller?.abort()
    }
  }
  STATES.clear()
  CONFIGS.clear()
  resetAssistantPersistenceQueues()
}

export interface StartSpecGenerationArgs {
  project: ProjectRecord
  canvasState: ProjectFeatureCanvasState
  continuation?: GenerationContinuation
}

export function startSpecGeneration(
  projectId: string,
  args: StartSpecGenerationArgs,
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) return { ok: false, error: 'Generation is not ready for this project yet.' }
  if (args.project.prdWorkspaceState) {
    return { ok: false, error: 'This project already has a Spec.' }
  }
  const { project } = args
  // The canonical project row wins over a caller's cached canvas snapshot.
  // Registration is server-authoritative; this keeps the local conversation
  // context and source revision aligned with the same snapshot.
  const canvasState = project.featureCanvasState ?? args.canvasState
  const sourceRevision = canvasState.hierarchyRevision
  const conversationContext = createSpecGenerationContext(project, canvasState)
  const startConversation = buildGenerationStartMessages(conversationContext)
  return beginOperation(projectId, {
    target: 'prd',
    jobIdPrefix: 'prdgen',
    conversationContext,
    startConversation,
    sourceRevision,
    continuation: args.continuation,
    restart: (continuation) =>
      startSpecGeneration(projectId, { project, canvasState, continuation }),
    retry: async (_operationId, signal, reportProgress, onServerOperation) => {
      // The project revision may have advanced with the just-persisted canvas.
      const latest = (await resolveLatestProject(config)) ?? project
      const outcome: PrdGenerationResult = await config.prdGenerationService.generateInitialPrd({
        project: latest,
        canvasState: latest.featureCanvasState ?? canvasState,
        instruction: startConversation.instruction,
        planTier: config.planTier,
        signal,
        delayMs: config.prdDelayMs,
        onServerOperation,
        simulateOutcome: config.simulatePrdOutcome,
        onProgress: (partial) => reportProgress({ prd: { handoff: partial } }),
        onProvisional: (provisional) => reportProgress({ prd: { provisional } }),
      })
      if (outcome.mode === 'durable') {
        // Durable operations expose honest server state, never fabricated
        // token-by-token progress.
        return outcome
      }
      const handoff = outcome.handoff
      if (handoff.projectId !== project.id || handoff.hierarchyRevision !== sourceRevision) {
        throw new GenerationSourceChangedError(
          'The project scope changed during Spec generation. Your latest scope was preserved.',
        )
      }
      return outcome
    },
    saveResult: async (result) => {
      if (isDurableHandle(result)) {
        const latest = await resolveLatestProject(config)
        if (latest?.prdWorkspaceState) return latest
        const accepted = await config.projectService.acceptSpecGeneration({
          ownerId: config.ownerId,
          projectId,
          operationId: result.operationId,
        })
        applyProjectUpdate(config, accepted)
        return accepted
      }
      if (!isHandoffResult(result)) {
        throw new Error('Generation result is unavailable.')
      }
      const handoff = result.handoff
      const latest = await resolveLatestProject(config)
      if (
        latest?.featureCanvasState &&
        latest.featureCanvasState.hierarchyRevision !== sourceRevision
      ) {
        throw new GenerationSourceChangedError(
          'The project scope changed during Spec generation. Your latest scope was preserved.',
        )
      }
      if (latest?.prdWorkspaceState) {
        return latest
      }
      const updated = await config.projectService.completeFeaturesAndGeneratePrd({
        ownerId: config.ownerId,
        projectId,
        featureCanvasState: canvasState,
        initialPrdHandoff: handoff,
        expectedRevision: latest?.revision,
      })
      applyProjectUpdate(config, updated)
      return updated
    },
  })
}

function isHandoffResult(value: unknown): value is { mode: 'handoff'; handoff: InitialPrdHandoff } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { mode?: unknown }).mode === 'handoff' &&
    (value as { handoff?: unknown }).handoff !== undefined
  )
}

export interface StartAcGenerationArgs {
  project: ProjectRecord
  prdWorkspaceState: ProjectPrdWorkspaceState
  continuation?: GenerationContinuation
}

export function startAcGeneration(
  projectId: string,
  args: StartAcGenerationArgs,
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) return { ok: false, error: 'Generation is not ready for this project yet.' }
  const { project: initialProject, prdWorkspaceState } = args
  const document = prdWorkspaceState.document
  const sourceRevision = document.documentRevision
  const conversationContext = createAcGenerationContext(initialProject, prdWorkspaceState)
  const startConversation = buildGenerationStartMessages(conversationContext)
  return beginOperation(projectId, {
    target: 'ac',
    jobIdPrefix: 'acgen',
    conversationContext,
    startConversation,
    sourceRevision,
    continuation: args.continuation,
    restart: (continuation) =>
      startAcGeneration(projectId, { project: initialProject, prdWorkspaceState, continuation }),
    retry: async (operationId, signal, reportProgress, onServerOperation) => {
      const project = await resolveLatestProject(config)
      if (!project) throw new Error('Project no longer exists.')
      const outcome: AcGenerationServiceResult =
        await config.acGenerationService.generateAcceptanceCriteria({
          operationId,
          project,
          document,
          instruction: startConversation.instruction,
          planTier: config.planTier,
          signal,
          delayMs: config.acDelayMs,
          onServerOperation,
          simulateOutcome: config.simulateAcOutcome,
          onProgress: (partial) => reportProgress({ ac: { result: partial } }),
        })
      if (outcome.mode === 'durable') {
        return outcome
      }
      const result = outcome.result
      if (
        result.projectId !== project.id ||
        result.sourcePrdRevision !== document.documentRevision ||
        result.sourceMeaningfulPrdRevision !== document.meaningfulRevision
      ) {
        throw new GenerationSourceChangedError(
          'The Spec or project changed during generation. Your Spec was preserved.',
        )
      }
      return outcome
    },
    saveResult: async (result) => {
      if (isDurableHandle(result)) {
        const latest = await resolveLatestProject(config)
        if (latest?.acWorkspaceState) return latest
        const accepted = await config.projectService.acceptAcGeneration({
          ownerId: config.ownerId,
          projectId,
          operationId: result.operationId,
        })
        applyProjectUpdate(config, accepted)
        return accepted
      }
      if (!isAcResult(result)) {
        throw new Error('Generation result is unavailable.')
      }
      const latest = await resolveLatestProject(config)
      if (latest && hasCommittedAcceptanceCriteria(latest)) {
        return latest
      }
      if (
        latest?.prdWorkspaceState &&
        latest.prdWorkspaceState.document.meaningfulRevision !== document.meaningfulRevision
      ) {
        throw new GenerationSourceChangedError(
          'The Spec changed during generation. The existing acceptance criteria, if any, were preserved.',
        )
      }
      const updated = await config.projectService.completePrdAndGenerateAc({
        ownerId: config.ownerId,
        projectId,
        prdWorkspaceState,
        acGenerationResult: result.result,
      })
      applyProjectUpdate(config, updated)
      return updated
    },
  })
}

function isAcResult(
  value: unknown,
): value is { mode: 'result'; result: AcceptanceCriteriaGenerationResult } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { mode?: unknown }).mode === 'result' &&
    (value as { result?: unknown }).result !== undefined
  )
}

export interface StartDesignGenerationArgs {
  project: ProjectRecord
  document: PrdDocument
  acWorkspace: AcWorkspaceState
  continuation?: GenerationContinuation
}

export function startDesignGeneration(
  projectId: string,
  args: StartDesignGenerationArgs,
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) return { ok: false, error: 'Generation is not ready for this project yet.' }
  const { project, document, acWorkspace } = args
  if (hasCommittedDesign(project)) {
    return { ok: false, error: 'A design artifact already exists for this project.' }
  }
  if (acWorkspace.criteria.length === 0) {
    return { ok: false, error: 'Generate acceptance criteria before generating design.' }
  }
  if (resolveDesignApplicability(project) === 'not-applicable') {
    return { ok: false, error: 'Design is not applicable to this non-UI project.' }
  }
  const sourceRevision = `${document.documentRevision}|${acWorkspace.revision}`
  const unitRetry = args.continuation?.unitRetry
  const conversationContext = createDesignGenerationContext(project, document, acWorkspace)
  const startConversation = buildGenerationStartMessages(conversationContext)
  return beginOperation(projectId, {
    target: 'design',
    jobIdPrefix: 'designgen',
    conversationContext,
    startConversation,
    sourceRevision,
    continuation: args.continuation,
    restart: (continuation) =>
      startDesignGeneration(projectId, { project, document, acWorkspace, continuation }),
    retry: async (operationId, signal, reportProgress, onServerOperation) => {
      const result = await config.designGenerationService.generateDesign({
        operationId,
        project,
        document,
        acWorkspace,
        instruction: startConversation.instruction,
        signal,
        delayMs: config.designGenerationDelayMs,
        onServerOperation,
        ...(unitRetry
          ? { retry: { operationId: unitRetry.operationId, frameIds: unitRetry.unitIds } }
          : {}),
        onProgress: ({ provisional }) => reportProgress({ design: { provisional } }),
      })
      if (isDurableHandle(result)) {
        return result
      }
      if (
        result.projectId !== project.id ||
        result.sourceReferences.specificationVersionId !== document.documentRevision ||
        result.sourceReferences.acceptanceCriteriaVersionId !== acWorkspace.revision
      ) {
        throw new GenerationSourceChangedError(
          'The Spec or acceptance criteria changed during generation. The existing design artifact, if any, was preserved.',
        )
      }
      return result
    },
    saveResult: async (result) => {
      if (isDurableHandle(result)) {
        return durableAcceptFor('design', projectId, config)(result)
      }
      // Isolated prototype/test-double path. The production Design adapter
      // always returns a durable handle and the production project service
      // rejects prototype artifact replacement.
      const latest = await resolveLatestProject(config)
      if (latest && hasCommittedDesign(latest)) {
        throw new GenerationArtifactExistsError(
          'A design artifact already exists for this project. The existing design was preserved.',
        )
      }
      if (latest?.designGenerationResult) return latest
      const updated = await config.projectService.saveDesignGenerationResult({
        ownerId: config.ownerId,
        projectId,
        result: result as ProjectDesignArtifact,
      })
      const project = await commitDesignDraftChanges(config, updated)
      applyProjectUpdate(config, project)
      return project
    },
  })
}

export type TaskGenerationPreconditionResult =
  | { ok: true }
  | { ok: false; kind: 'drift' }
  | { ok: false; kind: 'precondition'; message: string }

export function checkTaskGenerationPreconditions(args: {
  project: ProjectRecord
  workspace: AcWorkspaceState
  document: PrdDocument | null
}): TaskGenerationPreconditionResult {
  const { project, workspace, document } = args
  const featureNodes = project.featureCanvasState?.nodes ?? []
  const coverage = computeCoverage(workspace.criteria, featureNodes)
  if (coverage.uncovered.length > 0) {
    return {
      ok: false,
      kind: 'precondition',
      message: `Add acceptance criteria linked to these confirmed features before generating tasks: ${coverage.uncovered.map((feature) => feature.title).join(', ')}.`,
    }
  }
  const validRequirementIds = new Set(
    document ? extractTocHeadings(document.content).map((heading) => heading.sectionId) : [],
  )
  const validFeatureIds = new Set(
    featureNodes.filter((node) => node.kind === 'feature').map((node) => node.id),
  )
  const blockingIssues = validateAcWorkspace(workspace, project.id, {
    validFeatureIds,
    validRequirementIds,
  }).filter((issue) => issue.severity === 'error')
  if (blockingIssues.length > 0) {
    return {
      ok: false,
      kind: 'precondition',
      message: `Acceptance criteria need repair before task generation: ${blockingIssues.map((issue) => issue.message).join(' ')}`,
    }
  }
  if (!document) {
    return {
      ok: false,
      kind: 'precondition',
      message: 'A confirmed Spec is required before generating tasks.',
    }
  }
  const drift = detectWorkspaceDrift(
    workspace.source,
    document,
    project.downstreamArtifactStatus?.affectedRequirementIds ?? [],
  )
  if (
    drift.hasDrift &&
    project.downstreamArtifactStatus?.acknowledgedPrdRevision !== document.meaningfulRevision
  ) {
    return { ok: false, kind: 'drift' }
  }
  return { ok: true }
}

export interface StartTaskGenerationArgs {
  project: ProjectRecord
  workspace: AcWorkspaceState
  document: PrdDocument
  continuation?: GenerationContinuation
}

export function startTaskGeneration(
  projectId: string,
  args: StartTaskGenerationArgs,
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) return { ok: false, error: 'Generation is not ready for this project yet.' }
  const { project, workspace, document } = args
  if (hasCommittedTasks(project)) {
    return { ok: false, error: 'A build plan already exists for this project.' }
  }
  const revisions = {
    projectId: project.id,
    sourcePrdRevision: document.documentRevision,
    sourceAcRevision: workspace.revision,
    sourceFeatureRevision: project.featureCanvasState?.hierarchyRevision ?? '',
    sourceStackRevision: project.techStackDraft?.stackRevision ?? '',
    sourceDesignVersionId: project.designGenerationResult?.versionId ?? '',
  }
  // The confirmed Scope is the hierarchy of the plan, so it is on the canvas
  // before the first task exists.
  const plan = queuedProgress(project, 'tasks')
  const unitRetry = args.continuation?.unitRetry
  const conversationContext = createBuildGenerationContext(project, document, workspace)
  const startConversation = buildGenerationStartMessages(conversationContext)
  return beginOperation(projectId, {
    target: 'tasks',
    jobIdPrefix: 'taskgen',
    conversationContext,
    startConversation,
    sourceRevision: revisions.sourceAcRevision,
    ...(plan ? { progress: plan } : {}),
    continuation: args.continuation,
    restart: (continuation) =>
      startTaskGeneration(projectId, { project, workspace, document, continuation }),
    retry: async (operationId, signal, reportProgress, onServerOperation) => {
      const result = await config.taskGenerationService.generateTasks({
        project,
        workspace,
        operationId,
        instruction: startConversation.instruction,
        ...revisions,
        signal,
        delayMs: config.taskGenerationDelayMs,
        onServerOperation,
        ...(unitRetry
          ? { retry: { operationId: unitRetry.operationId, featureIds: unitRetry.unitIds } }
          : {}),
        onProgress: ({ provisional }) => reportProgress({ tasks: { provisional } }),
      })
      if (isDurableHandle(result)) {
        // Durable operations expose honest server state, never fabricated
        // token-by-token progress.
        return result
      }
      if (
        result.projectId !== project.id ||
        result.sourceAcRevision !== workspace.revision ||
        result.sourcePrdRevision !== revisions.sourcePrdRevision
      ) {
        throw new GenerationSourceChangedError(
          'The Spec or acceptance criteria changed during generation. The existing task artifact, if any, was preserved.',
        )
      }
      return result
    },
    saveResult: async (result) => {
      if (isDurableHandle(result)) {
        return durableAcceptFor('tasks', projectId, config)(result)
      }
      // Isolated prototype/test-double path. The production Build adapter
      // always returns a durable handle and the production project service
      // rejects prototype artifact replacement.
      const latest = await resolveLatestProject(config)
      if (latest && hasCommittedTasks(latest)) {
        throw new GenerationArtifactExistsError(
          'A build plan already exists for this project. The existing build plan was preserved.',
        )
      }
      const updated = await config.projectService.saveTaskGenerationResult({
        ownerId: config.ownerId,
        projectId,
        result: result as TaskGenerationResult,
      })
      const project = await commitBuildDraftChanges(config, updated)
      applyProjectUpdate(config, project)
      return project
    },
  })
}
