import { describe, expect, it, vi } from 'vitest'
import { APICallError } from 'ai'
import { z } from 'zod'
import { executeStructured, repairStructuredJsonText } from '@/server/ai/execution'

const outputSchema = z.object({ value: z.string() })
const limits = { timeoutMs: 1_000, maxAttempts: 3, backoffBaseMs: 0, maxOutputTokens: 100 }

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
