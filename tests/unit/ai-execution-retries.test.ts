import { describe, expect, it, vi } from 'vitest'
import { APICallError, NoOutputGeneratedError, simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { createNineRouterProvider } from '@/server/ai/provider'
import { z } from 'zod'
import { executeStructured, repairStructuredJsonText } from '@/server/ai/execution'

const outputSchema = z.object({ value: z.string() })
const limits = { timeoutMs: 1_000, maxAttempts: 3, backoffBaseMs: 0, maxOutputTokens: 100 }

/** One complete provider answer, delivered as a stream. */
function streamedAnswer(json: string) {
  return {
    stream: simulateReadableStream({
      chunks: [
        { type: 'text-start' as const, id: 'answer' },
        { type: 'text-delta' as const, id: 'answer', delta: json },
        { type: 'text-end' as const, id: 'answer' },
        {
          type: 'finish' as const,
          finishReason: { unified: 'stop' as const, raw: undefined },
          usage: {
            inputTokens: {
              total: 1,
              noCache: 1,
              cacheRead: undefined,
              cacheWrite: undefined,
            },
            outputTokens: { total: 1, text: 1, reasoning: undefined },
          },
        },
      ],
    }),
  }
}

describe('bounded structured execution attempts', () => {
  it('stops after the configured retry bound', async () => {
    const generate = vi.fn(async () => {
      throw new APICallError({
        message: 'temporary transport failure',
        url: 'https://provider.invalid/test',
        statusCode: 503,
        isRetryable: true,
        requestBodyValues: undefined,
        data: undefined,
      })
    })

    await expect(
      executeStructured({
        operationId: '10000000-0000-4000-8000-000000000201',
        operationType: 'discovery.analyze-idea',
        model: null,
        modelId: 'test-model',
        system: 'test',
        prompt: 'test',
        outputSchema,
        generate,
        limits,
      }),
    ).rejects.toMatchObject({ reason: 'provider', retryable: true })

    expect(generate).toHaveBeenCalledTimes(limits.maxAttempts)
  })

  it('retries invalid domain output without accepting a partial value', async () => {
    const generate = vi
      .fn()
      .mockResolvedValueOnce({ output: { value: '' }, usage: undefined })
      .mockResolvedValueOnce({ output: { value: 'valid' }, usage: undefined })

    const result = await executeStructured({
      operationId: '10000000-0000-4000-8000-000000000202',
      operationType: 'discovery.analyze-idea',
      model: null,
      modelId: 'test-model',
      system: 'test',
      prompt: 'test',
      outputSchema,
      validate: (value) =>
        value.value.length > 0
          ? { ok: true, value }
          : { ok: false, errors: ['Value is required.'] },
      generate,
      limits,
    })

    expect(result.value).toEqual({ value: 'valid' })
    expect(result.attempts).toBe(2)
    expect(generate).toHaveBeenCalledTimes(2)
  })

  it('retries a response that ended without output and asks for a more compact one', async () => {
    const generate = vi
      .fn()
      .mockRejectedValueOnce(new NoOutputGeneratedError({ message: 'No output generated.' }))
      .mockResolvedValueOnce({ output: { value: 'valid' }, usage: undefined })

    const result = await executeStructured({
      operationId: '10000000-0000-4000-8000-000000000203',
      operationType: 'design.generate-screens',
      model: null,
      modelId: 'test-model',
      system: 'test',
      prompt: 'test',
      outputSchema,
      generate,
      limits,
    })

    expect(result.value).toEqual({ value: 'valid' })
    expect(generate.mock.calls[1]?.[0].prompt).toContain('more compact object')
  })

  it('tells a streamed retry which field broke the schema', async () => {
    let calls = 0
    const model = new MockLanguageModelV4({
      doStream: async () => {
        calls += 1
        return streamedAnswer(calls === 1 ? '{"summary":"far too long"}' : '{"summary":"short"}')
      },
    })

    const result = await executeStructured({
      operationId: '10000000-0000-4000-8000-000000000205',
      operationType: 'spec.generate-document',
      model,
      modelId: 'test-model',
      system: 'test',
      prompt: 'test',
      outputSchema: z.object({ summary: z.string().max(5) }),
      stream: { onPartial: () => undefined },
      limits,
    })

    expect(result.value).toEqual({ summary: 'short' })
    const retryPrompt = JSON.stringify(model.doStreamCalls[1]?.prompt)
    expect(retryPrompt).toContain('summary')
    expect(retryPrompt).toContain('<=5 characters')
    // The rejected answer itself is never echoed back.
    expect(retryPrompt).not.toContain('far too long')
  })

  it('asks the gateway to answer without thinking when the caller needs speed', async () => {
    const bodies: unknown[] = []
    const chunk = (delta: object, finishReason: string | null) =>
      `data: ${JSON.stringify({
        id: 'answer',
        object: 'chat.completion.chunk',
        created: 0,
        model: 'test-model',
        choices: [{ index: 0, delta, finish_reason: finishReason }],
      })}\n\n`
    const provider = createNineRouterProvider(
      { baseUrl: 'http://gateway.test/v1', apiKey: 'test-key', modelId: 'test-model' },
      {
        fetchImpl: async (_input, init) => {
          bodies.push(JSON.parse(String(init?.body)))
          return new Response(
            chunk({ content: '{"summary":"short"}' }, null) +
              chunk({}, 'stop') +
              'data: [DONE]\n\n',
            { headers: { 'content-type': 'text/event-stream' } },
          )
        },
      },
    )

    await executeStructured({
      operationId: '10000000-0000-4000-8000-000000000206',
      operationType: 'spec.generate-document',
      model: provider('test-model'),
      modelId: 'test-model',
      system: 'test',
      prompt: 'test',
      outputSchema: z.object({ summary: z.string() }),
      reasoning: 'off',
      limits,
    })

    expect(bodies).toEqual([expect.objectContaining({ thinking: { type: 'disabled' } })])
  })

  it('gives a new attempt its own time when an earlier attempt stalls', async () => {
    const outcomes: string[] = []
    const generate = vi
      .fn()
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockResolvedValueOnce({ output: { value: 'valid' }, usage: undefined })

    const result = await executeStructured({
      operationId: '10000000-0000-4000-8000-000000000204',
      operationType: 'design.generate-screens',
      model: null,
      modelId: 'test-model',
      system: 'test',
      prompt: 'test',
      outputSchema,
      generate,
      limits: { ...limits, timeoutMs: 5_000, attemptTimeoutMs: 30 },
      hooks: {
        beginAttempt: async () => ({
          attemptId: null,
          attemptNumber: outcomes.length + 1,
          startedAtMs: 0,
          startedAtIso: '2026-12-25T00:00:00.000Z',
        }),
        finishAttempt: async ({ status }) => {
          outcomes.push(status)
        },
      },
    })

    expect(result.value).toEqual({ value: 'valid' })
    expect(outcomes).toEqual(['timed_out', 'succeeded'])
  })

  it('closes only missing trailing JSON containers without inventing fields', async () => {
    const repaired = await repairStructuredJsonText({
      text: '{"proposal":{"kind":"ac","ac":{"criteria":[{"title":"Complete"}]}}',
      error: undefined,
    })
    expect(repaired).toBe('{"proposal":{"kind":"ac","ac":{"criteria":[{"title":"Complete"}]}}}')
    expect(JSON.parse(repaired ?? '')).toEqual({
      proposal: { kind: 'ac', ac: { criteria: [{ title: 'Complete' }] } },
    })

    const unterminated = await repairStructuredJsonText({
      text: '{"proposal":{"kind":"ac","ac":{"criteria":[{"title":"Incompl',
      error: undefined,
    })
    expect(unterminated).toBeNull()
  })
})
