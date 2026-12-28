import type { AiOperationFailure } from '@/schemas/ai'
import { DiscoveryAnalysisError } from '@/services/discovery'
import { toDiscoveryAnalysisError } from '@/services/discovery-failure'

type DiscoveryStreamOperation = 'follow-up-questions' | 'recommend-all'

interface DiscoveryStreamRequest {
  operation: DiscoveryStreamOperation
  input: unknown
}

export interface DiscoveryStreamResult<T> {
  ok: true
  operationId: string
  result: T
}

function parseEventBlock(block: string): { event: string; data: unknown } | null {
  let event = 'message'
  const dataLines: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart())
    }
  }
  if (dataLines.length === 0) {
    return null
  }
  try {
    return { event, data: JSON.parse(dataLines.join('\n')) as unknown }
  } catch {
    return null
  }
}

function isFailure(value: unknown): value is AiOperationFailure {
  return (
    typeof value === 'object' &&
    value !== null &&
    'ok' in value &&
    value.ok === false &&
    'reason' in value &&
    typeof value.reason === 'string'
  )
}

function isSuccessResult<T>(value: unknown): value is DiscoveryStreamResult<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'ok' in value &&
    value.ok === true &&
    'operationId' in value &&
    typeof value.operationId === 'string' &&
    'result' in value
  )
}

/**
 * Consumes the incremental Discovery SSE operation using the shared
 * `createAiStreamResponse` protocol. Validated question/recommendation events
 * are delivered to the caller as they arrive; the final validated result (or a
 * safe failure) determines the returned promise.
 */
export async function runDiscoveryStream<T>(options: {
  operation: DiscoveryStreamOperation
  input: Record<string, unknown>
  signal?: AbortSignal
  fallbackMessage: string
  onEvent?: (event: string, data: unknown) => void
}): Promise<DiscoveryStreamResult<T>> {
  const body: DiscoveryStreamRequest = { operation: options.operation, input: options.input }
  let response: Response
  try {
    response = await fetch('/api/discovery/stream', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
      ...(options.signal ? { signal: options.signal } : {}),
    })
  } catch {
    if (options.signal?.aborted) {
      throw new DiscoveryAnalysisError('cancelled', 'AI request cancelled.')
    }
    throw new DiscoveryAnalysisError(
      'network-interrupted',
      'Connection lost. Your unsaved changes are still here.',
    )
  }

  if (!response.ok) {
    try {
      const payload: unknown = await response.json()
      if (isFailure(payload)) {
        throw toDiscoveryAnalysisError(payload)
      }
    } catch (error) {
      if (error instanceof DiscoveryAnalysisError) throw error
    }
    throw new DiscoveryAnalysisError('failed', options.fallbackMessage)
  }

  const reader = response.body?.getReader()
  if (!reader) {
    throw new DiscoveryAnalysisError('failed', options.fallbackMessage)
  }

  const decoder = new TextDecoder()
  let buffer = ''
  const terminal: {
    failure: AiOperationFailure | null
    result: DiscoveryStreamResult<T> | null
  } = { failure: null, result: null }

  const processBlock = (block: string) => {
    const parsed = parseEventBlock(block)
    if (!parsed) return
    options.onEvent?.(parsed.event, parsed.data)
    if (parsed.event === 'error' && isFailure(parsed.data)) {
      terminal.failure = parsed.data
    } else if (parsed.event === 'result' && isSuccessResult<T>(parsed.data)) {
      terminal.result = parsed.data
    }
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer = `${buffer}${decoder.decode(value, { stream: true })}`.replace(/\r\n/g, '\n')
      let separator = buffer.indexOf('\n\n')
      while (separator >= 0) {
        const block = buffer.slice(0, separator)
        buffer = buffer.slice(separator + 2)
        processBlock(block)
        separator = buffer.indexOf('\n\n')
      }
    }
    buffer = `${buffer}${decoder.decode()}`.replace(/\r\n/g, '\n')
    if (buffer.trim().length > 0) {
      processBlock(buffer)
    }
  } catch {
    if (options.signal?.aborted) {
      throw new DiscoveryAnalysisError('cancelled', 'AI request cancelled.')
    }
    throw new DiscoveryAnalysisError(
      'network-interrupted',
      'Connection lost. Your unsaved changes are still here.',
    )
  } finally {
    reader.releaseLock()
  }

  if (options.signal?.aborted) {
    throw new DiscoveryAnalysisError('cancelled', 'AI request cancelled.')
  }
  if (terminal.failure) {
    throw toDiscoveryAnalysisError(terminal.failure)
  }
  if (!terminal.result) {
    throw new DiscoveryAnalysisError('failed', options.fallbackMessage)
  }
  return terminal.result
}
