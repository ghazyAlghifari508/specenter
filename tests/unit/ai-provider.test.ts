import { describe, expect, it, vi } from 'vitest'
import { createNineRouterFetch, normalizeNineRouterNonStreamingBody } from '@/server/ai/provider'

const URL = 'https://provider.invalid/v1/chat/completions'

describe('9Router non-streaming response normalization', () => {
  it('removes only a trailing SSE done marker after a valid JSON body', () => {
    const body = '{"id":"chatcmpl-1","choices":[]}\n\ndata: [DONE]\n'
    expect(normalizeNineRouterNonStreamingBody(body)).toBe('{"id":"chatcmpl-1","choices":[]}')
    const concatenated = '{"id":"chatcmpl-1","choices":[]}data: [DONE]'
    expect(normalizeNineRouterNonStreamingBody(concatenated)).toBe(
      '{"id":"chatcmpl-1","choices":[]}',
    )
  })

  it('does not strip valid JSON whose final string contains the marker text', () => {
    const body = '{"text":"data: [DONE]"}'
    expect(normalizeNineRouterNonStreamingBody(body)).toBe(body)
  })

  it('preserves plain JSON and non-JSON bodies', () => {
    expect(normalizeNineRouterNonStreamingBody('{"ok":true}\n')).toBe('{"ok":true}')
    expect(normalizeNineRouterNonStreamingBody('plain text')).toBe('plain text')
  })

  it('does not strip arbitrary trailing SSE data from a JSON body', () => {
    const body = '{"ok":true}\ndata: not-json\n'
    expect(normalizeNineRouterNonStreamingBody(body)).toBe(body)
  })

  it('does not relabel an unnormalized event stream as JSON', async () => {
    const fetchImpl = vi.fn(
      async (..._args: Parameters<typeof globalThis.fetch>) =>
        new Response('data: not-json\n\n', {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
    )
    const response = await createNineRouterFetch(fetchImpl)(URL, {
      method: 'POST',
      body: JSON.stringify({ stream: false }),
    })

    expect(response.headers.get('content-type')).toBe('text/event-stream')
    expect(await response.text()).toBe('data: not-json\n\n')
  })

  it('returns streaming responses without buffering them', async () => {
    const original = new Response('data: [DONE]\n\n', {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    })
    const fetchImpl = vi.fn(async (..._args: Parameters<typeof globalThis.fetch>) => original)
    const response = await createNineRouterFetch(fetchImpl)(URL, {
      method: 'POST',
      body: JSON.stringify({ stream: true }),
    })

    expect(response).toBe(original)
    expect(fetchImpl.mock.calls[0]?.[1]?.redirect).toBe('manual')
  })

  it('rejects redirects instead of forwarding provider credentials', async () => {
    const fetchImpl = vi.fn(
      async (..._args: Parameters<typeof globalThis.fetch>) => new Response(null, { status: 302 }),
    )
    await expect(
      createNineRouterFetch(fetchImpl)(URL, { method: 'POST', body: '{}' }),
    ).rejects.toMatchObject({ reason: 'configuration', statusCode: 302 })
    expect(fetchImpl.mock.calls[0]?.[1]?.redirect).toBe('manual')
  })
})
