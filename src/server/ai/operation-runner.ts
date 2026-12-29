import '@tanstack/react-start/server-only'
import { z } from 'zod'
import {
  AiFailureReasonSchema,
  AiOperationPublicRecordSchema,
  AiOperationResultPayloadSchema,
  OperationProgressSchema,
  type AiFailureReason,
  type AiOperationFailure,
  type AiOperationPublicRecord,
  type AiOperationResultPayload,
  type AiOperationType,
} from '@/schemas/ai'
import { assertAiOperationAccess } from './access-policy'
import { trackActiveOperation } from './cancellation'
import { safeFailureMessage, toAiFailure, classifyProviderError } from './errors'
import { createExecutionOwnerId, type ExecutionAuthority } from './execution-authority'
import type { ExecutionHooks } from './execution'
import { AI_OPERATION_LIMITS } from './operation-definitions'
import {
  createPersistentExecutionHooks,
  finalizeOperationFailure,
  finalizeOperationSuccess,
  getOperationById,
  isOperationCancellationRequested,
  parseStoredOperationResult,
  startInteractiveOperation,
  type AiOperationRow,
} from './operations-store'
import {
  registerOperationWithCommercialUsage,
  trySettleCommercialUsage,
} from '@/server/billing/operation-usage'
import { ACTIVE_COMMERCIAL_USAGE_POLICY } from '@/server/billing/commercial-policy'
import { DEFAULT_AI_RELIABILITY_CONFIG } from './reliability-config'

/**
 * Maps persisted operation rows into the client-safe public operation record.
 * Stored results are runtime-validated against the shared discriminated union;
 * invalid persisted data is omitted rather than leaked or fabricated.
 */
export function toPublicOperationRecord(row: AiOperationRow): AiOperationPublicRecord {
  let validatedResult: AiOperationResultPayload | null = null
  if (row.result !== null && row.result !== undefined) {
    const parsed = AiOperationResultPayloadSchema.safeParse(row.result)
    if (parsed.success && parsed.data.operationType === row.operationType) {
      validatedResult = parsed.data
    }
  }

  const parsedErrorCodeResult =
    row.errorCode !== null ? AiFailureReasonSchema.safeParse(row.errorCode) : null
  const parsedErrorCode: AiFailureReason | null = parsedErrorCodeResult?.success
    ? parsedErrorCodeResult.data
    : null

  // Provisional progress is exposed while running. For failed/cancelled Scope
  // generations, retained validated partial nodes remain readable so users can
  // recover them after an interruption or page reload; succeeded operations and
  // other terminal operation types never expose a preview.
  const canExposeProgress =
    row.status !== 'succeeded' &&
    (row.status !== 'failed' && row.status !== 'cancelled'
      ? true
      : row.operationType === 'tech-stack.generate-features')
  const rawProgress =
    canExposeProgress && row.progress !== null && row.progress !== undefined
      ? OperationProgressSchema.safeParse(row.progress)
      : null
  const exposedProgress = rawProgress?.success
    ? row.status === 'failed' || row.status === 'cancelled'
      ? rawProgress.data.features
        ? { features: rawProgress.data.features }
        : null
      : rawProgress.data
    : null

  return AiOperationPublicRecordSchema.parse({
    id: row.id,
    projectId: row.projectId,
    operationType: row.operationType,
    executionMode: row.executionMode,
    status: row.status,
    modelId: row.modelId,
    attemptCount: row.attemptCount,
    result: validatedResult,
    ...(exposedProgress ? { progress: exposedProgress } : {}),
    errorCode: parsedErrorCode,
    errorMessage: parsedErrorCode ? safeFailureMessage(parsedErrorCode) : null,
    errorDetail: row.errorDetail ?? null,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
  })
}

export interface RunInteractiveOperationOptions<T> {
  accountId: string
  projectId: string | null
  operationType: AiOperationType
  operationId: string
  requestFingerprint: string
  sourceRevisions: Record<string, string>
  modelId: string
  provider?: string
  resultSchema: z.ZodType<T>
  signal?: AbortSignal
  execute: (input: {
    operationId: string
    hooks: ExecutionHooks
    signal: AbortSignal
  }) => Promise<T>
}

export type InteractiveOperationOutcome<T> =
  | { ok: true; operationId: string; result: T }
  | AiOperationFailure

function failureFromStoredOperation(row: AiOperationRow): AiOperationFailure {
  if (row.status === 'cancellation_requested') {
    return {
      ok: false,
      reason: 'cancelled',
      message: safeFailureMessage('cancelled'),
      operationId: row.id,
    }
  }
  if (row.status === 'queued' || row.status === 'running') {
    return {
      ok: false,
      reason: 'in-progress',
      message: safeFailureMessage('in-progress'),
      operationId: row.id,
    }
  }
  const parsedReason =
    row.errorCode !== null ? AiFailureReasonSchema.safeParse(row.errorCode) : null
  const reason: AiFailureReason = parsedReason?.success
    ? parsedReason.data
    : row.status === 'cancelled'
      ? 'cancelled'
      : 'provider'
  return {
    ok: false,
    reason,
    message: safeFailureMessage(reason),
    operationId: row.id,
  }
}

function extractResultFromStoredOperation<T>(
  row: AiOperationRow,
  resultSchema: z.ZodType<T>,
): T | null {
  const payload = parseStoredOperationResult(row.operationType, row.result)
  if (payload === null) return null
  const parsed = resultSchema.safeParse(payload)
  return parsed.success ? parsed.data : null
}

function existingReuseAllowed(
  existing: AiOperationRow | null,
  input: {
    accountId: string
    operationType: AiOperationType
    requestFingerprint: string
  },
): boolean {
  return Boolean(
    existing &&
    existing.accountId === input.accountId &&
    existing.operationType === input.operationType &&
    existing.executionMode === 'interactive' &&
    existing.requestFingerprint === input.requestFingerprint,
  )
}

/**
 * Executes one authenticated interactive structured AI operation with durable
 * operation tracking, idempotent retry behavior, cancellation, and atomic
 * terminal-state transitions.
 */
export async function runInteractiveOperation<T>(
  options: RunInteractiveOperationOptions<T>,
): Promise<InteractiveOperationOutcome<T>> {
  const existingBefore = await getOperationById(options.operationId).catch(() => null)
  const reuseAllowed = existingReuseAllowed(existingBefore, {
    accountId: options.accountId,
    operationType: options.operationType,
    requestFingerprint: options.requestFingerprint,
  })

  try {
    await assertAiOperationAccess(
      {
        accountId: options.accountId,
        operationType: options.operationType,
        projectId: options.projectId,
      },
      { checkCapacity: !reuseAllowed },
    )
  } catch (error) {
    return toAiFailure(error, options.operationId)
  }

  let registration
  try {
    registration = await registerOperationWithCommercialUsage({
      operationId: options.operationId,
      accountId: options.accountId,
      projectId: options.projectId,
      operationType: options.operationType,
      executionMode: 'interactive',
      modelId: options.modelId,
      provider: options.provider,
      requestFingerprint: options.requestFingerprint,
      sourceRevisions: options.sourceRevisions,
    })
  } catch (error) {
    return toAiFailure(error, options.operationId)
  }

  if (registration.status === 'conflict') {
    return {
      ok: false,
      reason: 'conflict',
      message: 'This operation identifier was already used for a different request.',
      operationId: options.operationId,
    }
  }

  if (registration.status === 'existing') {
    const existing = registration.operation
    if (existing.status === 'succeeded') {
      const value = extractResultFromStoredOperation(existing, options.resultSchema)
      if (value !== null) {
        return { ok: true, operationId: existing.id, result: value }
      }
      return {
        ok: false,
        reason: 'unavailable',
        message: 'The stored AI result is unavailable.',
        operationId: existing.id,
      }
    }
    return failureFromStoredOperation(existing)
  }

  const interactiveOwner = createExecutionOwnerId('interactive')
  const interactiveLeaseMs =
    AI_OPERATION_LIMITS[options.operationType].timeoutMs +
    DEFAULT_AI_RELIABILITY_CONFIG.interactiveLeaseGraceMs
  const claimed = await startInteractiveOperation(options.operationId, {
    owner: interactiveOwner,
    leaseMs: interactiveLeaseMs,
  })
  if (!claimed) {
    const current = await getOperationById(options.operationId)
    if (!current) {
      return {
        ok: false,
        reason: 'unavailable',
        message: safeFailureMessage('unavailable'),
        operationId: options.operationId,
      }
    }
    return failureFromStoredOperation(current)
  }
  const authority: ExecutionAuthority = {
    owner: interactiveOwner,
    generation: claimed.executionGeneration,
  }

  const controller = new AbortController()
  const abortFromCaller = () => {
    controller.abort(options.signal?.reason)
  }
  if (options.signal?.aborted) {
    abortFromCaller()
  } else {
    options.signal?.addEventListener('abort', abortFromCaller, { once: true })
  }
  const untrack = trackActiveOperation(options.operationId, controller)
  const hooks = createPersistentExecutionHooks(authority)

  try {
    const value = await options.execute({
      operationId: options.operationId,
      hooks,
      signal: controller.signal,
    })

    if (await isOperationCancellationRequested(options.operationId)) {
      await finalizeOperationFailure(
        options.operationId,
        {
          code: 'cancelled',
          message: safeFailureMessage('cancelled'),
        },
        authority,
      )
      return {
        ok: false,
        reason: 'cancelled',
        message: safeFailureMessage('cancelled'),
        operationId: options.operationId,
      }
    }

    const finalized = await finalizeOperationSuccess(
      options.operationId,
      {
        operationType: options.operationType,
        result: value,
      },
      authority,
    )
    if (finalized) {
      return { ok: true, operationId: options.operationId, result: value }
    }

    const current = await getOperationById(options.operationId)
    if (!current) {
      return {
        ok: false,
        reason: 'unavailable',
        message: safeFailureMessage('unavailable'),
        operationId: options.operationId,
      }
    }
    if (current.status === 'succeeded') {
      const storedValue = extractResultFromStoredOperation(current, options.resultSchema)
      if (storedValue !== null) {
        return { ok: true, operationId: options.operationId, result: storedValue }
      }
    }
    if (current.status === 'cancellation_requested' || current.status === 'cancelled') {
      await finalizeOperationFailure(
        options.operationId,
        {
          code: 'cancelled',
          message: safeFailureMessage('cancelled'),
        },
        authority,
      )
      return {
        ok: false,
        reason: 'cancelled',
        message: safeFailureMessage('cancelled'),
        operationId: options.operationId,
      }
    }
    return {
      ok: false,
      reason: 'conflict',
      message: 'This AI operation already reached a terminal state.',
      operationId: options.operationId,
    }
  } catch (error) {
    const normalized = classifyProviderError(error)
    const failureReason = normalized.reason
    try {
      await finalizeOperationFailure(
        options.operationId,
        {
          code: failureReason,
          message: safeFailureMessage(failureReason),
        },
        authority,
      )
    } catch {
      // A persistence failure here cannot be hidden; return unavailable below.
      return {
        ok: false,
        reason: 'unavailable',
        message: safeFailureMessage('unavailable'),
        operationId: options.operationId,
      }
    }
    return {
      ok: false,
      reason: failureReason,
      message: safeFailureMessage(failureReason),
      operationId: options.operationId,
    }
  } finally {
    options.signal?.removeEventListener('abort', abortFromCaller)
    untrack()
    if (ACTIVE_COMMERCIAL_USAGE_POLICY.enabled) {
      // Best-effort settlement; the recovery cycle reconciles any failure.
      await trySettleCommercialUsage(options.operationId).catch(() => null)
    }
  }
}
