import '@tanstack/react-start/server-only'
import { PgBoss } from 'pg-boss'
import { loadDatabaseConfig } from '@/db/config'
import { createServerLogger } from '@/server/logger'
import { summarizeAiError } from './errors'
import { AI_WORKER_CONCURRENCY } from './operation-definitions'
import type { AiExecutionOverrides } from './runtime'
import { runDurableAiOperationJob } from './worker-handler'
import {
  AI_OPERATION_QUEUE,
  AI_OPERATION_QUEUE_OPTIONS,
  type AiOperationQueuePayload,
} from './worker-protocol'

const log = createServerLogger({ name: 'ai-worker-runtime' })

export interface StartAiWorkerOptions {
  overrides?: AiExecutionOverrides
  concurrency?: number
  pollingIntervalSeconds?: number
  stopTimeoutMs?: number
  supervise?: boolean
}

export interface AiWorkerRuntimeHandle {
  readonly boss: PgBoss
  readonly queueName: string
  stop(): Promise<void>
}

/**
 * Starts the dedicated pg-boss worker runtime. This function is only called
 * from the standalone worker entry point (or integration tests); the web
 * process never imports it as part of normal request handling.
 */
export async function startAiWorker(
  options: StartAiWorkerOptions = {},
): Promise<AiWorkerRuntimeHandle> {
  const concurrency = options.concurrency ?? AI_WORKER_CONCURRENCY
  const config = loadDatabaseConfig()
  const boss = new PgBoss({
    connectionString: config.url,
    schema: 'pgboss',
    application_name: 'specenter-ai-worker',
    max: Math.max(4, concurrency + 2),
    migrate: true,
    createSchema: true,
    schedule: false,
    supervise: options.supervise ?? true,
  })
  boss.on('error', (error) => {
    log.error({ error: summarizeAiError(error) }, 'pg-boss worker error')
  })

  await boss.start()
  await boss.createQueue(AI_OPERATION_QUEUE, AI_OPERATION_QUEUE_OPTIONS)
  // Existing installations may still carry the shorter P06 expiration; keep
  // the queue aligned with the longest operation deadline.
  await boss.updateQueue(AI_OPERATION_QUEUE, {
    expireInSeconds: AI_OPERATION_QUEUE_OPTIONS.expireInSeconds,
  })
  await boss.work<AiOperationQueuePayload, void>(
    AI_OPERATION_QUEUE,
    {
      batchSize: 1,
      localConcurrency: concurrency,
      pollingIntervalSeconds: options.pollingIntervalSeconds ?? 0.5,
    },
    async (jobs) => {
      for (const job of jobs) {
        await runDurableAiOperationJob(job.data, { overrides: options.overrides })
      }
    },
  )

  let stopped = false
  return {
    boss,
    queueName: AI_OPERATION_QUEUE,
    async stop(): Promise<void> {
      if (stopped) return
      stopped = true
      await boss.stop({
        graceful: true,
        timeout: options.stopTimeoutMs ?? 30_000,
        close: true,
      })
    },
  }
}
