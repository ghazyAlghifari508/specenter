import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { AiOperationRow } from '@/server/ai/operations-store'

const { operationId, accountId } = vi.hoisted(() => ({
  operationId: '10000000-0000-4000-8000-000000000099',
  accountId: '20000000-0000-4000-8000-000000000099',
}))

vi.mock('@/server/ai/access-policy', () => ({
  assertAiOperationAccess: vi.fn(async () => undefined),
}))

vi.mock('@/server/ai/operations-store', () => {
  const row: AiOperationRow = {
    id: operationId,
    accountId,
    projectId: null,
    operationType: 'discovery.analyze-idea',
    executionMode: 'interactive',
    status: 'running',
    modelId: 'test-model',
    provider: '9router',
    requestFingerprint: 'fingerprint',
    sourceRevisions: {},
    attemptCount: 0,
    workerJobId: null,
    executionOwner: 'interactive:test-owner',
    executionGeneration: 1,
    leaseExpiresAt: new Date(1_000),
    lastHeartbeatAt: new Date(0),
    dispatchAttempts: 0,
    lastDispatchAt: null,
    recoveryAttempts: 0,
    lastRecoveryAt: null,
    interruptionReason: null,
    executableInput: null,
    result: null,
    progress: null,
    progressUpdatedAt: null,
    errorCode: null,
    errorMessage: null,
    errorDetail: null,
    createdAt: new Date(0),
    startedAt: new Date(0),
    completedAt: null,
    cancelledAt: null,
  }
  return {
    getOperationById: vi.fn(async () => null),
    registerOperation: vi.fn(async () => ({ status: 'created', operation: row })),
    startInteractiveOperation: vi.fn(async () => row),
    createPersistentExecutionHooks: vi.fn(() => ({
      beginAttempt: vi.fn(),
      finishAttempt: vi.fn(),
    })),
    isOperationCancellationRequested: vi.fn(async () => false),
    finalizeOperationSuccess: vi.fn(async () => row),
    finalizeOperationFailure: vi.fn(async () => ({ ...row, status: 'cancelled' })),
    parseStoredOperationResult: vi.fn(() => null),
  }
})

import { finalizeOperationFailure } from '@/server/ai/operations-store'
import { runInteractiveOperation } from '@/server/ai/operation-runner'

describe('interactive operation caller cancellation', () => {
  it('persists the validated result using the shared operation payload shape', async () => {
    const { finalizeOperationSuccess } = await import('@/server/ai/operations-store')
    const result = { categoryKey: 'generic' }
    vi.mocked(finalizeOperationSuccess).mockResolvedValueOnce(null)

    const outcome = await runInteractiveOperation({
      accountId,
      projectId: null,
      operationType: 'discovery.analyze-idea',
      operationId,
      requestFingerprint: 'fingerprint',
      sourceRevisions: {},
      modelId: 'test-model',
      resultSchema: z.object({ categoryKey: z.string() }),
      execute: vi.fn(async () => result),
    })

    expect(outcome).toMatchObject({ ok: false, reason: 'unavailable' })
    expect(finalizeOperationSuccess).toHaveBeenCalledWith(
      operationId,
      {
        operationType: 'discovery.analyze-idea',
        result,
      },
      { owner: expect.stringMatching(/^interactive:/), generation: 1 },
    )
  })

  it('forwards an external abort signal and records one cancelled outcome', async () => {
    const controller = new AbortController()
    let providerSignal: AbortSignal | undefined
    const execute = vi.fn(async ({ signal }: { signal: AbortSignal }) => {
      providerSignal = signal
      await new Promise<void>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
      return { categoryKey: 'generic' }
    })

    const pending = runInteractiveOperation({
      accountId,
      projectId: null,
      operationType: 'discovery.analyze-idea',
      operationId,
      requestFingerprint: 'fingerprint',
      sourceRevisions: {},
      modelId: 'test-model',
      resultSchema: z.object({ categoryKey: z.string() }),
      signal: controller.signal,
      execute,
    })
    await vi.waitFor(() => expect(providerSignal).toBeDefined())
    controller.abort()

    await expect(pending).resolves.toMatchObject({ ok: false, reason: 'cancelled' })
    expect(providerSignal?.aborted).toBe(true)
    expect(execute).toHaveBeenCalledTimes(1)
    expect(finalizeOperationFailure).toHaveBeenCalledTimes(1)
  })
})
