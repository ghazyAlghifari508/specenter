// @vitest-environment node
/**
 * P11 worker failure, interruption and usage-consistency coverage against real
 * PostgreSQL with deterministic provider doubles.
 */
import { APICallError } from 'ai'
import { inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { StructuredGenerator } from '@/server/ai/execution'
import { startDurableTechStackRecommendationForAccount } from '@/server/ai/durable-operations'
import {
  beginOperationAttempt,
  claimQueuedOperation,
  finalizeOperationSuccess,
  getOperationById,
  listAttemptsForOperation,
  listUsageRecordsForOperation,
} from '@/server/ai/operations-store'
import { acquireExpiredExecution, reconcileAbandonedAttempts } from '@/server/ai/recovery-store'
import { DEFAULT_AI_RELIABILITY_CONFIG } from '@/server/ai/reliability-config'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import {
  expireOperationLease,
  modelOutputFor,
  seedConfirmedProject,
  structuredResponse,
} from './p11-fixtures'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const CONFIG = { ...DEFAULT_AI_RELIABILITY_CONFIG, maxRecoveryAttempts: 2 }
const FAST_LIMITS = { timeoutMs: 5_000, maxOutputTokens: 500, maxAttempts: 3, backoffBaseMs: 0 }

function retryableProviderError(): APICallError {
  return new APICallError({
    message: 'temporary provider failure',
    url: 'https://provider.invalid/test',
    statusCode: 503,
    isRetryable: true,
    requestBodyValues: undefined,
    data: undefined,
  })
}

function hangingGenerator(): StructuredGenerator {
  return (request) =>
    new Promise((_, reject) => {
      const abort = () => reject(request.abortSignal.reason ?? new Error('aborted'))
      if (request.abortSignal.aborted) {
        abort()
        return
      }
      request.abortSignal.addEventListener('abort', abort, { once: true })
    })
}

describe.runIf(HAS_INTEGRATION_ENV)('P11 worker failure and usage consistency (PostgreSQL)', () => {
  const actors: ProjectIntegrationActor[] = []
  let owner: ProjectIntegrationActor

  beforeAll(async () => {
    owner = await createProjectIntegrationActor('p11-worker')
    actors.push(owner)
  })

  afterAll(async () => {
    const accountIds = actors.map((actor) => actor.accountId)
    const db = getDatabase()
    await db.delete(schema.usageRecords).where(inArray(schema.usageRecords.accountId, accountIds))
    await db
      .delete(schema.executionOperationAttempts)
      .where(
        inArray(
          schema.executionOperationAttempts.operationId,
          db
            .select({ id: schema.executionOperations.id })
            .from(schema.executionOperations)
            .where(inArray(schema.executionOperations.accountId, accountIds)),
        ),
      )
    await db
      .delete(schema.executionOperations)
      .where(inArray(schema.executionOperations.accountId, accountIds))
    await cleanupProjectIntegrationActors(actors)
    await closeDatabase()
  })

  async function startOperation(
    label: string,
    generator: StructuredGenerator,
    limits: typeof FAST_LIMITS = FAST_LIMITS,
  ): Promise<{ operationId: string; confirmed: ConfirmedDiscoveryContext }> {
    const { project, confirmed } = await seedConfirmedProject(owner, label)
    const started = await startDurableTechStackRecommendationForAccount(
      owner.accountId,
      { projectId: project.id, confirmedDiscovery: confirmed },
      { structuredGenerator: generator, limits },
      async (operationId) => operationId,
    )
    if (!started.ok) throw new Error(`Could not start operation: ${started.reason}`)
    return { operationId: started.operationId, confirmed }
  }

  it('safely redispatches interruption before any provider attempt', async () => {
    const generator = vi.fn<StructuredGenerator>()
    const { operationId, confirmed } = await startOperation('p11-before-provider', generator)
    const model = modelOutputFor(confirmed)
    generator.mockImplementation(async () => structuredResponse(model.output))

    const claimed = await claimQueuedOperation(operationId, {
      owner: 'worker:crashed-before-provider',
      leaseMs: 60_000,
    })
    expect(claimed?.attemptCount).toBe(0)
    await expireOperationLease(operationId)
    const recovery = await acquireExpiredExecution(operationId, CONFIG)
    expect(recovery?.decision).toBe('requeued')
    expect((await getOperationById(operationId))?.status).toBe('queued')

    const outcome = await runDurableAiOperationJob(
      { operationId },
      { overrides: { structuredGenerator: generator, limits: FAST_LIMITS } },
    )
    expect(outcome.status).toBe('completed')
    expect(generator).toHaveBeenCalledTimes(1)
    expect((await getOperationById(operationId))?.status).toBe('succeeded')
  })

  it('never replays ambiguous provider execution after interruption', async () => {
    const generator = vi.fn<StructuredGenerator>()
    const { operationId, confirmed } = await startOperation('p11-ambiguous', generator)
    const model = modelOutputFor(confirmed)
    generator.mockImplementation(async () => structuredResponse(model.output))

    const claimed = await claimQueuedOperation(operationId, {
      owner: 'worker:crashed-after-provider',
      leaseMs: 60_000,
    })
    if (!claimed) throw new Error('Expected claim')
    const authority = {
      owner: 'worker:crashed-after-provider',
      generation: claimed.executionGeneration,
    }
    await beginOperationAttempt({ operationId, modelId: 'test-model', authority })
    await expireOperationLease(operationId)
    const recovery = await acquireExpiredExecution(operationId, CONFIG)
    expect(recovery?.decision).toBe('interrupted')
    await reconcileAbandonedAttempts(operationId)

    const outcome = await runDurableAiOperationJob(
      { operationId },
      { overrides: { structuredGenerator: generator, limits: FAST_LIMITS } },
    )
    expect(outcome).toMatchObject({ status: 'skipped', reason: 'not-queued' })
    expect(generator).not.toHaveBeenCalled()
    const row = await getOperationById(operationId)
    expect(row?.status).toBe('failed')
    expect(row?.errorCode).toBe('interrupted')

    // An explicit user retry creates a fresh operation and is the only way to
    // ask the provider again after an ambiguous interruption.
    const retry = await startOperation('p11-explicit-retry', generator)
    generator.mockImplementation(async () =>
      structuredResponse(modelOutputFor(retry.confirmed).output),
    )
    const retryOutcome = await runDurableAiOperationJob(
      { operationId: retry.operationId },
      { overrides: { structuredGenerator: generator, limits: FAST_LIMITS } },
    )
    expect(retryOutcome.status).toBe('completed')
    expect(retry.operationId).not.toBe(operationId)
  })

  it('records a provider timeout as a timed-out attempt with unknown usage', async () => {
    const { operationId } = await startOperation('p11-timeout', hangingGenerator(), {
      ...FAST_LIMITS,
      timeoutMs: 150,
      maxAttempts: 1,
    })
    const outcome = await runDurableAiOperationJob(
      { operationId },
      {
        overrides: {
          structuredGenerator: hangingGenerator(),
          limits: { ...FAST_LIMITS, timeoutMs: 150, maxAttempts: 1 },
        },
      },
    )
    expect(outcome).toMatchObject({ status: 'failed', reason: 'timeout' })
    const attempts = await listAttemptsForOperation(operationId)
    expect(attempts).toHaveLength(1)
    expect(attempts[0]?.status).toBe('timed_out')
    expect(attempts[0]?.usageStatus).toBe('unknown')
    expect(attempts[0]?.totalTokens).toBeNull()
  })

  it('retries a temporary provider failure within the shared attempt budget', async () => {
    let calls = 0
    const generator = vi.fn<StructuredGenerator>()
    const { operationId, confirmed } = await startOperation('p11-retry', generator)
    const model = modelOutputFor(confirmed)
    generator.mockImplementation(async () => {
      calls += 1
      if (calls === 1) throw retryableProviderError()
      return structuredResponse(model.output)
    })
    const outcome = await runDurableAiOperationJob(
      { operationId },
      { overrides: { structuredGenerator: generator, limits: FAST_LIMITS } },
    )
    expect(outcome.status).toBe('completed')
    expect(generator).toHaveBeenCalledTimes(2)
    const attempts = await listAttemptsForOperation(operationId)
    expect(attempts.map((attempt) => attempt.status)).toEqual(['failed', 'succeeded'])
    expect(await listUsageRecordsForOperation(operationId)).toHaveLength(2)
  })

  it('bounds repair attempts for invalid structured output', async () => {
    const generator = vi.fn<StructuredGenerator>(async () => structuredResponse({ nope: true }))
    const { operationId } = await startOperation('p11-repair', generator, {
      ...FAST_LIMITS,
      maxAttempts: 2,
    })
    const outcome = await runDurableAiOperationJob(
      { operationId },
      { overrides: { structuredGenerator: generator, limits: { ...FAST_LIMITS, maxAttempts: 2 } } },
    )
    expect(outcome).toMatchObject({ status: 'failed', reason: 'invalid-output' })
    const attempts = await listAttemptsForOperation(operationId)
    expect(attempts).toHaveLength(2)
    expect(attempts.every((attempt) => attempt.status === 'invalid_output')).toBe(true)
  })

  it('preserves reported zero usage and never fabricates missing usage as zero', async () => {
    const zeroGenerator = vi.fn<StructuredGenerator>()
    const zero = await startOperation('p11-zero-usage', zeroGenerator)
    zeroGenerator.mockImplementation(async () =>
      structuredResponse(modelOutputFor(zero.confirmed).output, {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      }),
    )
    await runDurableAiOperationJob(
      { operationId: zero.operationId },
      { overrides: { structuredGenerator: zeroGenerator, limits: FAST_LIMITS } },
    )
    const zeroUsage = await listUsageRecordsForOperation(zero.operationId)
    expect(zeroUsage).toHaveLength(1)
    expect(zeroUsage[0]).toMatchObject({ usageStatus: 'reported', totalTokens: 0 })

    const missingGenerator = vi.fn<StructuredGenerator>()
    const missing = await startOperation('p11-missing-usage', missingGenerator)
    missingGenerator.mockImplementation(async () =>
      structuredResponse(modelOutputFor(missing.confirmed).output, {}),
    )
    await runDurableAiOperationJob(
      { operationId: missing.operationId },
      { overrides: { structuredGenerator: missingGenerator, limits: FAST_LIMITS } },
    )
    const missingUsage = await listUsageRecordsForOperation(missing.operationId)
    expect(missingUsage).toHaveLength(1)
    expect(missingUsage[0]?.usageStatus).toBe('missing')
    expect(missingUsage[0]?.totalTokens).toBeNull()
  })

  it('does not replay a persisted successful result', async () => {
    const generator = vi.fn<StructuredGenerator>()
    const { operationId, confirmed } = await startOperation('p11-persisted', generator)
    const claimed = await claimQueuedOperation(operationId, {
      owner: 'worker:persisted',
      leaseMs: 60_000,
    })
    if (!claimed) throw new Error('Expected claim')
    await finalizeOperationSuccess(
      operationId,
      { operationType: 'tech-stack.recommend-stack', result: modelOutputFor(confirmed).output },
      { owner: 'worker:persisted', generation: claimed.executionGeneration },
    )
    const outcome = await runDurableAiOperationJob(
      { operationId },
      { overrides: { structuredGenerator: generator, limits: FAST_LIMITS } },
    )
    expect(outcome).toMatchObject({ status: 'skipped', reason: 'not-queued' })
    expect(generator).not.toHaveBeenCalled()
  })

  it('leaves an operation nonterminal when worker shutdown interrupts the provider attempt', async () => {
    const shutdown = new AbortController()
    const generator: StructuredGenerator = (request) =>
      new Promise((_, reject) => {
        const abort = () => reject(request.abortSignal.reason ?? new Error('aborted'))
        if (request.abortSignal.aborted) {
          abort()
          return
        }
        request.abortSignal.addEventListener(
          'abort',
          () => {
            abort()
          },
          { once: true },
        )
        shutdown.abort()
      })
    const { operationId } = await startOperation('p11-shutdown', generator)
    const outcome = await runDurableAiOperationJob(
      { operationId },
      {
        overrides: { structuredGenerator: generator, limits: FAST_LIMITS },
        signal: shutdown.signal,
      },
    )
    expect(outcome).toMatchObject({ status: 'failed', reason: 'interrupted' })
    const row = await getOperationById(operationId)
    // Recovery, not the dying worker, resolves the operation.
    expect(row?.status).toBe('running')
    expect(row?.executionOwner).not.toBeNull()
  })
})
