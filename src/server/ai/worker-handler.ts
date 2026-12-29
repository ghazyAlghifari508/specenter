import '@tanstack/react-start/server-only'
import {
  AcGenerationExecutableInputSchema,
  BuildGenerationExecutableInputSchema,
  DesignGenerationExecutableInputSchema,
  DurableTechStackRecommendationExecutableInputSchema,
  FeatureGenerationExecutableInputSchema,
  SpecGenerationExecutableInputSchema,
  type AiOperationResultPayload,
  type DesignFrameRetry,
} from '@/schemas/ai'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { computeDiscoveryRevision, type TechStackBaseline } from '@/schemas/tech-stack'
import { createServerLogger } from '@/server/logger'
import { resolveEffectiveAccountRestriction } from '@/server/restrictions'
import {
  loadAcDocument,
  loadDesignArtifact,
  loadDesignDirection,
  loadSpecDocument,
  loadTaskArtifact,
} from '@/server/projects/workspace-records'
import { assertAiOperationAccess } from './access-policy'
import { createOperationCancellationMonitor } from './cancellation'
import {
  computePersistedStackRevision,
  parseStoredFeatureCanvas,
  requireCanonicalConfirmedDiscovery,
  resolveAuthorizedAiProject,
  resolveAuthorizedSpecProject,
  resolveAuthorizedWorkspaceProject,
  type AuthorizedAiProjectContext,
} from './context'
import {
  AiOperationError,
  classifyProviderError,
  safeFailureMessage,
  summarizeAiError,
} from './errors'
import { stableJson } from '@/lib/stable-json'
import {
  provisionalAcSize,
  type AcProvisionalDocument,
} from '@/features/ac/domain/generation/provisional-criteria'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import type { DesignProvisionalDocument } from '@/features/design/domain/generation/provisional-design'
import type { ScopeProvisionalProgress } from '@/features/feature-canvas/domain/generation/provisional-scope'
import {
  provisionalSpecSize,
  type SpecProvisionalDocument,
} from '@/features/prd/domain/generation/provisional-document'
import { createExecutionOwnerId, type ExecutionAuthority } from './execution-authority'
import { executeFeatureGeneration, resolveFeatureGenerationSource } from './feature-generation'
import {
  executeSpecDocumentGeneration,
  resolveSpecGenerationSource,
  specSourceDriftFields,
  specStaleError,
} from './spec-generation'
import { executeAcceptanceCriteriaGeneration, resolveAcGenerationSource } from './ac-generation'
import {
  executeDesignScreensGeneration,
  resolveCanonicalDesignDirection,
  resolveDesignGenerationSource,
} from './design-generation'
import { loadRetainedDesignDraft } from './design-drafts'
import { loadRetainedBuildDraft } from './build-drafts'
import {
  buildExecutableInput as buildBuildExecutableInput,
  executeBuildPlanGeneration,
  resolveBuildGenerationSource,
} from './build-generation'
import type { ExecutionHooks } from './execution'
import { createLatestProgressWriter } from './progress-writer'
import { AI_OPERATION_QUEUE, AiOperationQueuePayloadSchema } from './worker-protocol'
import {
  claimQueuedOperation,
  createPersistentExecutionHooks,
  finalizeOperationFailure,
  finalizeOperationSuccess,
  getOperationById,
  isOperationCancellationRequested,
  renewExecutionLease,
  type AiOperationRow,
} from './operations-store'
import { DEFAULT_AI_RELIABILITY_CONFIG } from './reliability-config'
import { resolveAiRuntime, type AiExecutionOverrides, type ResolvedAiRuntime } from './runtime'
import { executeTechStackRecommendationCore } from './tech-stack-operations'

const log = createServerLogger({ name: 'ai-worker' })

export interface DurableJobRunOptions {
  overrides?: AiExecutionOverrides
  /** Outer abort signal (pg-boss job signal / worker shutdown). */
  signal?: AbortSignal
  /** Execution owner identity; defaults to a unique worker identity. */
  executionOwner?: string
  /** Execution lease length; defaults to the P11 reliability default. */
  leaseMs?: number
  /** Lease heartbeat interval; defaults to the P11 reliability default. */
  heartbeatMs?: number
}

export type DurableOperationJobOutcome =
  | { status: 'completed'; operationId: string; durationMs: number }
  | {
      status: 'skipped'
      operationId: string | null
      reason: 'invalid-payload' | 'missing' | 'not-queued' | 'unsupported-type'
    }
  | { status: 'failed'; operationId: string; reason: string; durationMs: number }

interface PreparedDurableTechStackExecution {
  operation: AiOperationRow
  projectId: string
  context: AuthorizedAiProjectContext
  confirmedDiscovery: ConfirmedDiscoveryContext
  runtime: ResolvedAiRuntime
}

/**
 * Validates persisted operation state, account/project eligibility, canonical
 * context, executable input, and source revisions before claiming execution.
 */
async function prepareDurableTechStackExecution(input: {
  operation: AiOperationRow
  overrides?: AiExecutionOverrides
}): Promise<PreparedDurableTechStackExecution> {
  const operation = input.operation
  if (!operation.projectId) {
    throw new AiOperationError('invalid', 'The durable operation is missing its project.', {
      retryable: false,
    })
  }
  const parsedInput = DurableTechStackRecommendationExecutableInputSchema.safeParse(
    operation.executableInput,
  )
  if (!parsedInput.success) {
    throw new AiOperationError('invalid', 'The durable operation input is invalid.', {
      retryable: false,
    })
  }
  if (parsedInput.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The durable operation project is invalid.', {
      retryable: false,
    })
  }

  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: operation.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedAiProject(operation.accountId, operation.projectId)
  const confirmedDiscovery = requireCanonicalConfirmedDiscovery(context)
  const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)
  const stackRevision = computePersistedStackRevision(context.techStackDraft)
  if (
    parsedInput.data.expectedDiscoveryRevision !== discoveryRevision ||
    parsedInput.data.expectedStackWriteRevision !== context.row.techStackWriteRevision ||
    parsedInput.data.expectedProjectRevision !== context.row.revision ||
    parsedInput.data.expectedStackRevision !== stackRevision
  ) {
    throw new AiOperationError(
      'stale',
      'Project context changed before the queued AI operation executed.',
      { retryable: false },
    )
  }

  const runtime = resolveAiRuntime(input.overrides)
  if (runtime.modelId !== operation.modelId) {
    throw new AiOperationError(
      'configuration',
      'The configured AI model does not match the queued operation.',
      { retryable: false },
    )
  }
  return {
    operation,
    projectId: operation.projectId,
    context,
    confirmedDiscovery,
    runtime,
  }
}

function executePreparedTechStackRecommendation(input: {
  prepared: PreparedDurableTechStackExecution
  overrides?: AiExecutionOverrides
  hooks: ExecutionHooks
  signal: AbortSignal
}): Promise<TechStackBaseline> {
  const { prepared } = input
  return executeTechStackRecommendationCore({
    operationId: prepared.operation.id,
    accountId: prepared.operation.accountId,
    projectId: prepared.projectId,
    context: prepared.context,
    confirmedDiscovery: prepared.confirmedDiscovery,
    runtime: prepared.runtime,
    overrides: input.overrides,
    hooks: input.hooks,
    signal: input.signal,
  })
}

async function prepareFeatureGeneration(operation: AiOperationRow) {
  const input = FeatureGenerationExecutableInputSchema.safeParse(operation.executableInput)
  if (!input.success || input.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The Feature Generation executable input is invalid.', {
      retryable: false,
    })
  }
  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: input.data.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedAiProject(operation.accountId, input.data.projectId)
  if (stableJson(resolveFeatureGenerationSource(context).revisions) !== stableJson(input.data)) {
    throw new AiOperationError('stale', 'Feature Generation sources changed.', { retryable: false })
  }
  return context
}

async function prepareSpecGeneration(operation: AiOperationRow) {
  const input = SpecGenerationExecutableInputSchema.safeParse(operation.executableInput)
  if (!input.success || input.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The Spec generation executable input is invalid.', {
      retryable: false,
    })
  }
  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: input.data.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedSpecProject(operation.accountId, input.data.projectId)
  const source = resolveSpecGenerationSource(context)
  const document = await loadSpecDocument(input.data.projectId)
  const expected = input.data
  // Compare meaningful sources only. Project revision and canvas write
  // revision also advance for layout, collapse, viewport and equivalent saves;
  // they must not invalidate an otherwise identical generation source.
  const driftFields = specSourceDriftFields({
    expected,
    sourceRevision: source.revision,
    documentWriteRevision: document?.writeRevision ?? null,
  })
  if (driftFields.length > 0) {
    log.warn(
      { operationId: operation.id, fields: driftFields },
      'Spec generation source drift detected before execution',
    )
    throw specStaleError('Spec generation sources changed.', driftFields)
  }
  return { context, instruction: expected.instruction }
}

async function prepareAcGeneration(operation: AiOperationRow) {
  const input = AcGenerationExecutableInputSchema.safeParse(operation.executableInput)
  if (!input.success || input.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The AC generation executable input is invalid.', {
      retryable: false,
    })
  }
  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: input.data.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedWorkspaceProject(operation.accountId, input.data.projectId)
  const spec = await loadSpecDocument(input.data.projectId)
  if (
    !spec ||
    spec.id !== input.data.expectedPrdDocumentId ||
    spec.documentRevision !== input.data.expectedPrdRevision ||
    spec.meaningfulRevision !== input.data.expectedMeaningfulPrdRevision ||
    spec.writeRevision !== input.data.expectedPrdWriteRevision
  ) {
    throw new AiOperationError('stale', 'The Spec changed before AC generation executed.', {
      retryable: false,
    })
  }
  const canvas = parseStoredFeatureCanvas(context.row)
  if (!canvas || canvas.hierarchyRevision !== input.data.expectedFeatureRevision) {
    throw new AiOperationError(
      'stale',
      'The feature scope changed before AC generation executed.',
      {
        retryable: false,
      },
    )
  }
  const ac = await loadAcDocument(input.data.projectId)
  if (
    ac
      ? input.data.expectedAcWriteRevision !== ac.writeRevision
      : input.data.expectedAcWriteRevision !== undefined
  ) {
    throw new AiOperationError('stale', 'Acceptance criteria changed before generation executed.', {
      retryable: false,
    })
  }
  const source = resolveAcGenerationSource(context, spec, canvas)
  return { context, source, instruction: input.data.instruction }
}

async function prepareDesignGeneration(operation: AiOperationRow) {
  const input = DesignGenerationExecutableInputSchema.safeParse(operation.executableInput)
  if (!input.success || input.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The Design generation executable input is invalid.', {
      retryable: false,
    })
  }
  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: input.data.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedWorkspaceProject(operation.accountId, input.data.projectId)
  const spec = await loadSpecDocument(input.data.projectId)
  const ac = await loadAcDocument(input.data.projectId)
  if (!spec || !ac) {
    throw new AiOperationError('stale', 'The Design sources changed.', { retryable: false })
  }
  const directionRow = await loadDesignDirection(input.data.projectId)
  if (!directionRow) {
    throw new AiOperationError('stale', 'The Design Direction changed.', { retryable: false })
  }
  const direction = resolveCanonicalDesignDirection(context.row, directionRow.direction)
  const source = resolveDesignGenerationSource({ context, spec, ac, direction })
  const artifact = await loadDesignArtifact(input.data.projectId)
  const expected = input.data
  if (
    expected.expectedProjectRevision !== context.row.revision ||
    expected.expectedSpecDocumentId !== spec.id ||
    expected.expectedSpecDocumentRevision !== spec.documentRevision ||
    expected.expectedSpecMeaningfulRevision !== spec.meaningfulRevision ||
    expected.expectedSpecWriteRevision !== spec.writeRevision ||
    expected.expectedAcDocumentId !== ac.id ||
    expected.expectedAcRevision !== ac.revision ||
    expected.expectedAcWriteRevision !== ac.writeRevision ||
    expected.expectedAcSourcePrdRevision !== (ac.sourcePrdRevision ?? '') ||
    expected.expectedAcSourceMeaningfulPrdRevision !== (ac.sourceMeaningfulPrdRevision ?? '') ||
    expected.expectedFeatureHierarchyRevision !== source.canvas.hierarchyRevision ||
    expected.designDirectionId !== source.direction.id ||
    expected.designDirectionRevision !== source.directionRevision ||
    (artifact
      ? expected.expectedDesignWriteRevision !== artifact.writeRevision
      : expected.expectedDesignWriteRevision !== undefined)
  ) {
    throw new AiOperationError('stale', 'Design generation sources changed.', {
      retryable: false,
    })
  }
  const continuation = expected.retry
    ? { draft: await loadRetryDraft(operation, expected.retry), frameIds: expected.retry.frameIds }
    : null
  return { context, source, instruction: expected.instruction, continuation }
}

/** The retained draft a targeted retry continues, scoped to the same owner and project. */
async function loadRetryDraft(operation: AiOperationRow, retry: DesignFrameRetry) {
  const draft = await loadRetainedDesignDraft({
    accountId: operation.accountId,
    projectId: operation.projectId,
    operationId: retry.operationId,
  })
  if (!draft) {
    throw new AiOperationError('stale', 'The Design draft is no longer available.', {
      retryable: false,
    })
  }
  return draft.document
}

type PreparedExecution = (
  hooks: ExecutionHooks,
  signal: AbortSignal,
) => Promise<AiOperationResultPayload>

/**
 * Pre-claim validation for one durable Build generation:
 * ownership/access, canonical Spec/AC/Feature/Stack/Design source chain,
 * executable preconditions, absence of an existing Build artifact, and the
 * retained draft a targeted retry continues.
 */
async function prepareBuildGeneration(operation: AiOperationRow) {
  const input = BuildGenerationExecutableInputSchema.safeParse(operation.executableInput)
  if (!input.success || input.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The Build generation executable input is invalid.', {
      retryable: false,
    })
  }
  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: input.data.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedWorkspaceProject(operation.accountId, input.data.projectId)
  const spec = await loadSpecDocument(input.data.projectId)
  const ac = await loadAcDocument(input.data.projectId)
  if (!spec || !ac) {
    throw new AiOperationError('stale', 'The Build sources changed.', { retryable: false })
  }
  const designArtifact = await loadDesignArtifact(input.data.projectId)
  const designDirection = await loadDesignDirection(input.data.projectId)
  const source = resolveBuildGenerationSource({
    context,
    spec,
    ac,
    designArtifact,
    designDirection,
  })
  const artifact = await loadTaskArtifact(input.data.projectId)
  if (artifact) {
    throw new AiOperationError('conflict', 'This project already has a Build plan.', {
      retryable: false,
    })
  }
  const expected = buildBuildExecutableInput({
    source,
    context,
    ...(input.data.instruction ? { instruction: input.data.instruction } : {}),
    ...(input.data.retry ? { retry: input.data.retry } : {}),
  })
  if (stableJson(expected) !== stableJson(input.data)) {
    throw new AiOperationError('stale', 'Build generation sources changed.', {
      retryable: false,
    })
  }
  const { instruction, retry } = input.data
  if (!retry) return { context, source, instruction, continuation: null }
  const draft = await loadRetainedBuildDraft({
    accountId: operation.accountId,
    projectId: operation.projectId,
    operationId: retry.operationId,
  })
  if (!draft) {
    throw new AiOperationError('stale', 'The Build draft is no longer available.', {
      retryable: false,
    })
  }
  return {
    context,
    source,
    instruction,
    continuation: { draft: draft.document, featureIds: retry.featureIds },
  }
}

async function prepareExecution(
  operation: AiOperationRow,
  overrides?: AiExecutionOverrides,
): Promise<PreparedExecution> {
  if (operation.operationType === 'tech-stack.generate-features') {
    const context = await prepareFeatureGeneration(operation)
    const runtime = resolveAiRuntime(overrides)
    if (runtime.modelId !== operation.modelId || runtime.provider !== operation.provider) {
      throw new AiOperationError(
        'configuration',
        'The configured AI model does not match the queued operation.',
        { retryable: false },
      )
    }
    return async (hooks, signal) => {
      const progressWriter = createLatestProgressWriter<ScopeProvisionalProgress>(
        async (provisional) => {
          await hooks.onProgress?.(operation.id, { features: provisional })
        },
      )
      try {
        const result = await executeFeatureGeneration({
          operationId: operation.id,
          context,
          runtime,
          overrides,
          hooks,
          signal,
          onProvisional: (provisional) => progressWriter.push(provisional),
        })
        await prepareFeatureGeneration(operation)
        return { operationType: 'tech-stack.generate-features', result }
      } finally {
        await progressWriter.flush()
      }
    }
  }
  if (operation.operationType === 'spec.generate-document') {
    const prepared = await prepareSpecGeneration(operation)
    const runtime = resolveAiRuntime(overrides)
    if (runtime.modelId !== operation.modelId || runtime.provider !== operation.provider) {
      throw new AiOperationError(
        'configuration',
        'The configured AI model does not match the queued operation.',
        { retryable: false },
      )
    }
    return async (hooks, signal) => {
      // Provisional snapshots are persisted through the fenced execution hook.
      // They are a preview only; acceptance still re-verifies every source.
      const progressWriter = createLatestProgressWriter<SpecProvisionalDocument>(
        async (provisional) => {
          await hooks.onProgress?.(operation.id, { prd: provisional })
        },
        { measure: provisionalSpecSize },
      )
      try {
        const result = await executeSpecDocumentGeneration({
          operationId: operation.id,
          context: prepared.context,
          runtime,
          overrides,
          hooks,
          signal,
          ...(prepared.instruction ? { instruction: prepared.instruction } : {}),
          onProvisional: (provisional) => progressWriter.push(provisional),
        })
        // No post-execution source re-check: a validated provider result is never
        // discarded here. Canonical acceptance re-verifies the captured source,
        // and a rejected result stays recoverable without another provider call.
        return { operationType: 'spec.generate-document', result }
      } finally {
        await progressWriter.flush()
      }
    }
  }
  if (operation.operationType === 'ac.generate-criteria') {
    const prepared = await prepareAcGeneration(operation)
    const runtime = resolveAiRuntime(overrides)
    if (runtime.modelId !== operation.modelId || runtime.provider !== operation.provider) {
      throw new AiOperationError(
        'configuration',
        'The configured AI model does not match the queued operation.',
        { retryable: false },
      )
    }
    return async (hooks, signal) => {
      const progressWriter = createLatestProgressWriter<AcProvisionalDocument>(
        async (provisional) => {
          await hooks.onProgress?.(operation.id, { ac: provisional })
        },
        { measure: provisionalAcSize },
      )
      try {
        const result = await executeAcceptanceCriteriaGeneration({
          operationId: operation.id,
          context: prepared.context,
          source: prepared.source,
          runtime,
          overrides,
          hooks,
          signal,
          ...(prepared.instruction ? { instruction: prepared.instruction } : {}),
          onProvisional: (provisional) => progressWriter.push(provisional),
        })
        // No post-execution source re-check: canonical acceptance re-verifies the
        // captured source, so a validated result is never discarded here.
        return { operationType: 'ac.generate-criteria', result }
      } finally {
        await progressWriter.flush()
      }
    }
  }
  if (operation.operationType === 'design.generate-screens') {
    const prepared = await prepareDesignGeneration(operation)
    const runtime = resolveAiRuntime(overrides)
    if (runtime.modelId !== operation.modelId || runtime.provider !== operation.provider) {
      throw new AiOperationError(
        'configuration',
        'The configured AI model does not match the queued operation.',
        { retryable: false },
      )
    }
    return async (hooks, signal) => {
      const progressWriter = createLatestProgressWriter<DesignProvisionalDocument>(
        async (provisional) => {
          await hooks.onProgress?.(operation.id, { design: provisional })
        },
      )
      try {
        const result = await executeDesignScreensGeneration({
          operationId: operation.id,
          context: prepared.context,
          source: prepared.source,
          runtime,
          overrides,
          hooks,
          signal,
          ...(prepared.instruction ? { instruction: prepared.instruction } : {}),
          ...(prepared.continuation ? { continuation: prepared.continuation } : {}),
          onProvisional: (provisional) => progressWriter.push(provisional),
        })
        // No post-execution source re-check: canonical acceptance re-verifies the
        // captured source, so validated screens are never discarded here.
        return { operationType: 'design.generate-screens', result }
      } finally {
        await progressWriter.flush()
      }
    }
  }
  if (operation.operationType === 'build.generate-plan') {
    const prepared = await prepareBuildGeneration(operation)
    const runtime = resolveAiRuntime(overrides)
    if (runtime.modelId !== operation.modelId || runtime.provider !== operation.provider) {
      throw new AiOperationError(
        'configuration',
        'The configured AI model does not match the queued operation.',
        { retryable: false },
      )
    }
    return async (hooks, signal) => {
      const progressWriter = createLatestProgressWriter<BuildProvisionalDocument>(
        async (provisional) => {
          await hooks.onProgress?.(operation.id, { build: provisional })
        },
      )
      try {
        const result = await executeBuildPlanGeneration({
          operationId: operation.id,
          context: prepared.context,
          source: prepared.source,
          runtime,
          overrides,
          hooks,
          signal,
          ...(prepared.instruction ? { instruction: prepared.instruction } : {}),
          ...(prepared.continuation ? { continuation: prepared.continuation } : {}),
          onProvisional: (provisional) => progressWriter.push(provisional),
        })
        // No post-execution source re-check: canonical acceptance re-verifies the
        // captured source, so validated tasks are never discarded here.
        return { operationType: 'build.generate-plan', result }
      } finally {
        await progressWriter.flush()
      }
    }
  }
  const prepared = await prepareDurableTechStackExecution({ operation, overrides })
  return async (hooks, signal) => ({
    operationType: 'tech-stack.recommend-stack',
    result: await executePreparedTechStackRecommendation({ prepared, overrides, hooks, signal }),
  })
}

type FailedDurableJobOutcome = Extract<DurableOperationJobOutcome, { status: 'failed' }>

async function failDurableOperation(
  operationId: string,
  error: unknown,
  authority?: ExecutionAuthority,
): Promise<FailedDurableJobOutcome> {
  const normalized = classifyProviderError(error)
  const reason = normalized.reason
  try {
    await finalizeOperationFailure(
      operationId,
      {
        code: reason,
        message: safeFailureMessage(reason),
        ...(normalized.detail ? { detail: normalized.detail } : {}),
      },
      authority,
    )
  } catch (finalizeError) {
    log.error(
      { operationId, error: summarizeAiError(finalizeError) },
      'Failed to finalize durable AI operation failure',
    )
    return { status: 'failed', operationId, reason: 'unavailable', durationMs: 0 }
  }
  return { status: 'failed', operationId, reason, durationMs: 0 }
}

interface LeaseHeartbeatHandle {
  stop(): void
}

/**
 * Renews the execution lease while the provider request is active. A failed
 * renewal means ownership was lost (another generation owns the operation), so
 * the in-flight provider request is aborted. Transient database errors are
 * retried until the lease itself expires.
 */
function startLeaseHeartbeat(input: {
  operationId: string
  authority: ExecutionAuthority
  leaseMs: number
  heartbeatMs: number
  onOwnershipLost: (error: AiOperationError) => void
}): LeaseHeartbeatHandle {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let inFlight = false

  const schedule = () => {
    if (stopped) return
    timer = setTimeout(() => {
      timer = null
      void tick()
    }, input.heartbeatMs)
  }

  const tick = async () => {
    if (stopped || inFlight) return
    inFlight = true
    try {
      const renewed = await renewExecutionLease({
        operationId: input.operationId,
        authority: input.authority,
        leaseMs: input.leaseMs,
      })
      if (!renewed && !stopped) {
        input.onOwnershipLost(
          new AiOperationError('conflict', 'This AI execution is no longer owned by the worker.', {
            retryable: false,
          }),
        )
        return
      }
    } catch (error) {
      // Keep retrying: a transient database failure does not prove ownership
      // loss, and the lease expiry remains the authoritative boundary.
      log.warn(
        { operationId: input.operationId, error: summarizeAiError(error) },
        'AI execution lease renewal failed',
      )
    } finally {
      inFlight = false
      schedule()
    }
  }

  schedule()
  return {
    stop() {
      stopped = true
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    },
  }
}

/**
 * Executes one durable AI operation job:
 * load -> validate executable state/eligibility/context/revisions -> atomically
 * claim with execution ownership -> deliver cancellation -> execute shared
 * structured boundary under a renewed lease -> persist result/usage -> finalize
 * terminal state with fencing. Duplicate delivery and pre-cancelled operations
 * are skipped without re-running the provider call.
 */
export async function runDurableAiOperationJob(
  rawPayload: unknown,
  options: DurableJobRunOptions = {},
): Promise<DurableOperationJobOutcome> {
  const parsedPayload = AiOperationQueuePayloadSchema.safeParse(rawPayload)
  if (!parsedPayload.success) {
    log.warn({ reason: 'invalid-payload' }, 'Rejected invalid AI operation job payload')
    return { status: 'skipped', operationId: null, reason: 'invalid-payload' }
  }
  const operationId = parsedPayload.data.operationId

  const operation = await getOperationById(operationId)
  if (!operation) {
    log.warn({ operationId }, 'AI operation job references a missing operation')
    return { status: 'skipped', operationId, reason: 'missing' }
  }
  if (operation.executionMode !== 'worker') {
    log.warn({ operationId }, 'AI operation job references a non-worker operation')
    return { status: 'skipped', operationId, reason: 'unsupported-type' }
  }
  if (
    operation.operationType !== 'tech-stack.recommend-stack' &&
    operation.operationType !== 'tech-stack.generate-features' &&
    operation.operationType !== 'spec.generate-document' &&
    operation.operationType !== 'ac.generate-criteria' &&
    operation.operationType !== 'design.generate-screens' &&
    operation.operationType !== 'build.generate-plan'
  ) {
    await finalizeOperationFailure(operationId, {
      code: 'unavailable',
      message: safeFailureMessage('unavailable'),
    }).catch(() => null)
    return { status: 'skipped', operationId, reason: 'unsupported-type' }
  }
  if (operation.status !== 'queued') {
    log.info(
      { operationId, status: operation.status },
      'Skipped AI operation job because the operation is not queued',
    )
    return { status: 'skipped', operationId, reason: 'not-queued' }
  }

  // Queued execution eligibility: a restriction applied after registration
  // prevents the provider call. Attempt history and accepted artifacts are
  // preserved; only the operation's terminal state is finalized.
  const restriction = await resolveEffectiveAccountRestriction(operation.accountId)
  if (restriction) {
    await finalizeOperationFailure(operationId, {
      code: 'restricted',
      message: safeFailureMessage('restricted'),
    }).catch(() => null)
    log.warn(
      { operationId, restrictionId: restriction.id },
      'Skipped AI operation job for a restricted account',
    )
    return { status: 'failed', operationId, reason: 'restricted', durationMs: 0 }
  }

  let execute: PreparedExecution
  try {
    execute = await prepareExecution(operation, options.overrides)
  } catch (error) {
    log.warn(
      { operationId, error: summarizeAiError(error) },
      'Durable AI operation failed pre-claim validation',
    )
    return failDurableOperation(operationId, error)
  }

  const leaseMs = options.leaseMs ?? DEFAULT_AI_RELIABILITY_CONFIG.executionLeaseMs
  const heartbeatMs = options.heartbeatMs ?? DEFAULT_AI_RELIABILITY_CONFIG.heartbeatIntervalMs
  const owner = options.executionOwner ?? createExecutionOwnerId('worker')
  const claimed = await claimQueuedOperation(operationId, { owner, leaseMs })
  if (!claimed) {
    log.info(
      { operationId },
      'Skipped AI operation job because the operation was claimed or cancelled',
    )
    return { status: 'skipped', operationId, reason: 'not-queued' }
  }
  const authority: ExecutionAuthority = {
    owner,
    generation: claimed.executionGeneration,
  }

  const startedAt = Date.now()
  const ownershipAbort = new AbortController()
  const monitor = createOperationCancellationMonitor(operationId, {
    onError: (error) => {
      log.warn(
        { operationId, error: summarizeAiError(error) },
        'AI operation cancellation poll failed',
      )
    },
  })
  const heartbeat = startLeaseHeartbeat({
    operationId,
    authority,
    leaseMs,
    heartbeatMs,
    onOwnershipLost: (error) => {
      log.warn(
        { operationId, executionGeneration: authority.generation },
        'AI execution ownership lost; aborting provider request',
      )
      if (!ownershipAbort.signal.aborted) ownershipAbort.abort(error)
    },
  })
  const executionSignal = options.signal
    ? AbortSignal.any([monitor.signal, ownershipAbort.signal, options.signal])
    : AbortSignal.any([monitor.signal, ownershipAbort.signal])
  const hooks = createPersistentExecutionHooks(authority)
  try {
    const result = await execute(hooks, executionSignal)

    if (await isOperationCancellationRequested(operationId)) {
      await finalizeOperationFailure(
        operationId,
        {
          code: 'cancelled',
          message: safeFailureMessage('cancelled'),
        },
        authority,
      )
      return {
        status: 'failed',
        operationId,
        reason: 'cancelled',
        durationMs: Math.max(0, Date.now() - startedAt),
      }
    }

    const finalized = await finalizeOperationSuccess(operationId, result, authority)
    const durationMs = Math.max(0, Date.now() - startedAt)
    if (finalized) {
      log.info(
        {
          operationId,
          operationType: claimed.operationType,
          modelId: claimed.modelId,
          attemptCount: finalized.attemptCount,
          durationMs,
          status: 'succeeded',
        },
        'Durable AI operation completed',
      )
      return { status: 'completed', operationId, durationMs }
    }

    const current = await getOperationById(operationId)
    if (current?.status === 'cancelled' || current?.status === 'cancellation_requested') {
      await finalizeOperationFailure(
        operationId,
        {
          code: 'cancelled',
          message: safeFailureMessage('cancelled'),
        },
        authority,
      )
      return { status: 'failed', operationId, reason: 'cancelled', durationMs }
    }
    if (current?.status === 'succeeded') {
      return { status: 'completed', operationId, durationMs }
    }
    log.warn(
      { operationId, status: current?.status ?? 'missing' },
      'Durable AI operation could not finalize success',
    )
    return { status: 'failed', operationId, reason: 'conflict', durationMs }
  } catch (error) {
    const durationMs = Math.max(0, Date.now() - startedAt)
    if (ownershipAbort.signal.aborted) {
      return { status: 'failed', operationId, reason: 'ownership-lost', durationMs }
    }
    if (options.signal?.aborted) {
      // Worker shutdown interrupted an active provider attempt. Leave the
      // operation nonterminal with its attempt evidence; the recovery
      // coordinator decides between safe redispatch and an honest
      // interrupted outcome instead of pretending the provider stopped.
      log.warn(
        { operationId, durationMs, executionGeneration: authority.generation },
        'AI worker shutdown interrupted an active execution',
      )
      return { status: 'failed', operationId, reason: 'interrupted', durationMs }
    }
    const outcome = await failDurableOperation(operationId, error, authority)
    log.warn(
      {
        operationId,
        operationType: claimed.operationType,
        modelId: claimed.modelId,
        durationMs,
        status: 'failed',
        error: summarizeAiError(error),
      },
      'Durable AI operation failed',
    )
    return { ...outcome, durationMs }
  } finally {
    heartbeat.stop()
    monitor.stop()
  }
}

export { AI_OPERATION_QUEUE }
