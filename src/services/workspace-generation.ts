import type { AiOperationPublicRecord } from '@/schemas/ai'
import { getAiOperationStatusFn } from './ai-functions'
import type { ServerOperationListener } from './prd-generation'

/**
 * Client-side coordination for durable Spec/AC generation.
 *
 * Polling reads the owner-scoped server operation record. Stopping (abort,
 * navigation, unmount) only stops this consumer; it never cancels durable
 * server work, and a reload resumes from the server record instead of
 * SessionStorage.
 */

export const DURABLE_GENERATION_POLL_INTERVAL_MS = 1_000
/**
 * Spec and Acceptance Criteria stream readable text, so their previews are read
 * close to the worker's write cadence. Snapshots of the other targets change in
 * whole screens or tasks and keep the slower interval.
 */
export const DOCUMENT_GENERATION_POLL_INTERVAL_MS = 500
export const DURABLE_GENERATION_MAX_POLL_ERRORS = 4

export type DurableOperationState =
  | { kind: 'pending'; operation: AiOperationPublicRecord }
  | { kind: 'succeeded'; operation: AiOperationPublicRecord }
  | { kind: 'failed'; operation: AiOperationPublicRecord }

export interface WaitForDurableOperationOptions {
  operationId: string
  signal?: AbortSignal
  intervalMs?: number
  onPending?: (operation: AiOperationPublicRecord) => void
  onServerOperation?: ServerOperationListener
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export class DurableGenerationAbortedError extends Error {
  readonly code = 'cancelled'
  constructor() {
    super('Generation cancelled.')
    this.name = 'DurableGenerationAbortedError'
  }
}

/**
 * Polls one durable operation until it reaches a terminal state. A transient
 * status-retrieval failure is retried a bounded number of times and never
 * triggers another provider call.
 */
export async function waitForDurableOperation(
  options: WaitForDurableOperationOptions,
): Promise<DurableOperationState> {
  const interval = options.intervalMs ?? DURABLE_GENERATION_POLL_INTERVAL_MS
  let consecutiveErrors = 0
  // Reported before the abort check: a generation stopped while it was being
  // registered still has to be cancelled on the server.
  options.onServerOperation?.({ id: options.operationId, waiting: true })
  for (;;) {
    if (options.signal?.aborted) throw new DurableGenerationAbortedError()
    let operation: AiOperationPublicRecord | null = null
    const status = await getAiOperationStatusFn({
      data: { operationId: options.operationId },
    }).catch(() => null)
    if (status && status.ok) {
      operation = status.operation
      consecutiveErrors = 0
    } else {
      consecutiveErrors += 1
      if (consecutiveErrors >= DURABLE_GENERATION_MAX_POLL_ERRORS) {
        throw new Error(
          'Could not retrieve generation status. Your saved work is safe; retry to check again.',
        )
      }
    }
    if (operation) {
      if (operation.status === 'succeeded') {
        return { kind: 'succeeded', operation }
      }
      if (operation.status === 'failed' || operation.status === 'cancelled') {
        return { kind: 'failed', operation }
      }
      options.onServerOperation?.({
        id: operation.id,
        waiting: operation.status === 'queued',
        attempt: operation.attemptCount,
      })
      options.onPending?.(operation)
    }
    // Bounded exponential backoff after transient status failures; a single
    // unsuccessful request never implies the operation failed.
    const delay =
      consecutiveErrors > 0 ? Math.min(interval * 2 ** consecutiveErrors, interval * 8) : interval
    await wait(delay, options.signal).catch(() => {
      throw new DurableGenerationAbortedError()
    })
  }
}

export function isDurableOperationId(operationId: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    operationId,
  )
}
