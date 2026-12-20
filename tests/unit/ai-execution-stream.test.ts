import { z } from 'zod'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  executeStructuredStream,
  executeTextStream,
  type AttemptDescriptor,
  type ExecutionHooks,
} from '@/server/ai/execution'

const OPERATION_ID = '10000000-0000-4000-8000-000000000001'
const MODEL_ID = 'test-model'

function createHooks(): { hooks: ExecutionHooks; finishAttempt: ReturnType<typeof vi.fn> } {
  const attempt: AttemptDescriptor = {
    attemptId: 'attempt-1',
    attemptNumber: 1,
    startedAtMs: Date.now(),
    startedAtIso: new Date().toISOString(),
  }
  const finishAttempt = vi.fn(async () => undefined)
  return {
    hooks: {
      beginAttempt: vi.fn(async () => attempt),
      finishAttempt,
    },
    finishAttempt,
  }
}

const limits = { timeoutMs: 1_000, maxAttempts: 1, backoffBaseMs: 0, maxOutputTokens: 100 }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AI streaming attempt finalization', () => {
  it('records a structured abort once when completion wins the abort race', async () => {
    const { hooks, finishAttempt } = createHooks()
    const controller = new AbortController()
    const partials = (async function* () {
      yield { categoryKey: 'generic' }
      controller.abort()
    })()

    await expect(
      executeStructuredStream({
        operationId: OPERATION_ID,
        operationType: 'discovery.analyze-idea',
        model: null,
        modelId: MODEL_ID,
        system: 'system',
        prompt: 'prompt',
        outputSchema: z.object({ categoryKey: z.string() }),
        onPartial: () => undefined,
        signal: controller.signal,
        hooks,
        limits,
        generate: () => ({
          partials,
          completed: Promise.resolve({
            output: { categoryKey: 'generic' },
            usage: undefined,
            finishReason: 'stop',
          }),
        }),
      }),
    ).rejects.toMatchObject({ reason: 'cancelled' })

    expect(finishAttempt).toHaveBeenCalledTimes(1)
    expect(finishAttempt.mock.calls[0]?.[0]).toMatchObject({ status: 'cancelled' })
  })

  it('records a text stream interruption once', async () => {
    const { hooks, finishAttempt } = createHooks()
    const partialsError = new Error('stream interrupted')
    const deltas = (async function* () {
      yield 'partial'
      throw partialsError
    })()

    await expect(
      executeTextStream({
        operationId: OPERATION_ID,
        operationType: 'discovery.analyze-idea',
        model: null,
        modelId: MODEL_ID,
        system: 'system',
        prompt: 'prompt',
        onTextDelta: () => undefined,
        hooks,
        limits,
        generate: () => ({
          deltas,
          completed: Promise.resolve({ text: 'partial', usage: undefined, finishReason: 'stop' }),
        }),
      }),
    ).rejects.toMatchObject({ reason: 'provider' })

    expect(finishAttempt).toHaveBeenCalledTimes(1)
    expect(finishAttempt.mock.calls[0]?.[0]).toMatchObject({
      status: 'failed',
      errorCode: 'provider',
    })
  })

  it('records a structured abort once when abort follows completion resolution', async () => {
    const { hooks, finishAttempt } = createHooks()
    const controller = new AbortController()
    const partials = (async function* () {
      yield { categoryKey: 'generic' }
    })()
    const completed = Promise.resolve({
      output: { categoryKey: 'generic' },
      usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 },
      finishReason: 'stop',
    })
    void completed.then(() => {
      queueMicrotask(() => controller.abort())
    })

    await expect(
      executeStructuredStream({
        operationId: OPERATION_ID,
        operationType: 'discovery.analyze-idea',
        model: null,
        modelId: MODEL_ID,
        system: 'system',
        prompt: 'prompt',
        outputSchema: z.object({ categoryKey: z.string() }),
        onPartial: () => undefined,
        signal: controller.signal,
        hooks,
        limits,
        generate: () => ({ partials, completed }),
      }),
    ).rejects.toMatchObject({ reason: 'cancelled' })

    expect(finishAttempt).toHaveBeenCalledTimes(1)
    expect(finishAttempt.mock.calls[0]?.[0]).toMatchObject({ status: 'cancelled' })
  })

  it('does not record a structured attempt twice during persistent cancellation', async () => {
    const { hooks, finishAttempt } = createHooks()
    const controller = new AbortController()
    const partials = (async function* () {
      yield { categoryKey: 'generic' }
    })()

    await expect(
      executeStructuredStream({
        operationId: OPERATION_ID,
        operationType: 'discovery.analyze-idea',
        model: null,
        modelId: MODEL_ID,
        system: 'system',
        prompt: 'prompt',
        outputSchema: z.object({ categoryKey: z.string() }),
        onPartial: () => undefined,
        signal: controller.signal,
        hooks: {
          ...hooks,
          isCancellationRequested: async () => {
            controller.abort()
            return true
          },
        },
        limits,
        generate: () => ({
          partials,
          completed: Promise.resolve({
            output: { categoryKey: 'generic' },
            usage: undefined,
            finishReason: 'stop',
          }),
        }),
      }),
    ).rejects.toMatchObject({ reason: 'cancelled' })

    expect(finishAttempt).toHaveBeenCalledTimes(1)
    expect(finishAttempt.mock.calls[0]?.[0]).toMatchObject({ status: 'cancelled' })
  })

  it('observes a rejected completion promise when partial iteration fails', async () => {
    const { hooks } = createHooks()
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason)
    }
    process.on('unhandledRejection', onUnhandled)
    const completionError = new Error('completion failed')
    const deltas = (async function* () {
      yield 'partial'
      throw new Error('partial stream failed')
    })()

    try {
      await expect(
        executeTextStream({
          operationId: OPERATION_ID,
          operationType: 'discovery.analyze-idea',
          model: null,
          modelId: MODEL_ID,
          system: 'system',
          prompt: 'prompt',
          onTextDelta: () => undefined,
          hooks,
          limits,
          generate: () => ({
            deltas,
            completed: Promise.reject(completionError),
          }),
        }),
      ).rejects.toMatchObject({ reason: 'provider' })
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })
})
