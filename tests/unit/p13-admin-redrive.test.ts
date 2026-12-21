// @vitest-environment node
/**
 * P13 administrative dispatch reconciliation against real PostgreSQL and a
 * real private pg-boss queue. Verifies that the safe redrive path reuses the
 * idempotent dispatch intent without resetting counters or creating a second
 * job, and that unsafe states are refused before any queue interaction.
 */
import { eq } from 'drizzle-orm'
import { PgBoss } from 'pg-boss'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { loadDatabaseConfig } from '@/db/config'
import { createAiOperationQueuePort, type AiOperationQueuePort } from '@/server/ai/queue'
import { reconcileQueuedOperationDispatch } from '@/server/ai/durable-operations'
import { AI_OPERATION_QUEUE_OPTIONS } from '@/server/ai/worker-protocol'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

describe.runIf(HAS_INTEGRATION_ENV)(
  'P13 administrative dispatch reconciliation (PostgreSQL + pg-boss)',
  () => {
    let boss: PgBoss
    let queueName: string
    let port: AiOperationQueuePort
    const actors: ProjectIntegrationActor[] = []

    beforeAll(async () => {
      queueName = `ai-operation-execute-p13-${crypto.randomUUID().slice(0, 8)}`
      boss = new PgBoss({
        connectionString: loadDatabaseConfig().url,
        schema: 'pgboss',
        application_name: 'specenter-p13-redrive-test',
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

    afterAll(async () => {
      await boss.deleteQueue(queueName).catch(() => undefined)
      await boss.stop({ graceful: false, close: true })
      await closeDatabase()
    })

    async function createOperation(
      mode: 'queued' | 'running' | 'attempted' = 'queued',
    ): Promise<{ operationId: string; actor: ProjectIntegrationActor }> {
      const actor = await createProjectIntegrationActor(`p13-redrive-${mode}`)
      actors.push(actor)
      const operationId = crypto.randomUUID()
      await getDatabase()
        .insert(schema.executionOperations)
        .values({
          id: operationId,
          accountId: actor.accountId,
          projectId: null,
          operationType: 'tech-stack.recommend-stack',
          executionMode: 'worker',
          status: mode === 'running' ? 'running' : 'queued',
          modelId: 'p13-redrive-fixture',
          requestFingerprint: operationId,
          attemptCount: mode === 'attempted' ? 1 : 0,
          executionOwner: mode === 'running' ? 'p13-test-owner' : null,
          leaseExpiresAt: mode === 'running' ? new Date(Date.now() + 60_000) : null,
          executableInput: {},
        })
      return { operationId, actor }
    }

    it('dispatches one job idempotently without resetting counters', async () => {
      const { operationId } = await createOperation()
      const first = await reconcileQueuedOperationDispatch(operationId, {
        enqueue: (id) => port.send(id),
        lookupJob: (id) => port.getJob(id),
      })
      expect(first.status).toBe('reconciled')

      const job = await port.getJob(operationId)
      expect(job?.id).toBe(operationId)
      expect(job?.state).toBe('created')

      const [afterFirst] = await getDatabase()
        .select({
          dispatchAttempts: schema.executionOperations.dispatchAttempts,
          attemptCount: schema.executionOperations.attemptCount,
          status: schema.executionOperations.status,
        })
        .from(schema.executionOperations)
        .where(eq(schema.executionOperations.id, operationId))
      expect(afterFirst).toEqual({ dispatchAttempts: 1, attemptCount: 0, status: 'queued' })

      // Existing job is rediscovered; no second dispatch attempt or job.
      const second = await reconcileQueuedOperationDispatch(operationId, {
        enqueue: (id) => port.send(id),
        lookupJob: (id) => port.getJob(id),
      })
      expect(second.status).toBe('reconciled')
      const [afterSecond] = await getDatabase()
        .select({ dispatchAttempts: schema.executionOperations.dispatchAttempts })
        .from(schema.executionOperations)
        .where(eq(schema.executionOperations.id, operationId))
      expect(afterSecond?.dispatchAttempts).toBe(1)

      await port.deleteJob(operationId)
    })

    it('refuses terminal and ambiguous operations without touching the queue', async () => {
      const running = await createOperation('running')
      const attempted = await createOperation('attempted')
      expect((await reconcileQueuedOperationDispatch(running.operationId)).status).toBe(
        'not-queued',
      )
      expect((await reconcileQueuedOperationDispatch(attempted.operationId)).status).toBe(
        'ambiguous',
      )
      expect(await port.getJob(running.operationId)).toBeNull()
      expect(await port.getJob(attempted.operationId)).toBeNull()
    })

    afterAll(async () => {
      await cleanupProjectIntegrationActors(actors)
    })
  },
)
