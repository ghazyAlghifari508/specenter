import '@tanstack/react-start/server-only'
import type { z } from 'zod'
import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm'
import { getDatabase } from '@/db'
import { executionOperations } from '@/db/schema'
import {
  AiFailureReasonSchema,
  type OperationProgress,
  StartFeatureGenerationInputSchema,
  DurableTechStackRecommendationExecutableInputSchema,
  StartDurableTechStackRecommendationInputSchema,
  type AiOperationFailure,
  type AiOperationType,
  type StartDurableTechStackRecommendationInput,
  type StartDurableTechStackRecommendationResult,
} from '@/schemas/ai'
import { stableJson } from '@/lib/stable-json'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { computeDiscoveryRevision } from '@/schemas/tech-stack'
import { createServerLogger } from '@/server/logger'
import { assertAiOperationAccess } from './access-policy'
import {
  assertTransientPayloadWithinLimit,
  computePersistedStackRevision,
  requireCanonicalConfirmedDiscovery,
  resolveAuthorizedAiProject,
  sha256Fingerprint,
  techStackSourceRevisions,
  type AuthorizedAiProjectContext,
} from './context'
import {
  isAcceptedFeatureCanvasCurrent,
  resolveFeatureGenerationSource,
} from './feature-generation'
import { AiOperationError, safeFailureMessage, summarizeAiError, toAiFailure } from './errors'
import {
  findLatestOperationForFingerprint,
  resolveIdempotentOperationId,
} from './operation-identity'
import { recoverableOperationProgress } from './operation-progress'
import {
  finalizeOperationFailure,
  getOperationById,
  recordDispatchAttempt,
  setOperationWorkerJobId,
  type AiOperationRow,
} from './operations-store'
import { registerOperationWithCommercialUsage } from '@/server/billing/operation-usage'
import { enqueueAiOperation } from './queue'
import { DEFAULT_AI_RELIABILITY_CONFIG } from './reliability-config'
import { resolveAiRuntime, type AiExecutionOverrides } from './runtime'
import { authenticateAiInput } from './transport-helpers'

const log = createServerLogger({ name: 'ai-durable' })

const DURABLE_OPERATION_TYPE: AiOperationType = 'tech-stack.recommend-stack'

function failureForOperation(row: AiOperationRow): AiOperationFailure {
  const parsed = row.errorCode !== null ? AiFailureReasonSchema.safeParse(row.errorCode) : null
  const reason = parsed?.success
    ? parsed.data
    : row.status === 'cancelled'
      ? 'cancelled'
      : 'unavailable'
  return {
    ok: false,
    reason,
    message: safeFailureMessage(reason),
    operationId: row.id,
  }
}

function canReuseExistingOperation(
  existing: AiOperationRow | null,
  input: {
    accountId: string
    projectId: string
    requestFingerprint: string
    operationType: AiOperationType
  },
): boolean {
  return Boolean(
    existing &&
    existing.accountId === input.accountId &&
    existing.projectId === input.projectId &&
    existing.operationType === input.operationType &&
    existing.executionMode === 'worker' &&
    existing.requestFingerprint === input.requestFingerprint,
  )
}

function resolveCanonicalDiscoveryInput(
  context: AuthorizedAiProjectContext,
  confirmedDiscovery: ConfirmedDiscoveryContext,
):
  | { ok: true; confirmedDiscovery: ConfirmedDiscoveryContext }
  | { ok: false; failure: AiOperationFailure } {
  const canonical = requireCanonicalConfirmedDiscovery(context)
  if (stableJson(canonical) !== stableJson(confirmedDiscovery)) {
    return {
      ok: false,
      failure: {
        ok: false,
        reason: 'stale',
        message: safeFailureMessage('stale'),
      },
    }
  }
  return { ok: true, confirmedDiscovery: canonical }
}

export type DurableEnqueue = (operationId: string) => Promise<string | null>

/**
 * Resolves an already-existing pg-boss job for an operation. Dispatch is
 * idempotent by operation id, so a null send result is reconciled instead of
 * being treated as proof that no usable job exists.
 */
export type DurableJobLookup = (operationId: string) => Promise<{ id: string } | null>

async function defaultDurableJobLookup(operationId: string): Promise<{ id: string } | null> {
  const { getWebAiOperationQueuePort } = await import('./queue')
  const port = await getWebAiOperationQueuePort()
  const job = await port.getJob(operationId)
  return job ? { id: job.id } : null
}

export async function startDurableTechStackRecommendationForAccount(
  accountId: string,
  input: StartDurableTechStackRecommendationInput,
  overrides?: AiExecutionOverrides,
  enqueue: DurableEnqueue = enqueueAiOperation,
): Promise<StartDurableTechStackRecommendationResult> {
  const operationId = input.operationId ?? globalThis.crypto.randomUUID()
  try {
    assertTransientPayloadWithinLimit({ confirmedDiscovery: input.confirmedDiscovery })
    const context = await resolveAuthorizedAiProject(accountId, input.projectId)
    const canonicalInput = resolveCanonicalDiscoveryInput(context, input.confirmedDiscovery)
    if (!canonicalInput.ok) {
      return { ...canonicalInput.failure, operationId }
    }
    const confirmedDiscovery = canonicalInput.confirmedDiscovery
    const runtime = resolveAiRuntime(overrides)

    const executableInput = DurableTechStackRecommendationExecutableInputSchema.parse({
      projectId: input.projectId,
      expectedDiscoveryRevision: computeDiscoveryRevision(confirmedDiscovery),
      expectedStackWriteRevision: context.row.techStackWriteRevision,
      expectedProjectRevision: context.row.revision,
      expectedStackRevision: computePersistedStackRevision(context.techStackDraft),
    })
    const requestFingerprint = sha256Fingerprint({
      operationType: DURABLE_OPERATION_TYPE,
      executionMode: 'worker',
      projectId: input.projectId,
      discoveryRevision: executableInput.expectedDiscoveryRevision,
      expectedStackWriteRevision: executableInput.expectedStackWriteRevision,
      expectedProjectRevision: executableInput.expectedProjectRevision,
      expectedStackRevision: executableInput.expectedStackRevision,
    })

    return await registerAndEnqueueDurableOperation({
      operationId,
      accountId,
      projectId: input.projectId,
      operationType: DURABLE_OPERATION_TYPE,
      requestFingerprint,
      runtime,
      executableInput,
      sourceRevisions: techStackSourceRevisions(context, confirmedDiscovery),
      enqueue,
    })
  } catch (error) {
    if (error instanceof AiOperationError) {
      return toAiFailure(error, operationId)
    }
    log.error(
      { operationId, error: summarizeAiError(error) },
      'Failed to start durable AI operation',
    )
    return {
      ok: false,
      reason: 'unavailable',
      message: safeFailureMessage('unavailable'),
      operationId,
    }
  }
}

export async function registerAndEnqueueDurableOperation(input: {
  operationId: string
  accountId: string
  projectId: string
  operationType: AiOperationType
  requestFingerprint: string
  runtime: ReturnType<typeof resolveAiRuntime>
  executableInput: NonNullable<AiOperationRow['executableInput']>
  sourceRevisions: NonNullable<AiOperationRow['sourceRevisions']>
  enqueue: DurableEnqueue
  lookupJob?: DurableJobLookup
  maxDispatchAttempts?: number
}): Promise<StartDurableTechStackRecommendationResult> {
  const {
    operationId,
    accountId,
    projectId,
    operationType,
    requestFingerprint,
    runtime,
    executableInput,
    sourceRevisions,
    enqueue,
    lookupJob = defaultDurableJobLookup,
    maxDispatchAttempts = DEFAULT_AI_RELIABILITY_CONFIG.maxDispatchAttempts,
  } = input
  const existingBefore = await getOperationById(operationId).catch(() => null)
  const reuseAllowed = canReuseExistingOperation(existingBefore, {
    accountId,
    projectId,
    requestFingerprint,
    operationType,
  })
  await assertAiOperationAccess(
    {
      accountId,
      operationType,
      projectId,
    },
    { checkCapacity: !reuseAllowed },
  )

  const registration = await registerOperationWithCommercialUsage({
    operationId,
    accountId,
    projectId,
    operationType,
    executionMode: 'worker',
    modelId: runtime.modelId,
    provider: runtime.provider,
    requestFingerprint,
    sourceRevisions,
    executableInput,
  })

  if (registration.status === 'conflict') {
    return {
      ok: false,
      reason: 'conflict',
      message: 'This operation identifier was already used for a different request.',
      operationId,
    }
  }

  log.info(
    {
      operationId,
      operationType,
      executionMode: 'worker',
      registration: registration.status,
    },
    'Durable AI operation registered',
  )

  if (registration.status === 'existing') {
    const existing = registration.operation
    if (existing.status === 'failed' || existing.status === 'cancelled') {
      return failureForOperation(existing)
    }
    if (existing.status === 'queued' && existing.workerJobId === null) {
      // Recovery for an operation registered before an interrupted enqueue.
      return enqueueRegisteredOperation(existing.id, enqueue, lookupJob, maxDispatchAttempts)
    }
    return { ok: true, operationId: existing.id }
  }

  return enqueueRegisteredOperation(operationId, enqueue, lookupJob, maxDispatchAttempts)
}

export async function startFeatureGenerationOperation(
  input: unknown,
  request?: Request,
): Promise<StartDurableTechStackRecommendationResult> {
  const authenticated = await authenticateAiInput(input, request, StartFeatureGenerationInputSchema)
  if (!authenticated.ok) return authenticated
  return startFeatureGenerationForAccount(authenticated.accountId, authenticated.data)
}

export async function startFeatureGenerationForAccount(
  accountId: string,
  data: z.infer<typeof StartFeatureGenerationInputSchema>,
  overrides?: AiExecutionOverrides,
  enqueue: DurableEnqueue = enqueueAiOperation,
): Promise<StartDurableTechStackRecommendationResult> {
  const { operationId: requestedOperationId, projectId, expectedStackWriteRevision } = data
  const operationType = 'tech-stack.generate-features'
  try {
    const context = await resolveAuthorizedAiProject(accountId, projectId)
    const { revisions, confirmedDiscovery, draft } = resolveFeatureGenerationSource(context)
    if (revisions.expectedStackWriteRevision !== expectedStackWriteRevision) {
      throw new AiOperationError('stale', 'The saved Tech Stack changed.', { retryable: false })
    }
    if (isAcceptedFeatureCanvasCurrent(context, confirmedDiscovery, draft)) {
      // The canonical Scope already reflects this exact source context. Reuse
      // it instead of consuming another provider execution.
      return { ok: true, operationId: requestedOperationId, reused: true }
    }
    const requestFingerprint = sha256Fingerprint({ operationType, revisions })
    const operationId = await resolveIdempotentOperationId({
      accountId,
      projectId,
      operationType,
      requestFingerprint,
    })
    return await registerAndEnqueueDurableOperation({
      operationId,
      accountId,
      projectId,
      operationType,
      requestFingerprint,
      runtime: resolveAiRuntime(overrides),
      executableInput: revisions,
      sourceRevisions: {
        ...techStackSourceRevisions(context, confirmedDiscovery),
        discoveryWriteRevision: String(revisions.expectedDiscoveryWriteRevision),
      },
      enqueue,
    })
  } catch (error) {
    if (!(error instanceof AiOperationError)) {
      log.error(
        { operationId: requestedOperationId, error: summarizeAiError(error) },
        'Failed to start Feature Generation',
      )
    }
    return toAiFailure(error, requestedOperationId)
  }
}

async function findRecoverableFeatureGeneration(
  accountId: string,
  projectId: string,
  fingerprint: string,
) {
  return findRecoverableDurableOperation({
    accountId,
    projectId,
    operationType: 'tech-stack.generate-features',
    fingerprint,
  })
}

/**
 * Most recent operation for the exact owner/project/type/fingerprint that is
 * still usable for status retrieval or result acceptance.
 */
export async function findRecoverableDurableOperation(input: {
  accountId: string
  projectId: string
  operationType: AiOperationType
  fingerprint: string
}): Promise<{ id: string } | null> {
  const [operation] = await getDatabase()
    .select({ id: executionOperations.id })
    .from(executionOperations)
    .where(
      and(
        eq(executionOperations.accountId, input.accountId),
        eq(executionOperations.projectId, input.projectId),
        eq(executionOperations.operationType, input.operationType),
        eq(executionOperations.requestFingerprint, input.fingerprint),
        inArray(executionOperations.status, [
          'queued',
          'running',
          'cancellation_requested',
          'succeeded',
        ]),
      ),
    )
    .orderBy(desc(executionOperations.createdAt))
    .limit(1)
  return operation ?? null
}

/**
 * Newest failed or cancelled operation for the exact owner/project/type/
 * fingerprint that retained a usable partial draft. It is readable only: the
 * draft is never accepted, and continuing always starts a new operation.
 */
export async function findPartialDurableOperation(input: {
  accountId: string
  projectId: string
  operationType: AiOperationType
  fingerprint: string
  isUsable?: (progress: OperationProgress) => boolean
}): Promise<{ id: string } | null> {
  const candidates = await getDatabase()
    .select({ id: executionOperations.id, progress: executionOperations.progress })
    .from(executionOperations)
    .where(
      and(
        eq(executionOperations.accountId, input.accountId),
        eq(executionOperations.projectId, input.projectId),
        eq(executionOperations.operationType, input.operationType),
        eq(executionOperations.requestFingerprint, input.fingerprint),
        inArray(executionOperations.status, ['failed', 'cancelled']),
        isNotNull(executionOperations.progress),
      ),
    )
    .orderBy(desc(executionOperations.createdAt))
    .limit(5)
  for (const candidate of candidates) {
    const progress = recoverableOperationProgress(input.operationType, candidate.progress)
    if (progress && (input.isUsable?.(progress) ?? true)) return { id: candidate.id }
  }
  return null
}

/** Recovery lookup shared by the workspace documents that retain drafts. */
export async function findRecoverableWorkspaceGeneration(input: {
  accountId: string
  projectId: string
  operationType: AiOperationType
  fingerprint: string
}): Promise<{ ok: true; operationId: string | null; partialOperationId?: string }> {
  const operation = await findRecoverableDurableOperation(input)
  if (operation) return { ok: true, operationId: operation.id }
  // Without a draft to continue, the newest failure still says what happened and
  // can be retried after the page was closed.
  const interrupted =
    (await findPartialDurableOperation(input)) ??
    (await findLatestOperationForFingerprint({
      ...input,
      requestFingerprint: input.fingerprint,
    }))
  return {
    ok: true,
    operationId: null,
    ...(interrupted ? { partialOperationId: interrupted.id } : {}),
  }
}

export async function recoverFeatureGenerationOperation(input: unknown, request?: Request) {
  const authenticated = await authenticateAiInput(
    input,
    request,
    StartFeatureGenerationInputSchema.pick({ projectId: true }),
  )
  if (!authenticated.ok) return authenticated
  const {
    accountId,
    data: { projectId },
  } = authenticated
  try {
    const context = await resolveAuthorizedAiProject(accountId, projectId)
    const { revisions } = resolveFeatureGenerationSource(context)
    const fingerprint = sha256Fingerprint({
      operationType: 'tech-stack.generate-features',
      revisions,
    })
    const operation = await findRecoverableFeatureGeneration(accountId, projectId, fingerprint)
    if (operation) {
      return { ok: true as const, operationId: operation.id }
    }
    const partial = await findPartialDurableOperation({
      accountId,
      projectId,
      operationType: 'tech-stack.generate-features',
      fingerprint,
      isUsable: (progress) =>
        progress.features?.nodes.some((node) => node.kind === 'module') ?? false,
    })
    if (partial) {
      return { ok: true as const, operationId: null, partialOperationId: partial.id }
    }
    return { ok: true as const, operationId: null }
  } catch (error) {
    return toAiFailure(error)
  }
}

async function enqueueRegisteredOperation(
  operationId: string,
  enqueue: DurableEnqueue,
  lookupJob: DurableJobLookup,
  maxDispatchAttempts: number,
): Promise<StartDurableTechStackRecommendationResult> {
  const existingJob = await lookupJob(operationId).catch(() => null)
  if (existingJob) {
    await persistWorkerJobId(operationId, existingJob.id)
    return { ok: true, operationId }
  }

  const dispatch = await recordDispatchAttempt({
    operationId,
    maxAttempts: maxDispatchAttempts,
  }).catch(() => null)
  if (!dispatch) {
    const current = await getOperationById(operationId).catch(() => null)
    if (
      current &&
      (current.status === 'running' ||
        current.status === 'cancellation_requested' ||
        current.status === 'succeeded')
    ) {
      // Another dispatcher or worker already owns this operation.
      return { ok: true, operationId }
    }
    if (current?.status === 'queued') {
      // Bounded dispatch budget exhausted: terminalize honestly instead of
      // leaving an operation queued forever.
      await finalizeOperationFailure(operationId, {
        code: 'unavailable',
        message: safeFailureMessage('unavailable'),
      }).catch(() => null)
    }
    return {
      ok: false,
      reason: 'unavailable',
      message: safeFailureMessage('unavailable'),
      operationId,
    }
  }

  let jobId: string | null = null
  try {
    jobId = await enqueue(operationId)
  } catch (error) {
    log.error(
      { operationId, error: summarizeAiError(error) },
      'Failed to enqueue durable AI operation',
    )
  }
  if (!jobId) {
    // Idempotent dispatch: the job may already exist even though this send
    // reported no new row.
    jobId = (await lookupJob(operationId).catch(() => null))?.id ?? null
  }
  if (!jobId) {
    // The operation row remains the durable dispatch intent; bounded
    // reconciliation retries it instead of falsely reporting success.
    log.error(
      { operationId, dispatchAttempts: dispatch.dispatchAttempts },
      'Durable AI operation dispatch failed; left queued for bounded reconciliation',
    )
    return {
      ok: false,
      reason: 'unavailable',
      message: safeFailureMessage('unavailable'),
      operationId,
    }
  }
  await persistWorkerJobId(operationId, jobId)
  return { ok: true, operationId }
}

async function persistWorkerJobId(operationId: string, jobId: string): Promise<void> {
  try {
    const updated = await setOperationWorkerJobId(operationId, jobId)
    if (!updated) {
      log.warn({ operationId, jobId }, 'Enqueued AI operation job id was not persisted')
    }
  } catch (error) {
    // The job is already enqueued and the operation row is nonterminal; record
    // the correlation gap safely rather than claiming cross-store atomicity.
    log.error(
      { operationId, jobId, error: summarizeAiError(error) },
      'Failed to persist AI operation job id',
    )
  }
}

export interface QueuedDispatchReconciliation {
  status: 'reconciled' | 'not-found' | 'not-queued' | 'ambiguous' | 'dispatch-unavailable'
  operationId: string
}

/**
 * Narrow administrative dispatch reconciliation for one queued operation.
 *
 * Reuses the idempotent enqueue path (the operation row is the dispatch intent),
 * never resets attempts, status or fencing generation, never creates a new
 * generation, and never calls the provider. Operations with a registered
 * provider attempt are ambiguous and are refused.
 */
export async function reconcileQueuedOperationDispatch(
  operationId: string,
  options: { enqueue?: DurableEnqueue; lookupJob?: DurableJobLookup } = {},
): Promise<QueuedDispatchReconciliation> {
  const operation = await getOperationById(operationId).catch(() => null)
  if (!operation) return { status: 'not-found', operationId }
  if (operation.status !== 'queued') return { status: 'not-queued', operationId }
  if (operation.attemptCount > 0 || operation.executionOwner !== null) {
    return { status: 'ambiguous', operationId }
  }
  const result = await enqueueRegisteredOperation(
    operationId,
    options.enqueue ?? enqueueAiOperation,
    options.lookupJob ?? defaultDurableJobLookup,
    DEFAULT_AI_RELIABILITY_CONFIG.maxDispatchAttempts,
  )
  return result.ok
    ? { status: 'reconciled', operationId }
    : { status: 'dispatch-unavailable', operationId }
}

export async function startDurableTechStackRecommendationOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<StartDurableTechStackRecommendationResult> {
  const authenticated = await authenticateAiInput(
    input,
    request,
    StartDurableTechStackRecommendationInputSchema,
  )
  if (!authenticated.ok) return authenticated
  return startDurableTechStackRecommendationForAccount(
    authenticated.accountId,
    authenticated.data,
    overrides,
  )
}
