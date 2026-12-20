import '@tanstack/react-start/server-only'
import {
  CancelAiOperationInputSchema,
  GetAiOperationStatusInputSchema,
  type CancelAiOperationResult,
  type GetAiOperationStatusResult,
} from '@/schemas/ai'
import { abortActiveOperation } from './cancellation'
import { safeFailureMessage } from './errors'
import { toPublicOperationRecord } from './operation-runner'
import { getOperationForAccount, requestOperationCancellation } from './operations-store'
import { authenticateAiInput } from './transport-helpers'

function unavailableFailure(): {
  ok: false
  reason: 'unavailable'
  message: string
} {
  return {
    ok: false,
    reason: 'unavailable',
    message: safeFailureMessage('unavailable'),
  }
}

/** Owner-scoped operation status and validated result retrieval. */
export async function getAiOperationStatusOperation(
  input: unknown,
  request?: Request,
): Promise<GetAiOperationStatusResult> {
  const authenticated = await authenticateAiInput(input, request, GetAiOperationStatusInputSchema)
  if (!authenticated.ok) return authenticated

  try {
    const row = await getOperationForAccount(
      authenticated.accountId,
      authenticated.data.operationId,
    )
    if (!row) {
      return {
        ok: false,
        reason: 'not-found',
        message: safeFailureMessage('not-found'),
        operationId: authenticated.data.operationId,
      }
    }
    return { ok: true, operation: toPublicOperationRecord(row) }
  } catch {
    return unavailableFailure()
  }
}

/**
 * Owner-scoped cancellation request. Queued operations become cancelled
 * immediately; running interactive operations are aborted in-process and
 * durable operations are observed through persisted cancellation state by the
 * worker cancellation monitor.
 */
export async function cancelAiOperationOperation(
  input: unknown,
  request?: Request,
): Promise<CancelAiOperationResult> {
  const authenticated = await authenticateAiInput(input, request, CancelAiOperationInputSchema)
  if (!authenticated.ok) return authenticated

  try {
    const row = await requestOperationCancellation(
      authenticated.accountId,
      authenticated.data.operationId,
    )
    if (!row) {
      return {
        ok: false,
        reason: 'not-found',
        message: safeFailureMessage('not-found'),
        operationId: authenticated.data.operationId,
      }
    }
    if (row.status === 'cancellation_requested') {
      abortActiveOperation(row.id)
    }
    return { ok: true, operation: toPublicOperationRecord(row) }
  } catch {
    return unavailableFailure()
  }
}
