import { describe, expect, it, vi } from 'vitest'
import { AiOperationError } from '@/server/ai/errors'
import { createAiStreamResponse, encodeSseEvent } from '@/server/ai/streaming-transport'

describe('AI SSE streaming transport', () => {
  it('emits incremental events followed by a terminal done event', async () => {
    expect(encodeSseEvent('chunk', { text: 'a' })).toBe('event: chunk\ndata: {"text":"a"}\n\n')
    const response = createAiStreamResponse({
      run: async ({ send }) => {
        send('chunk', { text: 'Hello ' })
        send('chunk', { text: 'world' })
      },
    })

    expect(response.headers.get('content-type')).toContain('text/event-stream')
    expect(await response.text()).toBe(
      'event: chunk\ndata: {"text":"Hello "}\n\nevent: chunk\ndata: {"text":"world"}\n\nevent: done\ndata: {"ok":true}\n\n',
    )
  })

  it('maps failures to safe client error events without raw provider payloads', async () => {
    const response = createAiStreamResponse({
      run: async ({ send }) => {
        send('chunk', { text: 'partial' })
        throw new AiOperationError('provider', 'raw internal provider body', {
          retryable: true,
          statusCode: 503,
        })
      },
    })

    const text = await response.text()
    expect(text).toContain('"reason":"provider"')
    expect(text).not.toContain('raw internal provider body')
    expect(text).not.toContain('event: done')
  })

  it('aborts the server run when the client cancels the response stream', async () => {
    let observedSignal: AbortSignal | undefined
    const started = vi.fn()
    const response = createAiStreamResponse({
      run: ({ send, signal }) =>
        new Promise<void>((_resolve, reject) => {
          observedSignal = signal
          started()
          send('chunk', { text: 'first' })
          signal.addEventListener('abort', () => reject(signal.reason ?? new Error('aborted')), {
            once: true,
          })
        }),
    })
    const reader = response.body?.getReader()
    expect(reader).toBeDefined()
    if (!reader) return
    const first = await reader.read()
    expect(new TextDecoder().decode(first.value)).toContain('event: chunk')
    await reader.cancel()
    await vi.waitFor(() => expect(observedSignal?.aborted).toBe(true))
    await vi.waitFor(() => expect(started).toHaveBeenCalledTimes(1))
  })

  it('closes without running when the request signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const run = vi.fn(async () => undefined)
    const response = createAiStreamResponse({ signal: controller.signal, run })
    expect(await response.text()).toBe('')
    expect(run).not.toHaveBeenCalled()
  })
})
