import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { executeStructured } from '@/server/ai/execution'
import { createNineRouterProvider } from '@/server/ai/provider'

const Schema = z.object({ html: z.string() })

/** Gateway that answers a chat completion request with these content parts. */
function gateway(parts: string[], finishReason = 'stop') {
  return vi.fn<typeof fetch>(async (_input, init) => {
    const { stream } = z
      .object({ stream: z.boolean().optional() })
      .parse(JSON.parse(String(init?.body)))
    // The configured gateway answers a request that does not stream too late.
    if (!stream) return new Promise<Response>(() => {})
    const chunk = (choice: object, usage?: object) =>
      `data: ${JSON.stringify({
        id: 'c1',
        created: 1,
        model: 'm',
        choices: [{ index: 0, finish_reason: null, delta: {}, ...choice }],
        ...(usage ? { usage } : {}),
      })}\n\n`
    const body = [
      ...parts.map((content) => chunk({ delta: { content } })),
      chunk({ finish_reason: finishReason }, { prompt_tokens: 10, completion_tokens: 7 }),
      'data: [DONE]\n\n',
    ].join('')
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } })
  })
}

function run(fetchImpl: typeof fetch, maxAttempts = 1, onPartial?: (partial: unknown) => void) {
  const provider = createNineRouterProvider(
    { baseUrl: 'http://gateway.test/v1', apiKey: 'test-key', modelId: 'm' },
    { fetchImpl },
  )
  return executeStructured({
    operationId: 'op',
    operationType: 'design.generate-screens',
    model: provider('m'),
    modelId: 'm',
    system: 'system',
    prompt: 'prompt',
    outputSchema: Schema,
    ...(onPartial ? { stream: { onPartial } } : {}),
    limits: { maxAttempts, timeoutMs: 5_000, backoffBaseMs: 0, transportBackoffMs: 0 },
  })
}

describe('structured response transport', () => {
  it('assembles a response the gateway only delivers in time as a stream', async () => {
    const result = await run(gateway(['{"html":"<p>', 'Cart</p>"}']))
    expect(result.value).toEqual({ html: '<p>Cart</p>' })
    expect(result.usage[0]?.outputTokens).toBe(7)
  })

  it('still repairs a complete value that misses its closing brace', async () => {
    const result = await run(gateway(['{"html":"<p>Cart</p>"']))
    expect(result.value).toEqual({ html: '<p>Cart</p>' })
  })

  // Closing the brackets of a cut answer yields valid JSON that silently lacks
  // the items the model never wrote; a revision would read them as removals.
  it('does not accept a response cut at the output limit as a complete answer', async () => {
    const provider = createNineRouterProvider(
      { baseUrl: 'http://gateway.test/v1', apiKey: 'test-key', modelId: 'm' },
      { fetchImpl: gateway(['{"items":["first"', ',"second"]'], 'length') },
    )
    await expect(
      executeStructured({
        operationId: 'op',
        operationType: 'workspace.assist',
        model: provider('m'),
        modelId: 'm',
        system: 'system',
        prompt: 'prompt',
        outputSchema: z.object({ items: z.array(z.string()) }),
        limits: { maxAttempts: 1, timeoutMs: 5_000, backoffBaseMs: 0, transportBackoffMs: 0 },
      }),
    ).rejects.toMatchObject({ reason: 'invalid-output', detail: 'output-truncated' })
  })

  it('reports the provider failure itself and not only a missing output', async () => {
    const unauthorized = vi.fn<typeof fetch>(
      async () => new Response('{"error":{"message":"invalid key"}}', { status: 401 }),
    )
    await expect(run(unauthorized, 3)).rejects.toMatchObject({ reason: 'configuration' })
    expect(unauthorized).toHaveBeenCalledTimes(1)
  })

  it('does not report a failing provider as an invalid answer while drafts are observed', async () => {
    const failing = vi.fn<typeof fetch>(
      async () => new Response('{"error":{"message":"overloaded"}}', { status: 500 }),
    )
    await expect(run(failing, 2, vi.fn())).rejects.toMatchObject({ reason: 'provider' })
    expect(failing).toHaveBeenCalledTimes(2)
  })

  it('rejects a response without valid JSON after its bounded attempts', async () => {
    const fetchImpl = gateway(['Sorry, no document.'])
    await expect(run(fetchImpl, 2)).rejects.toMatchObject({ reason: 'invalid-output' })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})
