// @vitest-environment node
/** Real PostgreSQL coverage for P11 execution ownership, fencing and recovery. */
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  beginOperationAttempt,
  claimQueuedOperation,
  finalizeOperationFailure,
  finalizeOperationSuccess,
  finishOperationAttempt,
  getOperationById,
  listAttemptsForOperation,
  listUsageRecordsForOperation,
  renewExecutionLease,
  requestOperationCancellation,
} from '@/server/ai/operations-store'
import {
  acquireExpiredExecution,
  getAiOperationalSummary,
  listRecoveryCandidates,
  reconcileAbandonedAttempts,
} from '@/server/ai/recovery-store'
import { DEFAULT_AI_RELIABILITY_CONFIG } from '@/server/ai/reliability-config'
import type { ExecutionAuthority } from '@/server/ai/execution-authority'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { expireOperationLease, registerWorkerOperation } from './p11-fixtures'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const CONFIG = { ...DEFAULT_AI_RELIABILITY_CONFIG, maxRecoveryAttempts: 2 }
const OWNER = 'worker:test-host:1:owner-a'
const OTHER_OWNER = 'worker:test-host:1:owner-b'
const LEASE_MS = 60_000

describe.runIf(HAS_INTEGRATION_ENV)('P11 execution ownership and recovery (PostgreSQL)', () => {
  const actors: ProjectIntegrationActor[] = []
  let owner: ProjectIntegrationActor

  beforeAll(async () => {
    owner = await createProjectIntegrationActor('p11-owner')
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

  async function claim(
    operationId: string,
    ownerId = OWNER,
  ): Promise<{ authority: ExecutionAuthority; attemptId: string | null }> {
    const claimed = await claimQueuedOperation(operationId, { owner: ownerId, leaseMs: LEASE_MS })
    if (!claimed) throw new Error('Operation was not claimed')
    return {
      authority: { owner: ownerId, generation: claimed.executionGeneration },
      attemptId: null,
    }
  }

  it('establishes exactly one execution owner under concurrent claims', async () => {
    const operationId = await registerWorkerOperation(owner)
    const [first, second] = await Promise.all([
      claimQueuedOperation(operationId, { owner: OWNER, leaseMs: LEASE_MS }),
      claimQueuedOperation(operationId, { owner: OTHER_OWNER, leaseMs: LEASE_MS }),
    ])
    const claimed = first ?? second
    expect([first, second].filter(Boolean)).toHaveLength(1)
    expect(claimed?.status).toBe('running')
    expect(claimed?.executionGeneration).toBe(1)
    expect(claimed?.executionOwner).toBeTruthy()
    expect(claimed?.leaseExpiresAt).toBeInstanceOf(Date)
    expect(await claimQueuedOperation(operationId, { owner: OWNER, leaseMs: LEASE_MS })).toBeNull()
  })

  it('renews only for the current owner and fences stale workers after recovery', async () => {
    const operationId = await registerWorkerOperation(owner)
    const { authority } = await claim(operationId)
    expect(await renewExecutionLease({ operationId, authority, leaseMs: LEASE_MS })).toBe(true)
    expect(
      await renewExecutionLease({
        operationId,
        authority: { owner: OTHER_OWNER, generation: authority.generation },
        leaseMs: LEASE_MS,
      }),
    ).toBe(false)

    await expireOperationLease(operationId)
    const recovery = await acquireExpiredExecution(operationId, CONFIG)
    expect(recovery?.decision).toBe('requeued')
    expect(recovery?.executionGeneration).toBe(authority.generation + 1)

    // Old worker cannot renew, start attempts, finalize success or finalize failure.
    expect(await renewExecutionLease({ operationId, authority, leaseMs: LEASE_MS })).toBe(false)
    await expect(
      beginOperationAttempt({ operationId, modelId: 'test-model', authority }),
    ).rejects.toMatchObject({ reason: 'conflict' })
    expect(await finalizeOperationSuccess(operationId, null, authority)).toBeNull()
    expect(
      await finalizeOperationFailure(operationId, { code: 'provider', message: 'safe' }, authority),
    ).toBeNull()
    expect((await getOperationById(operationId))?.status).toBe('queued')

    // A new claim receives a newer fencing generation and owns the operation.
    const { authority: nextAuthority } = await claim(operationId, OTHER_OWNER)
    expect(nextAuthority.generation).toBeGreaterThan(authority.generation)
    expect(
      await finalizeOperationFailure(
        operationId,
        { code: 'provider', message: 'safe' },
        nextAuthority,
      ),
    ).toMatchObject({ status: 'failed' })
  })

  it('rejects stale worker cancellation writes while preserving the cancellation winner', async () => {
    const operationId = await registerWorkerOperation(owner)
    const { authority: staleAuthority } = await claim(operationId)
    await expireOperationLease(operationId)
    await acquireExpiredExecution(operationId, CONFIG)
    const { authority: currentAuthority } = await claim(operationId, OTHER_OWNER)

    const requested = await requestOperationCancellation(owner.accountId, operationId)
    expect(requested?.status).toBe('cancellation_requested')

    expect(
      await finalizeOperationFailure(
        operationId,
        { code: 'provider', message: 'safe' },
        staleAuthority,
      ),
    ).toBeNull()
    const cancelled = await finalizeOperationFailure(
      operationId,
      { code: 'cancelled', message: 'cancelled' },
      currentAuthority,
    )
    expect(cancelled?.status).toBe('cancelled')
  })

  it('finalizes ambiguous provider execution as interrupted with honest unknown usage', async () => {
    const operationId = await registerWorkerOperation(owner)
    const { authority } = await claim(operationId)
    const descriptor = await beginOperationAttempt({
      operationId,
      modelId: 'test-model',
      authority,
    })
    expect(descriptor.attemptId).toBeTruthy()

    await expireOperationLease(operationId)
    const recovery = await acquireExpiredExecution(operationId, CONFIG)
    expect(recovery).toMatchObject({
      decision: 'interrupted',
      interruptionReason: 'ambiguous-provider-execution',
      attemptCount: 1,
    })

    const row = await getOperationById(operationId)
    expect(row?.status).toBe('failed')
    expect(row?.errorCode).toBe('interrupted')
    expect(row?.executionOwner).toBeNull()
    expect(row?.leaseExpiresAt).toBeNull()

    expect(await reconcileAbandonedAttempts(operationId)).toBe(1)
    const attempts = await listAttemptsForOperation(operationId)
    expect(attempts).toHaveLength(1)
    expect(attempts[0]).toMatchObject({ status: 'failed', usageStatus: 'unknown' })
    const usage = await listUsageRecordsForOperation(operationId)
    expect(usage).toHaveLength(1)
    expect(usage[0]).toMatchObject({ usageStatus: 'unknown', totalTokens: null })
  })

  it('keeps late usage evidence without reviving the interrupted operation', async () => {
    const operationId = await registerWorkerOperation(owner)
    const { authority } = await claim(operationId)
    const descriptor = await beginOperationAttempt({
      operationId,
      modelId: 'test-model',
      authority,
    })
    if (!descriptor.attemptId) throw new Error('Expected an attempt id')
    await expireOperationLease(operationId)
    await acquireExpiredExecution(operationId, CONFIG)
    await reconcileAbandonedAttempts(operationId)

    await finishOperationAttempt({
      operationId,
      attemptId: descriptor.attemptId,
      modelId: 'test-model',
      status: 'succeeded',
      usage: {
        inputTokens: 11,
        outputTokens: 5,
        totalTokens: 16,
        cachedInputTokens: null,
        reasoningTokens: null,
        usageStatus: 'reported',
      },
      durationMs: 10,
      errorCode: null,
    })

    const row = await getOperationById(operationId)
    expect(row?.status).toBe('failed')
    expect(row?.errorCode).toBe('interrupted')
    const attempts = await listAttemptsForOperation(operationId)
    expect(attempts[0]).toMatchObject({ status: 'failed', usageStatus: 'reported' })
    expect(attempts[0]?.totalTokens).toBe(16)
    const usage = await listUsageRecordsForOperation(operationId)
    expect(usage).toHaveLength(1)
    expect(usage[0]).toMatchObject({ usageStatus: 'reported', totalTokens: 16 })
  })

  it('finalizes cancellation-requested orphans as cancelled', async () => {
    const operationId = await registerWorkerOperation(owner)
    await claim(operationId)
    await requestOperationCancellation(owner.accountId, operationId)
    await expireOperationLease(operationId)
    const recovery = await acquireExpiredExecution(operationId, CONFIG)
    expect(recovery).toMatchObject({
      decision: 'cancelled',
      interruptionReason: 'cancellation-requested-orphan',
    })
    const row = await getOperationById(operationId)
    expect(row?.status).toBe('cancelled')
    expect(row?.cancelledAt).not.toBeNull()
  })

  it('never redispatches ambiguous legacy nonterminal operations', async () => {
    const operationId = await registerWorkerOperation(owner)
    await getDatabase()
      .update(schema.executionOperations)
      .set({
        status: 'running',
        startedAt: sql`now() - interval '2 hours'`,
        attemptCount: 0,
      })
      .where(eq(schema.executionOperations.id, operationId))

    const recovery = await acquireExpiredExecution(operationId, CONFIG)
    expect(recovery).toMatchObject({
      decision: 'interrupted',
      interruptionReason: 'legacy-nonterminal-operation',
    })
    const row = await getOperationById(operationId)
    expect(row?.status).toBe('failed')
    expect(row?.errorCode).toBe('interrupted')
  })

  it('stops redispatching once the recovery budget is exhausted', async () => {
    const operationId = await registerWorkerOperation(owner)
    const { authority } = await claim(operationId)
    expect(authority.generation).toBe(1)
    await getDatabase()
      .update(schema.executionOperations)
      .set({ recoveryAttempts: CONFIG.maxRecoveryAttempts })
      .where(eq(schema.executionOperations.id, operationId))
    await expireOperationLease(operationId)

    const recovery = await acquireExpiredExecution(operationId, CONFIG)
    expect(recovery).toMatchObject({
      decision: 'interrupted',
      interruptionReason: 'recovery-budget-exhausted',
    })
  })

  it('allows only one recovery coordinator to acquire an expired execution', async () => {
    const operationId = await registerWorkerOperation(owner)
    await claim(operationId)
    await expireOperationLease(operationId)
    const [first, second] = await Promise.all([
      acquireExpiredExecution(operationId, CONFIG),
      acquireExpiredExecution(operationId, CONFIG),
    ])
    expect([first, second].filter(Boolean)).toHaveLength(1)
  })

  it('returns bounded recovery candidates only for nonterminal operations', async () => {
    const runningId = await registerWorkerOperation(owner)
    await claim(runningId)
    const terminalId = await registerWorkerOperation(owner)
    await claim(terminalId)
    await finalizeOperationSuccess(terminalId, null, {
      owner: OWNER,
      generation: 1,
    })

    const candidates = await listRecoveryCandidates(100)
    const ids = candidates.map((candidate) => candidate.id)
    expect(ids).toContain(runningId)
    expect(ids).not.toContain(terminalId)
  })

  it('exposes a bounded operational read model without artifact content', async () => {
    const operationId = await registerWorkerOperation(owner)
    await claim(operationId)
    await expireOperationLease(operationId)
    const summary = await getAiOperationalSummary()
    expect(summary.runningCount).toBeGreaterThanOrEqual(1)
    expect(summary.expiredLeaseCount).toBeGreaterThanOrEqual(1)
    expect(summary.oldestQueuedAgeSeconds === null || summary.oldestQueuedAgeSeconds >= 0).toBe(
      true,
    )
    expect('result' in summary).toBe(false)
  })
})
