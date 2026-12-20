import '@tanstack/react-start/server-only'
import {
  AiFailureReasonSchema,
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
import { AiOperationError, safeFailureMessage, summarizeAiError, toAiFailure } from './errors'
import {
  finalizeOperationFailure,
  getOperationById,
  registerOperation,
  setOperationWorkerJobId,
  type AiOperationRow,
} from './operations-store'
import { enqueueAiOperation } from './queue'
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
  input: { accountId: string; projectId: string; requestFingerprint: string },
): boolean {
  return Boolean(
    existing &&
    existing.accountId === input.accountId &&
    existing.projectId === input.projectId &&
    existing.operationType === DURABLE_OPERATION_TYPE &&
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

    const existingBefore = await getOperationById(operationId).catch(() => null)
    const reuseAllowed = canReuseExistingOperation(existingBefore, {
      accountId,
      projectId: input.projectId,
      requestFingerprint,
    })
    await assertAiOperationAccess(
      {
        accountId,
        operationType: DURABLE_OPERATION_TYPE,
        projectId: input.projectId,
      },
      { checkCapacity: !reuseAllowed },
    )

    const registration = await registerOperation({
      operationId,
      accountId,
      projectId: input.projectId,
      operationType: DURABLE_OPERATION_TYPE,
      executionMode: 'worker',
      modelId: runtime.modelId,
      provider: runtime.provider,
      requestFingerprint,
      sourceRevisions: techStackSourceRevisions(context, confirmedDiscovery),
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

    if (registration.status === 'existing') {
      const existing = registration.operation
      if (existing.status === 'failed' || existing.status === 'cancelled') {
        return failureForOperation(existing)
      }
      if (existing.status === 'queued' && existing.workerJobId === null) {
        // Recovery for an operation registered before an interrupted enqueue.
        return enqueueRegisteredOperation(existing.id, enqueue)
      }
      return { ok: true, operationId: existing.id }
    }

    return enqueueRegisteredOperation(operationId, enqueue)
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

async function enqueueRegisteredOperation(
  operationId: string,
  enqueue: DurableEnqueue,
): Promise<StartDurableTechStackRecommendationResult> {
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
    // Explicit compensation: never leave a queued operation reported as
    // successfully scheduled when pg-boss rejected or lost the enqueue.
    await finalizeOperationFailure(operationId, {
      code: 'unavailable',
      message: safeFailureMessage('unavailable'),
    }).catch(() => null)
    return {
      ok: false,
      reason: 'unavailable',
      message: safeFailureMessage('unavailable'),
      operationId,
    }
  }
  try {
    const updated = await setOperationWorkerJobId(operationId, jobId)
    if (!updated) {
      log.warn({ operationId, jobId }, 'Enqueued AI operation job id was not persisted')
    }
  } catch (error) {
    // The job is already enqueued and the operation row is queued; record the
    // correlation gap safely rather than claiming cross-store atomicity.
    log.error(
      { operationId, jobId, error: summarizeAiError(error) },
      'Failed to persist AI operation job id',
    )
  }
  return { ok: true, operationId }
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
