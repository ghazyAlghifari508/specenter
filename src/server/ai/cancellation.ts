import '@tanstack/react-start/server-only'
import { AiOperationError } from './errors'
import { isOperationCancellationRequested } from './operations-store'
import { AI_CANCELLATION_POLL_INTERVAL_MS } from './operation-definitions'

/**
 * In-process registry of running interactive operations. A cancellation request
 * for an operation running in this web process aborts the provider call
 * immediately; durable worker operations observe persisted cancellation state
 * through `createOperationCancellationMonitor`.
 */
const activeControllers = new Map<string, Set<AbortController>>()

export function trackActiveOperation(operationId: string, controller: AbortController): () => void {
  const existing = activeControllers.get(operationId)
  if (existing) {
    existing.add(controller)
  } else {
    activeControllers.set(operationId, new Set([controller]))
  }
  return () => {
    const controllers = activeControllers.get(operationId)
    if (!controllers) return
    controllers.delete(controller)
    if (controllers.size === 0) {
      activeControllers.delete(operationId)
    }
  }
}

export function abortActiveOperation(operationId: string): void {
  const controllers = activeControllers.get(operationId)
  if (!controllers) return
  const reason = new AiOperationError('cancelled', 'The AI request was cancelled.', {
    retryable: false,
  })
  for (const controller of controllers) {
    if (!controller.signal.aborted) {
      controller.abort(reason)
    }
  }
}

export interface CancellationMonitor {
  signal: AbortSignal
  stop(): void
}

/**
 * Polls persisted operation status so a worker process observes cancellation
 * requests made by another process. Bounded polling interval; cleaned up on
 * stop or when cancellation/terminal state is observed.
 */
export function createOperationCancellationMonitor(
  operationId: string,
  options?: { intervalMs?: number; onError?: (error: unknown) => void },
): CancellationMonitor {
  const controller = new AbortController()
  const intervalMs = options?.intervalMs ?? AI_CANCELLATION_POLL_INTERVAL_MS
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null

  const stop = () => {
    stopped = true
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  const schedule = () => {
    if (stopped || controller.signal.aborted) return
    timer = setTimeout(() => {
      timer = null
      void poll()
    }, intervalMs)
  }

  const poll = async () => {
    if (stopped || controller.signal.aborted) return
    try {
      const requested = await isOperationCancellationRequested(operationId)
      if (requested) {
        if (!controller.signal.aborted) {
          controller.abort(
            new AiOperationError('cancelled', 'The AI request was cancelled.', {
              retryable: false,
            }),
          )
        }
        stop()
        return
      }
      schedule()
    } catch (error) {
      options?.onError?.(error)
      schedule()
    }
  }

  void poll()

  return {
    signal: controller.signal,
    stop,
  }
}
