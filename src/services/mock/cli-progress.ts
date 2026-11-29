import type { TaskProgressEvent } from '@/schemas/task'
import type {
  CliProgressRequest,
  CliProgressResponse,
  CliProgressService,
} from '@/services/cli-progress'

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    if (signal?.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      resolve()
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function makeEvent(
  request: CliProgressRequest,
  suffix: string,
  taskId: string,
  status: TaskProgressEvent['status'],
  sequence: number,
): TaskProgressEvent {
  return {
    eventId: `evt_${request.projectId}_${suffix}`,
    projectId: request.projectId,
    taskId,
    status,
    source: 'cli',
    occurredAt: new Date().toISOString(),
    sequence,
  }
}

export function createMockCliProgressService(): CliProgressService {
  return {
    async waitForEvents(request: CliProgressRequest): Promise<CliProgressResponse> {
      await wait(request.delayMs ?? 500, request.signal)
      if (request.simulateOutcome === 'failure') {
        return {
          events: [],
          connection: 'disconnected',
          error: { code: 'stream-unavailable', message: 'CLI progress stream is unavailable.' },
        }
      }
      const targetId = request.availableTaskIds.find((id) => id !== request.availableTaskIds[0])
      if (!targetId) {
        return { events: [], connection: 'connected' }
      }
      const sequence = (request.lastSequence ?? 0) + 1
      if (request.simulateOutcome === 'duplicate') {
        const event = makeEvent(request, '1', targetId, 'In review', sequence)
        return { events: [event, { ...event }], connection: 'connected' }
      }
      if (request.simulateOutcome === 'obsolete') {
        return {
          events: [makeEvent(request, 'obsolete', targetId, 'Done', Math.max(0, sequence - 2))],
          connection: 'connected',
        }
      }
      const status = request.simulateOutcome === 'warning' ? 'Done' : 'In review'
      return {
        events: [
          makeEvent(request, request.simulateOutcome ?? 'normal', targetId, status, sequence),
        ],
        connection: 'connected',
      }
    },
  }
}

export const mockCliProgressService: CliProgressService = createMockCliProgressService()
