import '@tanstack/react-start/server-only'
import { createServerLogger } from '@/server/logger'
import {
  AiOperationError,
  classifyProviderError,
  safeFailureMessage,
  summarizeAiError,
} from './errors'

const log = createServerLogger({ name: 'ai-streaming-transport' })

export function encodeSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

export interface AiStreamRunContext {
  /** Emit one validated incremental event to the client. */
  send(event: string, data: unknown): void
  /** Aborted by the client request or by stream cancellation. */
  signal: AbortSignal
}

export interface CreateAiStreamResponseOptions {
  /** Request signal (disconnect/cancellation) when available. */
  signal?: AbortSignal
  /** Server-owned operation runner; client input never becomes a prompt. */
  run: (context: AiStreamRunContext) => Promise<void>
}

/**
 * Builds an SSE Response for a server-defined streaming AI operation. This is
 * a transport wrapper only: operation selection, authentication, prompts,
 * validation, and usage tracking stay in the calling server-only handler.
 * Errors are emitted with safe client messages; raw provider payloads are
 * never forwarded.
 */
export function createAiStreamResponse(options: CreateAiStreamResponseOptions): Response {
  const encoder = new TextEncoder()
  const streamAbort = new AbortController()
  const combinedSignal = options.signal
    ? AbortSignal.any([options.signal, streamAbort.signal])
    : streamAbort.signal

  let closed = false
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(encodeSseEvent(event, data)))
        } catch {
          closed = true
        }
      }
      const finish = () => {
        if (closed) return
        closed = true
        try {
          controller.close()
        } catch {
          // Stream already closed by the consumer.
        }
      }
      const onAbort = () => {
        streamAbort.abort(
          new AiOperationError('cancelled', 'The AI request was cancelled.', {
            retryable: false,
          }),
        )
        finish()
      }
      if (options.signal?.aborted) {
        finish()
        return
      }
      options.signal?.addEventListener('abort', onAbort, { once: true })

      void (async () => {
        try {
          await options.run({ send, signal: combinedSignal })
          if (!combinedSignal.aborted) {
            send('done', { ok: true })
          }
        } catch (error) {
          if (!combinedSignal.aborted) {
            const normalized = classifyProviderError(error)
            log.warn({ error: summarizeAiError(error) }, 'Streaming AI operation failed')
            send('error', {
              reason: normalized.reason,
              message: safeFailureMessage(normalized.reason),
            })
          }
        } finally {
          options.signal?.removeEventListener('abort', onAbort)
          finish()
        }
      })()
    },
    cancel() {
      if (!closed) {
        closed = true
        streamAbort.abort(
          new AiOperationError('cancelled', 'The AI request was cancelled.', {
            retryable: false,
          }),
        )
      }
    },
  })

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    },
  })
}
