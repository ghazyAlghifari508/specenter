import '@tanstack/react-start/server-only'
import { PgBoss, type JobWithMetadata } from 'pg-boss'
import { loadDatabaseConfig } from '@/db/config'
import { createServerLogger } from '@/server/logger'
import { summarizeAiError } from './errors'
import {
  AI_OPERATION_QUEUE,
  AI_OPERATION_QUEUE_OPTIONS,
  type AiOperationQueuePayload,
} from './worker-protocol'

const log = createServerLogger({ name: 'ai-queue' })

let producerPromise: Promise<PgBoss> | null = null

async function startProducer(): Promise<PgBoss> {
  const config = loadDatabaseConfig()
  const boss = new PgBoss({
    connectionString: config.url,
    schema: 'pgboss',
    application_name: 'specenter-web-ai-queue',
    max: 2,
    migrate: true,
    createSchema: true,
    schedule: false,
    supervise: false,
  })
  boss.on('error', (error) => {
    log.error({ error: summarizeAiError(error) }, 'pg-boss producer error')
  })
  await boss.start()
  await boss.createQueue(AI_OPERATION_QUEUE, AI_OPERATION_QUEUE_OPTIONS)
  return boss
}

/**
 * Lazily starts a send-only pg-boss producer for durable AI jobs. No worker
 * handlers are registered in the web process and no polling runs implicitly
 * during ordinary frontend development.
 */
export async function getAiOperationQueueProducer(): Promise<PgBoss> {
  if (!producerPromise) {
    producerPromise = startProducer().catch((error) => {
      producerPromise = null
      throw error
    })
  }
  return producerPromise
}

/**
 * Minimal queue port used by dispatch and recovery code. Implemented with
 * supported pg-boss APIs only; it never touches pg-boss-managed tables.
 */
export interface AiOperationQueuePort {
  getJob(operationId: string): Promise<JobWithMetadata<AiOperationQueuePayload> | null>
  send(operationId: string): Promise<string | null>
  deleteJob(jobId: string): Promise<void>
}

/**
 * The pg-boss job id is the operation id. Enqueue therefore becomes
 * idempotent through pg-boss's own `ON CONFLICT DO NOTHING` insert: a duplicate
 * dispatch returns null and can never create a second active job for the same
 * operation. A job that already exists in any state is discoverable with
 * `getJobById` and reconciled explicitly.
 */
export function createAiOperationQueuePort(
  boss: PgBoss,
  queueName: string = AI_OPERATION_QUEUE,
): AiOperationQueuePort {
  return {
    getJob: (operationId) => boss.getJobById<AiOperationQueuePayload>(queueName, operationId),
    send: (operationId) =>
      boss.send(
        queueName,
        { operationId },
        {
          id: operationId,
          retryLimit: AI_OPERATION_QUEUE_OPTIONS.retryLimit,
          expireInSeconds: AI_OPERATION_QUEUE_OPTIONS.expireInSeconds,
        },
      ),
    deleteJob: async (jobId) => {
      await boss.deleteJob(queueName, jobId)
    },
  }
}

/** Producer-backed queue port for web-process dispatch. */
export async function getWebAiOperationQueuePort(): Promise<AiOperationQueuePort> {
  return createAiOperationQueuePort(await getAiOperationQueueProducer())
}

/** Enqueues the minimal `{ operationId }` job payload idempotently. */
export async function enqueueAiOperation(operationId: string): Promise<string | null> {
  const port = await getWebAiOperationQueuePort()
  return port.send(operationId)
}

/** Stops the send-only producer (used by tests/shutdown paths). */
export async function stopAiOperationQueueProducer(): Promise<void> {
  const pending = producerPromise
  producerPromise = null
  if (!pending) return
  try {
    const boss = await pending
    await boss.stop({ graceful: false, close: true })
  } catch (error) {
    log.warn({ error: summarizeAiError(error) }, 'Failed to stop pg-boss producer cleanly')
  }
}
