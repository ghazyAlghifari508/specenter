import { z } from 'zod'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  executeStructuredStream,
  executeTextStream,
  type ExecutionHooks,
} from '@/server/ai/execution'

const OPERATION_ID = '10000000-0000-4000-8000-000000000002'
const limits = { timeoutMs: 60_000, maxAttempts: 1, backoffBaseMs: 0, maxOutputTokens: 100 }

function failingHooks(): ExecutionHooks {
  return {
    beginAttempt: vi.fn(async () => {
      throw new Error('attempt registration failed')
    }),
    finishAttempt: vi.fn(async () => undefined),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('AI streaming deadline cleanup', () => {
  it('clears the structured stream deadline when attempt registration fails', async () => {
    vi.useFakeTimers()
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout')

    await expect(
      executeStructuredStream({
        operationId: OPERATION_ID,
        operationType: 'discovery.analyze-idea',
        model: null,
        modelId: 'test-model',
        system: 'system',
        prompt: 'prompt',
        outputSchema: z.object({ value: z.string() }),
        onPartial: () => undefined,
        hooks: failingHooks(),
        limits,
        generate: () => {
          throw new Error('generator must not run')
        },
      }),
    ).rejects.toMatchObject({ reason: 'unavailable' })

    expect(clearTimeoutSpy).toHaveBeenCalled()
  })

  it('clears the text stream deadline when attempt registration fails', async () => {
    vi.useFakeTimers()
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout')

    await expect(
      executeTextStream({
        operationId: OPERATION_ID,
        operationType: 'discovery.analyze-idea',
        model: null,
        modelId: 'test-model',
        system: 'system',
        prompt: 'prompt',
        onTextDelta: () => undefined,
        hooks: failingHooks(),
        limits,
        generate: () => {
          throw new Error('generator must not run')
        },
      }),
    ).rejects.toMatchObject({ reason: 'unavailable' })

    expect(clearTimeoutSpy).toHaveBeenCalled()
  })
})
