import '@tanstack/react-start/server-only'
import { PgBoss } from 'pg-boss'
import { loadDatabaseConfig } from '@/db/config'
import { createServerLogger } from '@/server/logger'
import { summarizeAiError } from './errors'
import { AI_WORKER_CONCURRENCY } from './operation-definitions'
import { createAiOperationQueuePort } from './queue'
import {
  startRecoveryCoordinator,
  type RecoveryCoordinatorHandle,
  type RecoveryCycleReport,
} from './recovery'
import { loadAiReliabilityConfig, type AiReliabilityConfig } from './reliability-config'
import type { AiExecutionOverrides } from './runtime'
import { runDurableAiOperationJob } from './worker-handler'
import { ACTIVE_COMMERCIAL_USAGE_POLICY } from '@/server/billing/commercial-policy'
import { trySettleCommercialUsage } from '@/server/billing/operation-usage'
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
  /** Queue name override for isolated test namespaces; production uses the default. */
  queueName?: string
  /** P11 reliability configuration; defaults are validated from the environment. */
  reliability?: AiReliabilityConfig
  /**
   * Recovery coordinator composition. The standalone worker entry enables it;
   * the low-level runtime defaults to disabled so parallel test suites never
   * recover each other's operations.
   */
  recovery?:
    | {
        enabled?: boolean
        intervalMs?: number
        runImmediately?: boolean
      }
    | false
}

export type AiWorkerReadiness = 'starting' | 'ready' | 'draining' | 'stopped'

export interface AiWorkerRuntimeHandle {
  readonly boss: PgBoss
  readonly queueName: string
  getReadiness(): AiWorkerReadiness
  /** Resolves once queue subscription and recovery initialization completed. */
  waitForReady(): Promise<void>
  /** Runs one recovery cycle now (or joins the in-flight one). */
  runRecoveryNow(): Promise<RecoveryCycleReport | null>
  stop(): Promise<void>
}

/**
 * Starts the dedicated pg-boss worker runtime. This function is only called
 * from the standalone worker entry point (or integration tests); the web
 * process never imports it as part of normal request handling.
 *
 * Readiness is distinct from process liveness: the handle reports `ready` only
 * after database/queue initialization, handler registration and recovery
 * coordinator initialization succeeded. Provider availability is not part of
 * readiness; a temporary provider outage must not make the worker unusable.
 */
export async function startAiWorker(
  options: StartAiWorkerOptions = {},
): Promise<AiWorkerRuntimeHandle> {
  const concurrency = options.concurrency ?? AI_WORKER_CONCURRENCY
  const queueName = options.queueName ?? AI_OPERATION_QUEUE
  const reliability = options.reliability ?? loadAiReliabilityConfig()
  const stopTimeoutMs = options.stopTimeoutMs ?? reliability.shutdownTimeoutMs
  const config = loadDatabaseConfig()
  let readiness: AiWorkerReadiness = 'starting'
  const readyState: { resolve: (() => void) | null } = { resolve: null }
  const ready = new Promise<void>((resolve) => {
    readyState.resolve = resolve
  })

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

  try {
    await boss.start()
    await boss.createQueue(queueName, AI_OPERATION_QUEUE_OPTIONS)
    // Existing installations may still carry the shorter P06 expiration; keep
    // the queue aligned with the longest operation deadline.
    await boss.updateQueue(queueName, {
      expireInSeconds: AI_OPERATION_QUEUE_OPTIONS.expireInSeconds,
    })
    await boss.work<AiOperationQueuePayload, void>(
      queueName,
      {
        batchSize: 1,
        localConcurrency: concurrency,
        pollingIntervalSeconds: options.pollingIntervalSeconds ?? 0.5,
      },
      async (jobs) => {
        for (const job of jobs) {
          const outcome = await runDurableAiOperationJob(job.data, {
            ...(options.overrides ? { overrides: options.overrides } : {}),
            signal: job.signal,
            leaseMs: reliability.executionLeaseMs,
            heartbeatMs: reliability.heartbeatIntervalMs,
          })
          if (ACTIVE_COMMERCIAL_USAGE_POLICY.enabled && outcome.operationId) {
            // Best-effort settlement; the recovery coordinator reconciles failures.
            await trySettleCommercialUsage(outcome.operationId).catch((error: unknown) => {
              log.warn(
                { operationId: outcome.operationId, error: summarizeAiError(error) },
                'Commercial settlement after worker job failed',
              )
            })
          }
        }
      },
    )

    let recoveryHandle: RecoveryCoordinatorHandle | null = null
    const recoveryConfig = options.recovery
    if (recoveryConfig && recoveryConfig.enabled !== false) {
      recoveryHandle = startRecoveryCoordinator({
        queue: createAiOperationQueuePort(boss, queueName),
        config: reliability,
        ...(recoveryConfig.intervalMs !== undefined
          ? { intervalMs: recoveryConfig.intervalMs }
          : {}),
        ...(recoveryConfig.runImmediately !== undefined
          ? { runImmediately: recoveryConfig.runImmediately }
          : {}),
      })
    }

    readiness = 'ready'
    readyState.resolve?.()
    readyState.resolve = null
    log.info(
      { queue: queueName, concurrency, recovery: Boolean(recoveryHandle), pid: process.pid },
      'Specenter AI worker ready',
    )

    let stopped: Promise<void> | null = null
    return {
      boss,
      queueName,
      getReadiness: () => readiness,
      waitForReady: () => ready,
      runRecoveryNow: () => recoveryHandle?.runNow() ?? Promise.resolve(null),
      stop(): Promise<void> {
        if (stopped) return stopped
        readiness = 'draining'
        log.info({ queue: queueName }, 'Specenter AI worker draining')
        stopped = (async () => {
          await recoveryHandle?.stop()
          recoveryHandle = null
          // Stop accepting new jobs before draining in-flight handlers.
          await boss.offWork(queueName, { wait: false }).catch((error: unknown) => {
            log.warn({ error: summarizeAiError(error) }, 'Failed to stop fetching AI jobs')
          })
          await boss.stop({ graceful: true, timeout: stopTimeoutMs, close: true })
          readiness = 'stopped'
          log.info({ queue: queueName }, 'Specenter AI worker stopped')
        })()
        return stopped
      },
    }
  } catch (error) {
    readiness = 'stopped'
    await boss.stop({ graceful: false, close: true }).catch(() => undefined)
    throw error
  }
}
