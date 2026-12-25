import type { QueryClient } from '@tanstack/react-query'
import type {
  InitialPrdHandoff,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeCoverage, validateAcWorkspace } from '@/features/ac/domain/criteria'
import { detectWorkspaceDrift } from '@/features/ac/domain/drift'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { SpecProvisionalDocument } from '@/features/prd/domain/generation/provisional-document'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import type { DesignProvisionalDocument } from '@/features/design/domain/generation/provisional-design'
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
import { waitForDurableOperation } from '@/services/workspace-generation'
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

export type GenerationFailureKind =
  | 'generation'
  | 'save-failed'
  | 'precondition'
  | 'insufficient-usage'
  | 'offline'
  | 'interrupted'
  | 'source-conflict'
  | 'wireframe-decision'

export interface GenerationProgress {
  prd?: { handoff?: InitialPrdHandoff; provisional?: SpecProvisionalDocument }
  ac?: { result: AcceptanceCriteriaGenerationResult }
  design?: {
    stage?: string
    frames: { id: string; name: string }[]
    provisional?: DesignProvisionalDocument
  }
  tasks?: {
    phases?: { id: string; title: string }[]
    stages?: string[]
    provisional?: BuildProvisionalDocument
  }
}

/** Projects the persisted namespaced progress onto the client progress shape. */
function progressFromOperation(operation: AiOperationPublicRecord): GenerationProgress | null {
  const progress = operation.progress
  if (!progress) return null
  const mapped: GenerationProgress = {}
  if (progress.prd) mapped.prd = { provisional: progress.prd }
  if (progress.ac) mapped.ac = { result: progress.ac }
  if (progress.design) {
    mapped.design = {
      provisional: progress.design,
      frames: progress.design.screens.map((screen) => ({ id: screen.id, name: screen.name })),
    }
  }
  if (progress.build) {
    mapped.tasks = {
      provisional: progress.build,
      phases: progress.build.phases.map((phase) => ({ id: phase.id, title: phase.title })),
    }
  }
  return mapped.prd || mapped.ac || mapped.design || mapped.tasks ? mapped : null
}

/**
 * Honest Design pipeline steps: the manifest is planned first, then screens are
 * generated one at a time (bounded concurrency), then the artifact is saved.
 */
function designPipelineSteps(
  phase: GenerationPhase,
  completedScreens: number,
  totalScreens: number,
): ProjectAssistantExecutionStep[] {
  const total = Math.max(1, totalScreens)
  const completed = Math.max(0, Math.min(completedScreens, total))
  const screenLabel =
    phase === 'complete'
      ? `Generated ${total} ${total === 1 ? 'screen' : 'screens'}`
      : completed >= total
        ? `Validated ${total} ${total === 1 ? 'screen' : 'screens'}`
        : `Generating screen ${completed + 1} of ${total}`
  return [
    { label: 'Preparing request', state: phase === 'preparing' ? 'active' : 'complete' },
    { label: 'Planning screens', state: phase === 'preparing' ? 'pending' : 'complete' },
    {
      label: screenLabel,
      state:
        phase === 'generating'
          ? 'active'
          : phase === 'saving' || phase === 'complete'
            ? 'complete'
            : 'pending',
    },
    {
      label: 'Saving design',
      state: phase === 'saving' ? 'active' : phase === 'complete' ? 'complete' : 'pending',
    },
  ]
}

const DESIGN_STEPS_THROTTLE = new Map<string, { signature: string; at: number }>()

export interface GenerationTargetOperation {
  projectId: string
  target: GenerationTarget
  operationId: string
  status: GenerationStatus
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

interface InternalOperation {
  snapshot: GenerationTargetOperation
  controller?: AbortController
  pendingResult?: unknown
  retry?: (
    operationId: string,
    signal: AbortSignal,
    reportProgress: GenerationReporter,
  ) => Promise<unknown>
  saveResult?: (result: unknown, operationId: string) => Promise<ProjectRecord>
  /** Starts a fresh generation after a terminal durable failure. */
  restart?: () => StartGenerationResult
  conversationContext?: GenerationConversationContext
  startConversation?: GenerationConversationStart
  completedAssistant?: boolean
  /** Durable server operation id, set once the server owns the operation. */
  serverOperationId?: string
  /** The durable operation is queued, waiting for a worker (not yet executing). */
  waitingForWorker?: boolean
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

interface ProjectGenerationState {
  operations: GenerationOperationsSnapshot
  internals: Partial<Record<GenerationTarget, InternalOperation>>
  listeners: Set<() => void>
}

const EMPTY_OPERATIONS: GenerationOperationsSnapshot = {}
const STATES = new Map<string, ProjectGenerationState>()
const CONFIGS = new Map<string, ResolvedGenerationProjectConfig>()
const STORAGE_PREFIX = 'specenter:generation:'

function nowIso(): string {
  return new Date().toISOString()
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function getState(projectId: string): ProjectGenerationState {
  let state = STATES.get(projectId)
  if (!state) {
    state = { operations: {}, internals: {}, listeners: new Set() }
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

function isActiveStatus(status: GenerationStatus): boolean {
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

function updateOperation(
  projectId: string,
  target: GenerationTarget,
  patch: Partial<GenerationTargetOperation>,
): InternalOperation | null {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return null
  internal.snapshot = { ...internal.snapshot, ...patch, updatedAt: nowIso() }
  state.operations = buildOperationsSnapshot(state)
  persistActiveOperations(projectId, state)
  emit(projectId)
  return internal
}

function setNewOperation(projectId: string, internal: InternalOperation): InternalOperation {
  const state = getState(projectId)
  state.internals[internal.snapshot.target] = internal
  state.operations = buildOperationsSnapshot(state)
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
  state.operations = buildOperationsSnapshot(state)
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
      .filter((item) => isActiveStatus(item.snapshot.status))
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
      state.internals[target] = { snapshot }
    }
    state.operations = buildOperationsSnapshot(state)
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
    state.operations = {}
    CONFIGS.set(projectId, resolved)
    recoverInterruptedOperations(projectId)
    emit(projectId)
    return
  }
  CONFIGS.set(projectId, resolved)
  if (!existingConfig) {
    recoverInterruptedOperations(projectId)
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

export function isGenerationActive(operation: GenerationTargetOperation | undefined): boolean {
  return Boolean(operation && isActiveStatus(operation.status))
}

function getCachedProject(config: ResolvedGenerationProjectConfig): ProjectRecord | null {
  const cached = config.queryClient?.getQueryData<ProjectRecord>(
    projectQueryKeys.detail(config.ownerId, config.projectId),
  )
  return cached?.id === config.projectId ? cached : null
}

function applyProjectUpdate(config: ResolvedGenerationProjectConfig, updated: ProjectRecord): void {
  if (!config.queryClient) return
  config.queryClient.setQueryData<ProjectRecord>(
    projectQueryKeys.detail(config.ownerId, updated.id),
    updated,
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

function generationAssistantMessageId(operationId: string): string {
  return `gen_${operationId}_assistant`
}

const GENERATION_WRITE_LABEL: Record<GenerationTarget, string> = {
  prd: 'Writing specification',
  ac: 'Writing acceptance criteria',
  design: 'Designing screens',
  tasks: 'Planning build tasks',
}

const GENERATION_SAVE_LABEL: Record<GenerationTarget, string> = {
  prd: 'Saving specification',
  ac: 'Saving acceptance criteria',
  design: 'Saving design',
  tasks: 'Saving build plan',
}

type GenerationPhase = 'preparing' | 'generating' | 'saving' | 'complete'

/**
 * Steps mirror real operation state. They are never simulated reasoning: each
 * label corresponds to a lifecycle phase the durable operation actually
 * reports.
 */
export function generationSteps(
  target: GenerationTarget,
  phase: GenerationPhase,
  failed = false,
): ProjectAssistantExecutionStep[] {
  const order: Array<{ key: Exclude<GenerationPhase, 'complete'>; label: string }> = [
    { key: 'preparing', label: 'Preparing request' },
    { key: 'generating', label: GENERATION_WRITE_LABEL[target] },
    { key: 'saving', label: GENERATION_SAVE_LABEL[target] },
  ]
  if (phase === 'complete') {
    return order.map((step) => ({ label: step.label, state: 'complete' }))
  }
  const activeIndex = order.findIndex((step) => step.key === phase)
  return order.map((step, index) => ({
    label: step.label,
    state:
      index < activeIndex
        ? 'complete'
        : index === activeIndex
          ? failed
            ? 'error'
            : 'active'
          : 'pending',
  }))
}

/**
 * Assistant streamed text is persisted from the provider-authored provisional
 * summary. Writes are coalesced so a token stream never becomes a database
 * write per token.
 */
const ASSISTANT_TEXT_THROTTLE = new Map<string, { text: string; at: number }>()
const ASSISTANT_TEXT_MIN_INTERVAL_MS = 1_200

function lastAssistantText(projectId: string, operationId: string): string {
  return ASSISTANT_TEXT_THROTTLE.get(`${projectId}:${operationId}`)?.text ?? ''
}

function clearAssistantText(projectId: string, operationId: string): void {
  ASSISTANT_TEXT_THROTTLE.delete(`${projectId}:${operationId}`)
  DESIGN_STEPS_THROTTLE.delete(`${projectId}:${operationId}:design-steps`)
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
      const latest = await resolveLatestProject(config)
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
    } catch {
      // Generation progress must not fail because a conversation write failed.
    }
  })
}

function buildStartConversationEvents(
  operationId: string,
  target: GenerationTarget,
  projectId: string,
  sourceRevision: string | undefined,
  start: GenerationConversationStart,
): GenerationConversationEvent[] {
  const revision = sourceRevision ? { sourceRevision } : {}
  return [
    {
      id: `gen_${operationId}_request`,
      role: 'user',
      content: start.instruction,
      generation: { kind: 'request', operationId, target, ...revision },
    },
    {
      id: generationAssistantMessageId(operationId),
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

function buildAssistantProgressEvent(args: {
  operationId: string
  target: GenerationTarget
  projectId: string
  sourceRevision: string | undefined
  content: string
  status: 'thinking' | 'streaming'
  phase: GenerationPhase
  steps?: ProjectAssistantExecutionStep[]
}): GenerationConversationEvent {
  return {
    id: generationAssistantMessageId(args.operationId),
    role: 'assistant',
    content: args.content,
    generation: {
      kind: 'completion',
      operationId: args.operationId,
      target: args.target,
      projectId: args.projectId,
      status: args.status,
      steps: args.steps ?? generationSteps(args.target, args.phase),
      ...(args.sourceRevision ? { sourceRevision: args.sourceRevision } : {}),
    },
  }
}

function buildAssistantFailureEvent(args: {
  operationId: string
  target: GenerationTarget
  projectId: string
  sourceRevision: string | undefined
  content: string
  phase: Exclude<GenerationPhase, 'complete'>
}): GenerationConversationEvent {
  return {
    id: generationAssistantMessageId(args.operationId),
    role: 'assistant',
    content: args.content,
    generation: {
      kind: 'completion',
      operationId: args.operationId,
      target: args.target,
      projectId: args.projectId,
      status: 'error',
      steps: generationSteps(args.target, args.phase, true),
      ...(args.sourceRevision ? { sourceRevision: args.sourceRevision } : {}),
    },
  }
}

function buildCompletionConversationEvent(args: {
  operationId: string
  target: GenerationTarget
  projectId: string
  sourceRevision: string | undefined
  content: string
  artifactRevision: string
  steps?: ProjectAssistantExecutionStep[]
}): GenerationConversationEvent {
  return {
    id: generationAssistantMessageId(args.operationId),
    role: 'assistant',
    content: args.content,
    generation: {
      kind: 'completion',
      operationId: args.operationId,
      target: args.target,
      projectId: args.projectId,
      status: 'complete',
      artifactRevision: args.artifactRevision,
      steps: args.steps ?? generationSteps(args.target, 'complete'),
      ...(args.sourceRevision ? { sourceRevision: args.sourceRevision } : {}),
    },
  }
}

function mapFailureKind(code: unknown): GenerationFailureKind {
  if (code === 'insufficient-usage') return 'insufficient-usage'
  if (code === 'offline' || code === 'network-interrupted') return 'offline'
  if (code === 'not-applicable' || code === 'missing-prerequisites') return 'precondition'
  if (code === 'interrupted') return 'interrupted'
  if (code === 'stale' || code === 'conflict' || code === 'source-changed') return 'source-conflict'
  if (code === 'wireframe-decision-required') return 'wireframe-decision'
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
  const state = getState(projectId)
  const current = state.internals[target]
  if (!config || !current || current.snapshot.operationId !== operationId) return
  updateOperation(projectId, target, { progress })
  const designProvisional = progress.design?.provisional
  if (designProvisional) {
    const key = `${projectId}:${operationId}:design-steps`
    const signature = `${designProvisional.completedScreens}/${designProvisional.totalScreens}`
    const previous = DESIGN_STEPS_THROTTLE.get(key)
    const now = Date.now()
    if (previous?.signature !== signature && (!previous || now - previous.at >= 1200)) {
      DESIGN_STEPS_THROTTLE.set(key, { signature, at: now })
      void appendAssistantEvents(config, [
        buildAssistantProgressEvent({
          operationId,
          target,
          projectId,
          sourceRevision: current.snapshot.sourceRevision,
          content: lastAssistantText(projectId, operationId),
          status: 'streaming',
          phase: 'generating',
          steps: designPipelineSteps(
            'generating',
            designProvisional.completedScreens,
            designProvisional.totalScreens,
          ),
        }),
      ])
    }
  }
  const summary =
    (progress.prd?.provisional?.summary ?? progress.tasks?.provisional?.summary)?.trim() ?? ''
  if (!summary) return
  const key = `${projectId}:${operationId}`
  const previous = ASSISTANT_TEXT_THROTTLE.get(key)
  if (previous?.text === summary) return
  const now = Date.now()
  if (previous && now - previous.at < ASSISTANT_TEXT_MIN_INTERVAL_MS) return
  ASSISTANT_TEXT_THROTTLE.set(key, { text: summary, at: now })
  void appendAssistantEvents(config, [
    buildAssistantProgressEvent({
      operationId,
      target,
      projectId,
      sourceRevision: current.snapshot.sourceRevision,
      content: summary,
      status: 'streaming',
      phase: 'generating',
    }),
  ])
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
  if (!isActiveStatus(internal.snapshot.status)) return

  const controller = new AbortController()
  internal.controller = controller

  // Start conversation is idempotent per operation id.
  if (internal.startConversation) {
    void appendAssistantEvents(
      config,
      buildStartConversationEvents(
        operationId,
        target,
        config.projectId,
        internal.snapshot.sourceRevision,
        internal.startConversation,
      ),
    )
  }

  const reportProgress = (progress: GenerationProgress) => {
    if (controller.signal.aborted) return
    applyProgress(projectId, target, operationId, progress)
  }

  const currentPhase = (): Exclude<GenerationPhase, 'complete'> => {
    const status = state.internals[target]?.snapshot.status
    if (status === 'saving') return 'saving'
    if (status === 'preparing') return 'preparing'
    return 'generating'
  }

  const publishFailure = (message: string, phase = currentPhase()) => {
    clearAssistantText(projectId, operationId)
    if (!internal.startConversation) return
    void appendAssistantEvents(config, [
      buildAssistantFailureEvent({
        operationId,
        target,
        projectId,
        sourceRevision: internal.snapshot.sourceRevision,
        content: message,
        phase,
      }),
    ])
  }

  try {
    updateOperation(projectId, target, {
      status: internal.waitingForWorker ? 'preparing' : 'generating',
      error: undefined,
      failureKind: undefined,
      canUpgrade: undefined,
      progress: internal.snapshot.progress,
    })
    if (internal.startConversation && !internal.waitingForWorker) {
      void appendAssistantEvents(config, [
        buildAssistantProgressEvent({
          operationId,
          target,
          projectId,
          sourceRevision: internal.snapshot.sourceRevision,
          content: lastAssistantText(projectId, operationId),
          status: 'streaming',
          phase: 'generating',
        }),
      ])
    }

    let result: unknown
    if (internal.pendingResult !== undefined) {
      result = internal.pendingResult
    } else {
      if (!internal.retry) throw new Error('Generation request is unavailable.')
      result = await internal.retry(operationId, controller.signal, reportProgress)
    }
    if (isDurableHandle(result)) {
      internal.serverOperationId = result.operationId
    }

    if (controller.signal.aborted) {
      return
    }
    const current = state.internals[target]
    if (!current || current.snapshot.operationId !== operationId) return

    updateOperation(projectId, target, { status: 'saving' })
    if (internal.startConversation) {
      const designProvisional = internal.snapshot.progress?.design?.provisional
      void appendAssistantEvents(config, [
        buildAssistantProgressEvent({
          operationId,
          target,
          projectId,
          sourceRevision: internal.snapshot.sourceRevision,
          content: lastAssistantText(projectId, operationId),
          status: 'streaming',
          phase: 'saving',
          ...(designProvisional
            ? {
                steps: designPipelineSteps(
                  'saving',
                  designProvisional.completedScreens,
                  designProvisional.totalScreens,
                ),
              }
            : {}),
        }),
      ])
    }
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
      publishFailure(message, 'saving')
      return
    }

    if (controller.signal.aborted) return
    const currentAfterSave = state.internals[target]
    if (!currentAfterSave || currentAfterSave.snapshot.operationId !== operationId) return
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
      publishFailure(message, 'saving')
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
      const designProvisional = internal.snapshot.progress?.design?.provisional
      await appendAssistantEvents(config, [
        buildCompletionConversationEvent({
          operationId,
          target,
          projectId: committedProject.id,
          sourceRevision: internal.snapshot.sourceRevision,
          content: completion.content,
          artifactRevision: completion.artifactRevision,
          ...(designProvisional
            ? {
                steps: designPipelineSteps(
                  'complete',
                  designProvisional.completedScreens,
                  designProvisional.totalScreens,
                ),
              }
            : {}),
        }),
      ])
    }
  } catch (caught) {
    if (controller.signal.aborted) {
      if (state.internals[target]?.snapshot.operationId === operationId) {
        updateOperation(projectId, target, {
          status: 'cancelled',
          failureKind: undefined,
          error: 'Generation cancelled.',
        })
        publishFailure('Generation cancelled.')
      }
      return
    }
    if (state.internals[target]?.snapshot.operationId !== operationId) return
    const code = errorCode(caught)
    if (code === 'cancelled') {
      updateOperation(projectId, target, {
        status: 'cancelled',
        failureKind: undefined,
        error: 'Generation cancelled.',
      })
      publishFailure('Generation cancelled.')
      return
    }
    const message =
      caught instanceof Error && caught.message ? caught.message : "Couldn't complete generation."
    const failedPhase = currentPhase()
    updateOperation(projectId, target, {
      status: 'failed',
      failureKind: mapFailureKind(code),
      canUpgrade: errorCanUpgrade(caught),
      error: message,
    })
    publishFailure(message, failedPhase)
  } finally {
    if (state.internals[target]?.controller === controller) {
      state.internals[target]!.controller = undefined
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
    retry: (
      operationId: string,
      signal: AbortSignal,
      reportProgress: GenerationReporter,
    ) => Promise<unknown>
    saveResult: (result: unknown, operationId: string) => Promise<ProjectRecord>
    restart?: () => StartGenerationResult
  },
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) {
    return { ok: false, error: 'Generation is not ready for this project yet.' }
  }
  const state = getState(projectId)
  const existing = state.internals[args.target]
  if (existing && isActiveStatus(existing.snapshot.status)) {
    return { ok: true, alreadyRunning: true }
  }
  if (existing && existing.snapshot.status === 'completed') {
    return { ok: false, error: 'This artifact has already been generated.' }
  }

  const operationId = createId(args.jobIdPrefix)
  const timestamp = nowIso()
  const snapshot: GenerationTargetOperation = {
    projectId,
    target: args.target,
    operationId,
    status: 'preparing',
    sourceRevision: args.sourceRevision,
    progress: args.progress,
    startedAt: timestamp,
    updatedAt: timestamp,
  }
  const internal: InternalOperation = {
    snapshot,
    conversationContext: args.conversationContext,
    startConversation:
      args.startConversation ?? buildGenerationStartMessages(args.conversationContext),
    retry: async (opId, signal, reportProgress) => args.retry(opId, signal, reportProgress),
    saveResult: args.saveResult,
    ...(args.restart ? { restart: args.restart } : {}),
  }
  setNewOperation(projectId, internal)
  void executeOperation(projectId, args.target, operationId)
  return { ok: true }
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
): Promise<StartGenerationResult> {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return { ok: false, error: 'Nothing to retry.' }
  if (isActiveStatus(internal.snapshot.status)) return { ok: true, alreadyRunning: true }
  if (internal.snapshot.status === 'completed') {
    return { ok: false, error: 'This artifact has already been generated.' }
  }

  const resume = (): StartGenerationResult => {
    updateOperation(projectId, target, {
      status: 'preparing',
      error: undefined,
      failureKind: undefined,
      canUpgrade: undefined,
    })
    void executeOperation(projectId, target, internal.snapshot.operationId)
    return { ok: true }
  }

  // The provider already produced a result; only saving it failed.
  if (internal.pendingResult !== undefined) {
    return resume()
  }

  if (internal.serverOperationId) {
    const status = await getAiOperationStatusFn({
      data: { operationId: internal.serverOperationId },
    }).catch(() => null)
    const operation = status && status.ok ? status.operation : null
    if (
      operation &&
      (operation.status === 'queued' ||
        operation.status === 'running' ||
        operation.status === 'cancellation_requested')
    ) {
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
    // Terminal failure/interruption or unavailable status: a new generation is
    // the only correct action. Historical attempt counters are never reset.
    const restart = internal.restart ?? buildRecoveredRestart(projectId, target)
    if (restart) {
      clearOperation(projectId, target)
      return restart()
    }
    return {
      ok: false,
      error: 'Could not retrieve generation status. Open the workspace and start generation again.',
    }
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
): (() => StartGenerationResult) | undefined {
  const config = CONFIGS.get(projectId)
  const project = config ? getCachedProject(config) : null
  if (!project) return undefined
  if (target === 'prd') {
    const canvasState = project.featureCanvasState
    if (!canvasState) return undefined
    return () => startSpecGeneration(projectId, { project, canvasState })
  }
  const prdWorkspaceState = project.prdWorkspaceState
  if (!prdWorkspaceState) return undefined
  if (target === 'ac') {
    return () => startAcGeneration(projectId, { project, prdWorkspaceState })
  }
  const acWorkspaceState = project.acWorkspaceState
  if (!acWorkspaceState) return undefined
  if (target === 'design') {
    return () =>
      startDesignGeneration(projectId, {
        project,
        document: prdWorkspaceState.document,
        acWorkspace: acWorkspaceState,
      })
  }
  return () =>
    startTaskGeneration(projectId, {
      project,
      workspace: acWorkspaceState,
      document: prdWorkspaceState.document,
    })
}

export function cancelGeneration(projectId: string, target: GenerationTarget): void {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return
  if (!isActiveStatus(internal.snapshot.status)) return
  internal.controller?.abort()
  if (internal.serverOperationId) {
    // Explicit user cancellation of durable work; a mere navigation abort
    // never reaches this path.
    void cancelAiOperationFn({ data: { operationId: internal.serverOperationId } }).catch(
      () => undefined,
    )
  }
  updateOperation(projectId, target, {
    status: 'cancelled',
    failureKind: undefined,
    error: 'Generation cancelled.',
  })
}

export function dismissGeneration(projectId: string, target: GenerationTarget): void {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return
  if (isActiveStatus(internal.snapshot.status)) return
  clearOperation(projectId, target)
}

const RECOVERY_IN_FLIGHT = new Set<string>()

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
      if (latest?.designGenerationResult) return latest
      const accepted = await config.projectService.acceptDesignGeneration({
        ownerId: config.ownerId,
        projectId,
        operationId: result.operationId,
      })
      applyProjectUpdate(config, accepted)
      return accepted
    }
    if (target === 'tasks') {
      const latest = await resolveLatestProject(config)
      if (latest?.taskWorkspaceState) return latest
      const accepted = await config.projectService.acceptBuildGeneration({
        ownerId: config.ownerId,
        projectId,
        operationId: result.operationId,
      })
      applyProjectUpdate(config, accepted)
      return accepted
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
): NonNullable<InternalOperation['retry']> {
  return async (_operationId, signal) => {
    const state = await waitForDurableOperation({
      operationId,
      signal,
      onPending: (operation) => {
        const current = getState(projectId).internals[target]
        if (!current || current.snapshot.operationId !== operationId) return
        const waiting = operation.status !== 'running'
        current.waitingForWorker = waiting
        updateOperation(projectId, target, {
          status: waiting ? 'preparing' : 'generating',
        })
        const mappedProgress = progressFromOperation(operation)
        if (mappedProgress) {
          applyProgress(projectId, target, operationId, mappedProgress)
        }
      },
    })
    if (state.kind === 'failed') {
      const error = new Error(
        state.operation.errorMessage ??
          (state.operation.status === 'cancelled'
            ? 'Generation cancelled.'
            : 'Generation failed. Please try again.'),
      ) as Error & { code?: string }
      if (state.operation.errorCode) {
        error.code = state.operation.errorCode
      }
      throw error
    }
    return { mode: 'durable', operationId, projectId, target }
  }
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
  const recoveredProgress = progressFromOperation(operation)
  const snapshot: GenerationTargetOperation = {
    projectId: project.id,
    target,
    operationId: operation.id,
    status: 'preparing',
    sourceRevision,
    ...(recoveredProgress ? { progress: recoveredProgress } : {}),
    startedAt: operation.createdAt,
    updatedAt: timestamp,
  }
  const internal: InternalOperation = {
    snapshot,
    serverOperationId: operation.id,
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
    internal.waitingForWorker = operation.status === 'queued'
    internal.retry = durableRetryFor(operation.id, project.id, target)
  } else {
    snapshot.status = operation.status === 'cancelled' ? 'cancelled' : 'failed'
    snapshot.failureKind = mapFailureKind(operation.errorCode)
    snapshot.error =
      operation.errorMessage ??
      (operation.status === 'cancelled' ? 'Generation cancelled.' : 'Generation failed.')
    const restart = buildRecoveredRestart(project.id, target)
    if (restart) {
      internal.restart = restart
    }
    state.internals[target] = internal
    state.operations = buildOperationsSnapshot(state)
    emit(project.id)
    return
  }
  state.internals[target] = internal
  state.operations = buildOperationsSnapshot(state)
  emit(project.id)
  void executeOperation(project.id, target, operation.id)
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
  if (!recovered || !recovered.ok || !recovered.operationId) return
  const status = await getAiOperationStatusFn({
    data: { operationId: recovered.operationId },
  }).catch(() => null)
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
  const config = CONFIGS.get(project.id)
  if (!config) return
  const key = `${config.ownerId}:${project.id}`
  if (RECOVERY_IN_FLIGHT.has(key)) return
  RECOVERY_IN_FLIGHT.add(key)
  try {
    await Promise.all([
      recoverTarget(project, 'prd'),
      recoverTarget(project, 'ac'),
      recoverTarget(project, 'design'),
      recoverTarget(project, 'tasks'),
    ])
  } finally {
    RECOVERY_IN_FLIGHT.delete(key)
  }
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

export function deriveDesignSkeletonFrames(project: ProjectRecord): { id: string; name: string }[] {
  const nodes = project.featureCanvasState?.nodes ?? []
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const features = nodes
    .filter((node) => node.kind === 'feature')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const seen = new Set<string>()
  const frames: { id: string; name: string }[] = []
  for (const feature of features) {
    const title = feature.title.trim()
    if (!title || seen.has(title.toLowerCase())) continue
    seen.add(title.toLowerCase())
    const parent = feature.parentId ? byId.get(feature.parentId) : null
    const moduleSuffix = parent?.kind === 'module' ? parent.id : feature.id
    frames.push({ id: `skeleton_${moduleSuffix}_${frames.length}`, name: title })
  }
  return frames
}

export interface StartSpecGenerationArgs {
  project: ProjectRecord
  canvasState: ProjectFeatureCanvasState
  /** Explicit user confirmation to generate the Spec without a Wireframe. */
  confirmWithoutWireframe?: boolean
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
  const confirmWithoutWireframe = args.confirmWithoutWireframe === true
  const sourceRevision = canvasState.hierarchyRevision
  const conversationContext = createSpecGenerationContext(project, canvasState)
  const startConversation = buildGenerationStartMessages(conversationContext)
  return beginOperation(projectId, {
    target: 'prd',
    jobIdPrefix: 'prdgen',
    conversationContext,
    startConversation,
    sourceRevision,
    restart: () =>
      startSpecGeneration(projectId, { project, canvasState, confirmWithoutWireframe }),
    retry: async (_operationId, signal, reportProgress) => {
      // The project revision may have advanced with the just-persisted canvas.
      const latest = (await resolveLatestProject(config)) ?? project
      const outcome: PrdGenerationResult = await config.prdGenerationService.generateInitialPrd({
        project: latest,
        canvasState: latest.featureCanvasState ?? canvasState,
        instruction: startConversation.instruction,
        planTier: config.planTier,
        signal,
        ...(confirmWithoutWireframe ? { confirmWithoutWireframe: true } : {}),
        delayMs: config.prdDelayMs,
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

/**
 * Starts Spec generation after the user explicitly confirms generating without
 * a Wireframe. The server persists the canonical skipped decision before
 * registering the operation.
 */
export function startSpecGenerationWithoutWireframe(projectId: string): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  const project = config ? getCachedProject(config) : null
  if (!config || !project) {
    return { ok: false, error: 'Generation is not ready for this project yet.' }
  }
  const canvasState = project.featureCanvasState
  if (!canvasState) {
    return { ok: false, error: 'The Feature Canvas is not available yet.' }
  }
  return startSpecGeneration(projectId, {
    project,
    canvasState,
    confirmWithoutWireframe: true,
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
    restart: () => startAcGeneration(projectId, { project: initialProject, prdWorkspaceState }),
    retry: async (operationId, signal, reportProgress) => {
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
  const conversationContext = createDesignGenerationContext(project, document, acWorkspace)
  const startConversation = buildGenerationStartMessages(conversationContext)
  // Prefer real screen names once the generator reports them; until then derive
  // skeleton frame titles from the confirmed feature hierarchy.
  const skeletonFrames = deriveDesignSkeletonFrames(project)
  return beginOperation(projectId, {
    target: 'design',
    jobIdPrefix: 'designgen',
    conversationContext,
    startConversation,
    sourceRevision,
    progress: { design: { frames: skeletonFrames } },
    restart: () => startDesignGeneration(projectId, { project, document, acWorkspace }),
    retry: async (operationId, signal, reportProgress) => {
      let frames = skeletonFrames
      const result = await config.designGenerationService.generateDesign({
        operationId,
        project,
        document,
        acWorkspace,
        instruction: startConversation.instruction,
        signal,
        delayMs: config.designGenerationDelayMs,
        onProgress: (progress) => {
          if (progress.screens && progress.screens.length > 0) {
            frames = progress.screens.map((screen) => ({ id: screen.id, name: screen.name }))
          }
          reportProgress({
            design: { stage: progress.stage, frames },
          })
        },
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
      applyProjectUpdate(config, updated)
      return updated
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
  const conversationContext = createBuildGenerationContext(project, document, workspace)
  const startConversation = buildGenerationStartMessages(conversationContext)
  return beginOperation(projectId, {
    target: 'tasks',
    jobIdPrefix: 'taskgen',
    conversationContext,
    startConversation,
    sourceRevision: revisions.sourceAcRevision,
    progress: { tasks: {} },
    restart: () => startTaskGeneration(projectId, { project, workspace, document }),
    retry: async (operationId, signal, reportProgress) => {
      const result = await config.taskGenerationService.generateTasks({
        project,
        workspace,
        operationId,
        instruction: startConversation.instruction,
        ...revisions,
        signal,
        delayMs: config.taskGenerationDelayMs,
        onProgress: (progress) => {
          reportProgress({ tasks: { stages: [...progress.stages] } })
        },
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
      applyProjectUpdate(config, updated)
      return updated
    },
  })
}
