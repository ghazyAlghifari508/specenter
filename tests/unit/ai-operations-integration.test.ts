// @vitest-environment node
/** Real PostgreSQL integration coverage for P06 operation tracking. */
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  beginOperationAttempt,
  claimQueuedOperation,
  finishOperationAttempt,
  finalizeOperationFailure,
  finalizeOperationSuccess,
  getOperationForAccount,
  listAttemptsForOperation,
  listUsageRecordsForOperation,
  registerOperation,
  requestOperationCancellation,
  summarizeAccountUsage,
  countActiveOperationsForAccount,
  type AiOperationRow,
} from '@/server/ai/operations-store'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function operationId(): string {
  return globalThis.crypto.randomUUID()
}

function baseInput(actor: ProjectIntegrationActor, id = operationId()) {
  return {
    operationId: id,
    accountId: actor.accountId,
    projectId: null,
    operationType: 'discovery.analyze-idea' as const,
    executionMode: 'interactive' as const,
    modelId: 'specenter-test',
    requestFingerprint: 'fingerprint-a',
    sourceRevisions: {},
  }
}

async function runningOperation(actor: ProjectIntegrationActor): Promise<AiOperationRow> {
  const id = operationId()
  await registerOperation(baseInput(actor, id))
  const running = await claimQueuedOperation(id)
  if (!running) throw new Error('Operation was not claimed')
  return running
}

describe.runIf(HAS_INTEGRATION_ENV)('P06 AI operation persistence (PostgreSQL)', () => {
  const actors: ProjectIntegrationActor[] = []
  let owner: ProjectIntegrationActor
  let other: ProjectIntegrationActor

  beforeAll(async () => {
    owner = await createProjectIntegrationActor('ai-a')
    other = await createProjectIntegrationActor('ai-b')
    actors.push(owner, other)
  })

  afterAll(async () => {
    const accountIds = actors.map((actor) => actor.accountId)
    await getDatabase()
      .delete(schema.usageRecords)
      .where(inArray(schema.usageRecords.accountId, accountIds))
    await getDatabase()
      .delete(schema.executionOperationAttempts)
      .where(
        inArray(
          schema.executionOperationAttempts.operationId,
          getDatabase()
            .select({ id: schema.executionOperations.id })
            .from(schema.executionOperations)
            .where(inArray(schema.executionOperations.accountId, accountIds)),
        ),
      )
    await getDatabase()
      .delete(schema.executionOperations)
      .where(inArray(schema.executionOperations.accountId, accountIds))
    await cleanupProjectIntegrationActors(actors)
    await closeDatabase()
  })

  it('enforces operation identity, ownership, and terminal transitions', async () => {
    const id = operationId()
    const created = await registerOperation(baseInput(owner, id))
    expect(created.status).toBe('created')
    expect((await registerOperation(baseInput(owner, id))).status).toBe('existing')
    expect(
      await registerOperation({ ...baseInput(owner, id), requestFingerprint: 'different' }),
    ).toEqual({ status: 'conflict' })
    expect(await registerOperation({ ...baseInput(other, id) })).toEqual({ status: 'conflict' })
    expect(await getOperationForAccount(other.accountId, id)).toBeNull()

    const running = await claimQueuedOperation(id)
    expect(running?.status).toBe('running')
    expect(await claimQueuedOperation(id)).toBeNull()
    const succeeded = await finalizeOperationSuccess(id, {
      operationType: 'discovery.analyze-idea',
      result: { categoryKey: 'generic' },
    })
    expect(succeeded?.status).toBe('succeeded')
    expect(await finalizeOperationSuccess(id, null)).toBeNull()
    expect(await finalizeOperationFailure(id, { code: 'provider', message: 'safe' })).toBeNull()
    expect((await getOperationForAccount(owner.accountId, id))?.status).toBe('succeeded')
  })

  it('records bounded retries and idempotent per-attempt usage', async () => {
    const operation = await runningOperation(owner)
    const first = await beginOperationAttempt({
      operationId: operation.id,
      modelId: 'specenter-test',
    })
    const firstFinish = {
      operationId: operation.id,
      attemptId: first.attemptId ?? '',
      modelId: 'specenter-test',
      status: 'failed' as const,
      usage: {
        inputTokens: 10,
        outputTokens: 4,
        totalTokens: 14,
        cachedInputTokens: null,
        reasoningTokens: null,
        usageStatus: 'reported' as const,
      },
      durationMs: 25,
      errorCode: 'provider',
    }
    await finishOperationAttempt(firstFinish)
    await finishOperationAttempt(firstFinish)

    const second = await beginOperationAttempt({
      operationId: operation.id,
      modelId: 'specenter-test',
    })
    await finishOperationAttempt({
      operationId: operation.id,
      attemptId: second.attemptId ?? '',
      modelId: 'specenter-test',
      status: 'succeeded' as const,
      usage: {
        inputTokens: 20,
        outputTokens: 8,
        totalTokens: 28,
        cachedInputTokens: null,
        reasoningTokens: null,
        usageStatus: 'reported' as const,
      },
      durationMs: 30,
      errorCode: null,
    })

    expect(
      (await listAttemptsForOperation(operation.id)).map((attempt) => attempt.attemptNumber),
    ).toEqual([1, 2])
    expect(await listUsageRecordsForOperation(operation.id)).toHaveLength(2)
    expect((await summarizeAccountUsage(owner.accountId)).recordCount).toBeGreaterThanOrEqual(2)
  })

  it('does not start attempts or let success win after cancellation', async () => {
    const operation = await runningOperation(owner)
    const requested = await requestOperationCancellation(other.accountId, operation.id)
    expect(requested).toBeNull()
    const cancellation = await requestOperationCancellation(owner.accountId, operation.id)
    expect(cancellation?.status).toBe('cancellation_requested')
    await expect(
      beginOperationAttempt({ operationId: operation.id, modelId: 'specenter-test' }),
    ).rejects.toMatchObject({ reason: 'cancelled' })
    expect(await finalizeOperationSuccess(operation.id, null)).toBeNull()
    const failed = await finalizeOperationFailure(operation.id, {
      code: 'cancelled',
      message: 'cancelled',
    })
    expect(failed?.status).toBe('cancelled')
    expect(failed?.cancelledAt).not.toBeNull()
  })

  it('cancels queued work without reviving it', async () => {
    const id = operationId()
    await registerOperation({ ...baseInput(owner, id), executionMode: 'worker' })
    const cancelled = await requestOperationCancellation(owner.accountId, id)
    expect(cancelled?.status).toBe('cancelled')
    expect(await claimQueuedOperation(id)).toBeNull()
    expect(await finalizeOperationSuccess(id, null)).toBeNull()
  })

  it('rejects duplicate attempt identities and preserves terminal attempt state', async () => {
    const operation = await runningOperation(owner)
    const attempt = await beginOperationAttempt({
      operationId: operation.id,
      modelId: 'specenter-test',
    })
    const finish = {
      operationId: operation.id,
      attemptId: attempt.attemptId ?? '',
      modelId: 'specenter-test',
      status: 'invalid_output' as const,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        cachedInputTokens: null,
        reasoningTokens: null,
        usageStatus: 'unknown' as const,
      },
      durationMs: 0,
      errorCode: 'invalid-output',
    }
    const invalid = await finishOperationAttempt(finish)
    expect(invalid?.status).toBe('invalid_output')
    const duplicate = await finishOperationAttempt({ ...finish, status: 'succeeded' })
    expect(duplicate?.status).toBe('invalid_output')
    expect(await listUsageRecordsForOperation(operation.id)).toHaveLength(1)
    await expect(
      getDatabase().insert(schema.executionOperationAttempts).values({
        operationId: operation.id,
        attemptNumber: attempt.attemptNumber,
        modelId: 'specenter-test',
      }),
    ).rejects.toThrow()
  })

  it('reports factual usage without inventing credit or monetary values', async () => {
    const before = await summarizeAccountUsage(owner.accountId)
    const operation = await runningOperation(owner)
    const attempt = await beginOperationAttempt({
      operationId: operation.id,
      modelId: 'specenter-test',
    })
    await finishOperationAttempt({
      operationId: operation.id,
      attemptId: attempt.attemptId ?? '',
      modelId: 'specenter-test',
      status: 'succeeded',
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        cachedInputTokens: null,
        reasoningTokens: null,
        usageStatus: 'reported',
      },
      durationMs: 1,
      errorCode: null,
    })
    const after = await summarizeAccountUsage(owner.accountId)
    expect(after.recordCount).toBe(before.recordCount + 1)
    expect(after.totalTokens).toBe(before.totalTokens)
    expect(after.reportedRecords).toBe(before.reportedRecords + 1)
    expect('creditBalance' in after).toBe(false)
  })

  it('keeps account usage isolated from another account', async () => {
    const otherBefore = await summarizeAccountUsage(other.accountId)
    const operation = await runningOperation(owner)
    const attempt = await beginOperationAttempt({
      operationId: operation.id,
      modelId: 'specenter-test',
    })
    await finishOperationAttempt({
      operationId: operation.id,
      attemptId: attempt.attemptId ?? '',
      modelId: 'specenter-test',
      status: 'failed',
      usage: {
        inputTokens: 3,
        outputTokens: 2,
        totalTokens: 5,
        cachedInputTokens: null,
        reasoningTokens: null,
        usageStatus: 'partial',
      },
      durationMs: 1,
      errorCode: 'provider',
    })
    expect(await summarizeAccountUsage(other.accountId)).toEqual(otherBefore)
    const rows = await getDatabase()
      .select({ accountId: schema.usageRecords.accountId })
      .from(schema.usageRecords)
      .where(eq(schema.usageRecords.operationId, operation.id))
    expect(rows).toEqual([{ accountId: owner.accountId }])
  })

  it('counts only active operations for the operational safeguard', async () => {
    const operation = await runningOperation(owner)
    const before = await countActiveOperationsForAccount(owner.accountId)
    expect(before).toBeGreaterThanOrEqual(1)
    await finalizeOperationFailure(operation.id, { code: 'provider', message: 'safe' })
    const after = await countActiveOperationsForAccount(owner.accountId)
    expect(after).toBe(before - 1)
  })
})
