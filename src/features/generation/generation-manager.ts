import type { QueryClient } from '@tanstack/react-query'
import type {
  FeatureHierarchyNode,
  InitialPrdHandoff,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeCoverage, validateAcWorkspace } from '@/features/ac/domain/criteria'
import { detectWorkspaceDrift } from '@/features/ac/domain/drift'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import {
  hasCommittedAcceptanceCriteria,
  hasCommittedDesign,
  hasCommittedTasks,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { hasCommittedPrd } from '@/features/projects/domain/project-lifecycle'
import { projectQueryKeys } from '@/features/projects/hooks/use-projects'
import {
  appendProjectAssistantMessage,
  createProjectAssistantConversation,
  migrateProjectAssistantConversations,
} from '@/features/project-assistant/domain/project-assistant'
import { getActiveProjectAssistantConversation } from '@/features/project-assistant/domain/proposals'
import type { AcWorkspaceState } from '@/schemas/ac'
import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'
import type {
  AcceptanceCriteriaGenerationResult,
  PrdDocument,
  ProjectPrdWorkspaceState,
} from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantState,
} from '@/schemas/project-assistant'
import type { TaskGenerationResult } from '@/schemas/task'
import type {
  AcceptanceCriteriaGenerationService,
  AcGenerationOutcome,
} from '@/services/acceptance-criteria-generation'
import type { DesignGenerationService } from '@/services/design-generation'
import type { PrdGenerationOutcome, PrdGenerationService } from '@/services/prd-generation'
import type { ProjectService } from '@/services/projects'
import type { TaskGenerationService } from '@/services/task-generation'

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

export interface GenerationProgress {
  prd?: { handoff: InitialPrdHandoff }
  ac?: { result: AcceptanceCriteriaGenerationResult }
  design?: { stage?: string; frames: { id: string; name: string }[] }
  tasks?: { phases?: { id: string; title: string }[]; stages?: string[] }
}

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
  projectService: ProjectService
  queryClient: QueryClient | null
  prdGenerationService: PrdGenerationService
  acGenerationService: AcceptanceCriteriaGenerationService
  designGenerationService: DesignGenerationService
  taskGenerationService: TaskGenerationService
  planTier?: string
  prdDelayMs?: number
  acDelayMs?: number
  designGenerationDelayMs?: number
  taskGenerationDelayMs?: number
  simulatePrdOutcome?: PrdGenerationOutcome
  simulateAcOutcome?: AcGenerationOutcome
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
  saveResult?: (result: unknown, operationId: string) => Promise<void>
  completionMessage?: string
  startMessage?: string
  completedAssistant?: boolean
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
const CONFIGS = new Map<string, GenerationProjectConfig>()
const ASSISTANT_QUEUES = new Map<string, Promise<void>>()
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

function persistActiveOperations(projectId: string, state: ProjectGenerationState): void {
  if (!storageAvailable()) return
  try {
    const active = Object.values(state.internals)
      .filter((item): item is InternalOperation => Boolean(item))
      .filter((item) => isActiveStatus(item.snapshot.status))
      .map((item) => ({
        target: item.snapshot.target,
        operationId: item.snapshot.operationId,
        status: item.snapshot.status,
        startedAt: item.snapshot.startedAt,
      }))
    const key = `${STORAGE_PREFIX}${projectId}`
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
  const key = `${STORAGE_PREFIX}${projectId}`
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
        !['prd', 'ac', 'design', 'tasks'].includes(entry.target)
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
  if (existingConfig && existingConfig.queryClient !== config.queryClient) {
    // A new query client means a fresh application (or test) session.
    const state = getState(projectId)
    for (const internal of Object.values(state.internals)) {
      internal?.controller?.abort()
    }
    state.internals = {}
    state.operations = {}
    recoverInterruptedOperations(projectId)
    emit(projectId)
  } else if (!existingConfig) {
    recoverInterruptedOperations(projectId)
  }
  CONFIGS.set(projectId, config)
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

export function hasRecoverableGeneration(
  operation: GenerationTargetOperation | undefined,
): boolean {
  return Boolean(operation)
}

function getCachedProject(config: GenerationProjectConfig): ProjectRecord | null {
  const cached = config.queryClient?.getQueryData<ProjectRecord>(
    projectQueryKeys.detail(config.ownerId, config.projectId),
  )
  return cached?.id === config.projectId ? cached : null
}

function applyProjectUpdate(config: GenerationProjectConfig, updated: ProjectRecord): void {
  if (!config.queryClient) return
  config.queryClient.setQueryData<ProjectRecord>(
    projectQueryKeys.detail(config.ownerId, updated.id),
    updated,
  )
}

async function resolveLatestProject(
  config: GenerationProjectConfig,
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

function appendAssistantEvent(
  config: GenerationProjectConfig,
  input: {
    target: GenerationTarget
    operationId: string
    phase: 'start' | 'complete'
    content: string
  },
): Promise<void> {
  const key = config.projectId
  const previous = ASSISTANT_QUEUES.get(key) ?? Promise.resolve()
  const next = previous
    .catch(() => undefined)
    .then(async () => {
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
          input.target,
        )

      const alreadyRecorded = migrated.conversations.some((conversation) =>
        conversation.messages.some(
          (message) =>
            message.generationOperationId === input.operationId &&
            message.generationPhase === input.phase,
        ),
      )
      if (alreadyRecorded) return

      let state: ProjectAssistantState = migrated
      if (!getActiveProjectAssistantConversation(state)) {
        state = createProjectAssistantConversation(state, input.target)
      }
      const conversation = getActiveProjectAssistantConversation(state)
      if (!conversation) return
      const messageId = `gen_${input.operationId}_${input.phase}`
      const nextState = appendProjectAssistantMessage(state, conversation.id, {
        id: messageId,
        role: 'assistant',
        content: input.content,
        createdAt: nowIso(),
        target: input.target,
        generationOperationId: input.operationId,
        generationPhase: input.phase,
      })
      try {
        const updated = await config.projectService.saveProjectAssistantState({
          ownerId: config.ownerId,
          projectId,
          projectAssistantState: nextState,
        })
        applyProjectUpdate(config, updated)
      } catch {
        // Generation progress must not fail because a conversation write failed.
      }
    })
  ASSISTANT_QUEUES.set(key, next)
  return next
}

function mapFailureKind(code: unknown): GenerationFailureKind {
  if (code === 'insufficient-usage') return 'insufficient-usage'
  if (code === 'offline' || code === 'network-interrupted') return 'offline'
  if (code === 'not-applicable' || code === 'missing-prerequisites') return 'precondition'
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

  // Start message is idempotent per operation id.
  if (internal.startMessage) {
    void appendAssistantEvent(config, {
      target,
      operationId,
      phase: 'start',
      content: internal.startMessage,
    })
  }

  const reportProgress = (progress: GenerationProgress) => {
    if (controller.signal.aborted) return
    const current = state.internals[target]
    if (!current || current.snapshot.operationId !== operationId) return
    updateOperation(projectId, target, { progress })
  }

  try {
    updateOperation(projectId, target, {
      status: 'generating',
      error: undefined,
      failureKind: undefined,
      canUpgrade: undefined,
      progress: internal.snapshot.progress,
    })

    let result: unknown
    if (internal.pendingResult !== undefined) {
      result = internal.pendingResult
    } else {
      if (!internal.retry) throw new Error('Generation request is unavailable.')
      result = await internal.retry(operationId, controller.signal, reportProgress)
    }

    if (controller.signal.aborted) {
      return
    }
    const current = state.internals[target]
    if (!current || current.snapshot.operationId !== operationId) return

    updateOperation(projectId, target, { status: 'saving' })
    if (!internal.saveResult) throw new Error('Generation could not be saved.')

    try {
      await internal.saveResult(result, operationId)
    } catch (saveError) {
      if (controller.signal.aborted) return
      internal.pendingResult = result
      updateOperation(projectId, target, {
        status: 'failed',
        failureKind: 'save-failed',
        error:
          saveError instanceof Error && saveError.message
            ? `${saveError.message} Retry save.`
            : 'The generated result could not be saved. Retry save.',
      })
      return
    }

    if (controller.signal.aborted) return
    internal.pendingResult = undefined
    updateOperation(projectId, target, {
      status: 'completed',
      failureKind: undefined,
      error: undefined,
    })
    if (internal.completionMessage && !internal.completedAssistant) {
      internal.completedAssistant = true
      void appendAssistantEvent(config, {
        target,
        operationId,
        phase: 'complete',
        content: internal.completionMessage,
      })
    }
  } catch (caught) {
    if (controller.signal.aborted) {
      if (state.internals[target]?.snapshot.operationId === operationId) {
        updateOperation(projectId, target, {
          status: 'cancelled',
          failureKind: undefined,
          error: 'Generation cancelled.',
        })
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
      return
    }
    updateOperation(projectId, target, {
      status: 'failed',
      failureKind: mapFailureKind(code),
      canUpgrade: errorCanUpgrade(caught),
      error:
        caught instanceof Error && caught.message
          ? caught.message
          : "Couldn't complete generation.",
    })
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
    startMessage: string
    completionMessage: string
    sourceRevision?: string
    progress?: GenerationProgress
    retry: (
      operationId: string,
      signal: AbortSignal,
      reportProgress: GenerationReporter,
    ) => Promise<unknown>
    saveResult: (result: unknown, operationId: string) => Promise<void>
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
    startMessage: args.startMessage,
    completionMessage: args.completionMessage,
    retry: async (opId, signal, reportProgress) => args.retry(opId, signal, reportProgress),
    saveResult: args.saveResult,
  }
  setNewOperation(projectId, internal)
  void executeOperation(projectId, args.target, operationId)
  return { ok: true }
}

export async function retryGeneration(
  projectId: string,
  target: GenerationTarget,
): Promise<StartGenerationResult> {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return { ok: false, error: 'Nothing to retry.' }
  if (isActiveStatus(internal.snapshot.status)) return { ok: true, alreadyRunning: true }
  const operationId = internal.snapshot.operationId
  internal.completedAssistant = false
  updateOperation(projectId, target, {
    status: 'preparing',
    error: undefined,
    failureKind: undefined,
    canUpgrade: undefined,
  })
  void executeOperation(projectId, target, operationId)
  return { ok: true }
}

export function cancelGeneration(projectId: string, target: GenerationTarget): void {
  const state = getState(projectId)
  const internal = state.internals[target]
  if (!internal) return
  if (!isActiveStatus(internal.snapshot.status)) return
  internal.controller?.abort()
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

export function resetAllGenerationState(): void {
  for (const state of STATES.values()) {
    for (const internal of Object.values(state.internals)) {
      internal?.controller?.abort()
    }
  }
  STATES.clear()
  CONFIGS.clear()
  ASSISTANT_QUEUES.clear()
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
}

export function startSpecGeneration(
  projectId: string,
  args: StartSpecGenerationArgs,
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) return { ok: false, error: 'Generation is not ready for this project yet.' }
  if (hasCommittedPrd(args.project)) {
    return { ok: false, error: 'This project already has a Spec.' }
  }
  const { project, canvasState } = args
  const sourceRevision = canvasState.hierarchyRevision
  return beginOperation(projectId, {
    target: 'prd',
    jobIdPrefix: 'prdgen',
    startMessage: 'Generate the Spec from the confirmed project scope.',
    completionMessage: 'Spec generated.',
    sourceRevision,
    retry: async (_operationId, signal, reportProgress) => {
      const handoff = await config.prdGenerationService.generateInitialPrd({
        project,
        canvasState,
        planTier: config.planTier,
        signal,
        delayMs: config.prdDelayMs,
        simulateOutcome: config.simulatePrdOutcome,
        onProgress: (partial) => reportProgress({ prd: { handoff: partial } }),
      })
      if (handoff.projectId !== project.id || handoff.hierarchyRevision !== sourceRevision) {
        throw new GenerationSourceChangedError(
          'The project scope changed during Spec generation. Your latest scope was preserved.',
        )
      }
      return handoff
    },
    saveResult: async (result) => {
      const handoff = result as InitialPrdHandoff
      const latest = await resolveLatestProject(config)
      if (
        latest?.featureCanvasState &&
        latest.featureCanvasState.hierarchyRevision !== sourceRevision
      ) {
        throw new GenerationSourceChangedError(
          'The project scope changed during Spec generation. Your latest scope was preserved.',
        )
      }
      if (latest && hasCommittedPrd(latest)) {
        return
      }
      const updated = await config.projectService.completeFeaturesAndGeneratePrd({
        ownerId: config.ownerId,
        projectId,
        featureCanvasState: canvasState,
        initialPrdHandoff: handoff,
      })
      applyProjectUpdate(config, updated)
    },
  })
}

export interface StartAcGenerationArgs {
  prdWorkspaceState: ProjectPrdWorkspaceState
}

export function startAcGeneration(
  projectId: string,
  args: StartAcGenerationArgs,
): StartGenerationResult {
  const config = CONFIGS.get(projectId)
  if (!config) return { ok: false, error: 'Generation is not ready for this project yet.' }
  const { prdWorkspaceState } = args
  const document = prdWorkspaceState.document
  const sourceRevision = document.documentRevision
  return beginOperation(projectId, {
    target: 'ac',
    jobIdPrefix: 'acgen',
    startMessage: 'Generate acceptance criteria from the current Spec.',
    completionMessage: 'Acceptance criteria generated.',
    sourceRevision,
    retry: async (operationId, signal, reportProgress) => {
      const project = await resolveLatestProject(config)
      if (!project) throw new Error('Project no longer exists.')
      const result = await config.acGenerationService.generateAcceptanceCriteria({
        operationId,
        project,
        document,
        planTier: config.planTier,
        signal,
        delayMs: config.acDelayMs,
        simulateOutcome: config.simulateAcOutcome,
        onProgress: (partial) => reportProgress({ ac: { result: partial } }),
      })
      if (
        result.projectId !== project.id ||
        result.sourcePrdRevision !== document.documentRevision ||
        result.sourceMeaningfulPrdRevision !== document.meaningfulRevision
      ) {
        throw new GenerationSourceChangedError(
          'The Spec or project changed during generation. Your Spec was preserved.',
        )
      }
      return result
    },
    saveResult: async (result) => {
      const latest = await resolveLatestProject(config)
      if (latest && hasCommittedAcceptanceCriteria(latest)) {
        return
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
        acGenerationResult: result as AcceptanceCriteriaGenerationResult,
      })
      applyProjectUpdate(config, updated)
    },
  })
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
  // Prefer real screen names once the generator reports them; until then derive
  // skeleton frame titles from the confirmed feature hierarchy.
  const skeletonFrames = deriveDesignSkeletonFrames(project)
  return beginOperation(projectId, {
    target: 'design',
    jobIdPrefix: 'designgen',
    startMessage: 'Generate the design from the current Spec and acceptance criteria.',
    completionMessage: 'Design generated.',
    sourceRevision,
    progress: { design: { frames: skeletonFrames } },
    retry: async (operationId, signal, reportProgress) => {
      let frames = skeletonFrames
      const result = await config.designGenerationService.generateDesign({
        operationId,
        project,
        document,
        acWorkspace,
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
      const latest = await resolveLatestProject(config)
      if (latest && hasCommittedDesign(latest)) {
        throw new GenerationArtifactExistsError(
          'A design artifact already exists for this project. The existing design was preserved.',
        )
      }
      if (latest?.designGenerationResult) return
      const updated = await config.projectService.saveDesignGenerationResult({
        ownerId: config.ownerId,
        projectId,
        result: result as ProjectDesignArtifact,
      })
      applyProjectUpdate(config, updated)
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
  return beginOperation(projectId, {
    target: 'tasks',
    jobIdPrefix: 'taskgen',
    startMessage: 'Generate the Build plan from the confirmed Spec and acceptance criteria.',
    completionMessage: 'Build plan generated.',
    sourceRevision: revisions.sourceAcRevision,
    progress: { tasks: {} },
    retry: async (operationId, signal, reportProgress) => {
      const result = await config.taskGenerationService.generateTasks({
        project,
        workspace,
        operationId,
        ...revisions,
        signal,
        delayMs: config.taskGenerationDelayMs,
        onProgress: (progress) => {
          reportProgress({ tasks: { stages: [...progress.stages] } })
        },
      })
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
    },
  })
}

export type SkeletonFeatureNode = FeatureHierarchyNode
export type SkeletonScreen = Pick<DesignScreen, 'id' | 'name'>
