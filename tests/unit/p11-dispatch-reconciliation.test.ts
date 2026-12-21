// @vitest-environment node
/** Real PostgreSQL + real pg-boss coverage for P11 dispatch reconciliation. */
import { PgBoss } from 'pg-boss'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDatabaseConfig } from '@/db/config'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { eq } from 'drizzle-orm'
import {
  claimQueuedOperation,
  finalizeOperationSuccess,
  getOperationById,
  requestOperationCancellation,
} from '@/server/ai/operations-store'
import { createAiOperationQueuePort, type AiOperationQueuePort } from '@/server/ai/queue'
import {
  runRecoveryCycle,
  startRecoveryCoordinator,
  type RecoveryCycleReport,
} from '@/server/ai/recovery'
import { DEFAULT_AI_RELIABILITY_CONFIG } from '@/server/ai/reliability-config'
import { AI_OPERATION_QUEUE_OPTIONS } from '@/server/ai/worker-protocol'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { cleanupAiOperationsForAccounts, registerWorkerOperation } from './p11-fixtures'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const TEST_CONFIG = {
  ...DEFAULT_AI_RELIABILITY_CONFIG,
  dispatchGraceMs: 0,
  maxDispatchAttempts: 3,
  maxRecoveryAttempts: 2,
  recoveryIntervalMs: 10,
  recoveryErrorBackoffMs: 100,
  recoveryBatchSize: 100,
}

describe.runIf(HAS_INTEGRATION_ENV)(
  'P11 durable dispatch reconciliation (PostgreSQL + pg-boss)',
  () => {
    let actor: ProjectIntegrationActor
    let boss: PgBoss
    let queueName: string
    let port: AiOperationQueuePort

    beforeAll(async () => {
      queueName = `ai-operation-execute-p11-${globalThis.crypto.randomUUID().slice(0, 8)}`
      boss = new PgBoss({
        connectionString: loadDatabaseConfig().url,
        schema: 'pgboss',
        application_name: 'specenter-p11-dispatch-test',
        max: 4,
        migrate: true,
        createSchema: true,
        schedule: false,
        supervise: false,
      })
      await boss.start()
      await boss.createQueue(queueName, AI_OPERATION_QUEUE_OPTIONS)
      port = createAiOperationQueuePort(boss, queueName)
    })

    beforeEach(async () => {
      // One isolated account per test keeps recovery scans deterministic.
      actor = await createProjectIntegrationActor('p11-dispatch')
    })

    afterEach(async () => {
      await cleanupAiOperationsForAccounts([actor.accountId])
      await cleanupProjectIntegrationActors([actor])
    })

    afterAll(async () => {
      await boss.deleteQueue(queueName).catch(() => undefined)
      await boss.stop({ graceful: false, close: true })
      await closeDatabase()
    })

    const scope = () => ({ accountIds: [actor.accountId] })

    it('dispatches a queued operation with no usable job and persists the deterministic job id', async () => {
      const operationId = await registerWorkerOperation(actor)
      const report = await runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() })
      expect(report.dispatchRecovered).toBe(1)
      const job = await port.getJob(operationId)
      expect(job?.id).toBe(operationId)
      expect(job?.state).toBe('created')
      const row = await getOperationById(operationId)
      expect(row?.workerJobId).toBe(operationId)
      expect(row?.dispatchAttempts).toBe(1)
    })

    it('keeps duplicate dispatch harmless', async () => {
      const operationId = await registerWorkerOperation(actor)
      await runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() })
      await runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() })
      expect(await port.send(operationId)).toBeNull()
      const jobs = await boss.findJobs<{ operationId: string }>(queueName, {
        queued: true,
        limit: 100,
      })
      expect(jobs.filter((job) => job.data.operationId === operationId)).toHaveLength(1)
    })

    it('replaces a terminal job that still references a queued operation', async () => {
      const operationId = await registerWorkerOperation(actor)
      await runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() })
      await boss.cancel(queueName, operationId)
      expect((await port.getJob(operationId))?.state ?? 'missing').toBe('cancelled')

      const report = await runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() })
      expect(report.dispatchRecovered).toBe(1)
      expect((await port.getJob(operationId))?.state).toBe('created')
    })

    it('never redispatches a terminal operation', async () => {
      const operationId = await registerWorkerOperation(actor)
      const claimed = await claimQueuedOperation(operationId, {
        owner: 'worker:test-host:1:terminal',
        leaseMs: 60_000,
      })
      if (!claimed) throw new Error('Expected claim')
      await finalizeOperationSuccess(
        operationId,
        { operationType: 'tech-stack.recommend-stack', result: { ok: true } },
        {
          owner: 'worker:test-host:1:terminal',
          generation: claimed.executionGeneration,
        },
      )
      await runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() })
      expect(await port.getJob(operationId)).toBeNull()
    })

    it('never redispatches a cancelled operation', async () => {
      const operationId = await registerWorkerOperation(actor)
      await requestOperationCancellation(actor.accountId, operationId)
      await runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() })
      expect(await port.getJob(operationId)).toBeNull()
      expect((await getOperationById(operationId))?.status).toBe('cancelled')
    })

    it('creates at most one active job under concurrent reconciliation', async () => {
      const operationId = await registerWorkerOperation(actor)
      await Promise.all([
        runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() }),
        runRecoveryCycle({ queue: port, config: TEST_CONFIG, scope: scope() }),
      ])
      const jobs = await boss.findJobs<{ operationId: string }>(queueName, {
        queued: true,
        limit: 100,
      })
      expect(jobs.filter((job) => job.data.operationId === operationId)).toHaveLength(1)
      const row = await getOperationById(operationId)
      expect(row?.status).toBe('queued')
      expect(row?.dispatchAttempts).toBeGreaterThanOrEqual(1)
      expect(row?.dispatchAttempts).toBeLessThanOrEqual(TEST_CONFIG.maxDispatchAttempts)
    })

    it('terminalizes a queued operation after the bounded dispatch budget is exhausted', async () => {
      const operationId = await registerWorkerOperation(actor)
      await getDatabase()
        .update(schema.executionOperations)
        .set({ dispatchAttempts: TEST_CONFIG.maxDispatchAttempts - 1 })
        .where(eq(schema.executionOperations.id, operationId))
      const failingPort: AiOperationQueuePort = {
        getJob: async () => null,
        send: async () => null,
        deleteJob: async () => undefined,
      }
      const report = await runRecoveryCycle({
        queue: failingPort,
        config: TEST_CONFIG,
        scope: scope(),
      })
      expect(report.dispatchExhausted).toBe(1)
      const row = await getOperationById(operationId)
      expect(row?.status).toBe('failed')
      expect(row?.errorCode).toBe('unavailable')
      expect(row?.dispatchAttempts).toBe(TEST_CONFIG.maxDispatchAttempts)
    })

    it('bounds each reconciliation batch', async () => {
      for (let index = 0; index < 4; index += 1) {
        await registerWorkerOperation(actor)
      }
      const report = await runRecoveryCycle({
        queue: port,
        config: { ...TEST_CONFIG, recoveryBatchSize: 2 },
        scope: scope(),
      })
      expect(report.scannedDispatch).toBe(2)
    })

    it('runs the recovery coordinator periodically, survives failures and stops cleanly', async () => {
      let calls = 0
      const timestamps: number[] = []
      const coordinator = startRecoveryCoordinator({
        queue: port,
        config: TEST_CONFIG,
        intervalMs: TEST_CONFIG.recoveryIntervalMs,
        runImmediately: true,
        runCycle: async (): Promise<RecoveryCycleReport> => {
          calls += 1
          timestamps.push(Date.now())
          if (calls === 1) throw new Error('temporary database outage')
          return {
            scannedDispatch: 0,
            dispatchRecovered: 0,
            dispatchFailed: 0,
            dispatchExhausted: 0,
            scannedExecutions: 0,
            requeued: 0,
            interrupted: 0,
            cancelled: 0,
            abandonedAttempts: 0,
            errors: 0,
          }
        },
      })
      await vi.waitFor(() => expect(calls).toBeGreaterThanOrEqual(2), { timeout: 5_000 })
      // Failed cycle backs off before the next attempt.
      expect((timestamps[1] ?? 0) - (timestamps[0] ?? 0)).toBeGreaterThanOrEqual(
        TEST_CONFIG.recoveryErrorBackoffMs - 20,
      )
      await coordinator.stop()
      const callsAtStop = calls
      await new Promise((resolve) => setTimeout(resolve, 60))
      expect(calls).toBe(callsAtStop)
    })
    it('reports readiness distinct from process liveness and drains idempotently', async () => {
      const { startAiWorker } = await import('@/server/ai/worker-runtime')
      const handle = await startAiWorker({
        queueName: `${queueName}-lifecycle`,
        concurrency: 1,
        pollingIntervalSeconds: 0.5,
        supervise: false,
        stopTimeoutMs: 5_000,
        reliability: TEST_CONFIG,
        recovery: false,
      })
      expect(handle.getReadiness()).toBe('ready')
      await expect(handle.waitForReady()).resolves.toBeUndefined()
      expect(await handle.runRecoveryNow()).toBeNull()
      await handle.stop()
      expect(handle.getReadiness()).toBe('stopped')
      await expect(handle.stop()).resolves.toBeUndefined()
      await boss.deleteQueue(`${queueName}-lifecycle`).catch(() => undefined)
    })
  },
)
