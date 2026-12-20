import '@tanstack/react-start/server-only'
import { PgBoss } from 'pg-boss'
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

/** Enqueues the minimal `{ operationId }` job payload. */
export async function enqueueAiOperation(operationId: string): Promise<string | null> {
  const boss = await getAiOperationQueueProducer()
  const payload: AiOperationQueuePayload = { operationId }
  return boss.send(AI_OPERATION_QUEUE, payload, {
    retryLimit: AI_OPERATION_QUEUE_OPTIONS.retryLimit,
    expireInSeconds: AI_OPERATION_QUEUE_OPTIONS.expireInSeconds,
  })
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
