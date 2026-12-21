import '@tanstack/react-start/server-only'
import { createServerLogger } from '@/server/logger'
import { summarizeAiError } from './errors'
import {
  finalizeOperationFailure,
  getOperationById,
  recordDispatchAttempt,
  setOperationWorkerJobId,
} from './operations-store'
import type { AiOperationQueuePort } from './queue'
import {
  acquireExpiredExecution,
  listQueuedDispatchCandidates,
  listRecoveryCandidates,
  reconcileAbandonedAttempts,
} from './recovery-store'
import { loadAiReliabilityConfig, type AiReliabilityConfig } from './reliability-config'
import { reconcileOpenCommercialReservations } from '@/server/billing/usage-accounting'
import { reconcilePendingPaymentActivations } from '@/server/billing/activation'

const log = createServerLogger({ name: 'ai-recovery' })

/**
 * P11 recovery and reconciliation.
 *
 * Policy summary (see docs/backend/execution-recovery.md):
 * - A queued operation is the authoritative dispatch intent. A missing or
 *   terminal pg-boss job is redispatched with the deterministic job id until
 *   the bounded dispatch budget is exhausted.
 * - A nonterminal operation whose execution lease expired is recovered
 *   atomically. Interrupted execution before any provider attempt may be
 *   redispatched; ambiguous provider execution is finalized as interrupted and
 *   never replayed automatically.
 * - Cancellation-requested orphans are finalized as cancelled.
 * - Abandoned attempts become failed attempts with unknown usage, never zero.
 */

export interface RecoveryCycleReport {
  scannedDispatch: number
  dispatchRecovered: number
  dispatchFailed: number
  dispatchExhausted: number
  scannedExecutions: number
  requeued: number
  interrupted: number
  cancelled: number
  abandonedAttempts: number
  errors: number
}

export interface RecoveryCycleOptions {
  queue: AiOperationQueuePort
  config?: AiReliabilityConfig
  now?: Date
  /**
   * Optional bounded operational scope. Production recovery is unscoped; tests
   * use dedicated accounts so parallel suites never recover each other's work.
   */
  scope?: { accountIds?: readonly string[] }
}

function emptyReport(): RecoveryCycleReport {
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
}

type DispatchOutcome = 'recovered' | 'failed' | 'exhausted' | 'progressing'

/**
 * Consumes one dispatch attempt and sends the deterministic job. Duplicate
 * sends are harmless because pg-boss keeps a single job per operation id.
 */
async function dispatchQueuedOperation(input: {
  operationId: string
  queue: AiOperationQueuePort
  config: AiReliabilityConfig
}): Promise<DispatchOutcome> {
  const marked = await recordDispatchAttempt({
    operationId: input.operationId,
    maxAttempts: input.config.maxDispatchAttempts,
  })
  if (!marked) {
    const current = await getOperationById(input.operationId).catch(() => null)
    if (current?.status === 'queued') {
      if (current.dispatchAttempts >= input.config.maxDispatchAttempts) {
        await finalizeOperationFailure(input.operationId, {
          code: 'unavailable',
          message: 'AI generation could not be scheduled. Please try again.',
        }).catch(() => null)
        return 'exhausted'
      }
      return 'progressing'
    }
    return 'progressing'
  }

  const sent = await input.queue.send(input.operationId).catch((error: unknown) => {
    log.error(
      { operationId: input.operationId, error: summarizeAiError(error) },
      'Recovery dispatch send failed',
    )
    return null
  })
  const jobId = sent ?? (await input.queue.getJob(input.operationId).catch(() => null))?.id ?? null
  if (jobId) {
    await setOperationWorkerJobId(input.operationId, jobId).catch(() => null)
    log.info(
      {
        operationId: input.operationId,
        jobId,
        dispatchAttempts: marked.dispatchAttempts,
      },
      'Recovered durable AI operation dispatch',
    )
    return 'recovered'
  }
  if (marked.dispatchAttempts >= input.config.maxDispatchAttempts) {
    await finalizeOperationFailure(input.operationId, {
      code: 'unavailable',
      message: 'AI generation could not be scheduled. Please try again.',
    }).catch(() => null)
    log.warn(
      { operationId: input.operationId, dispatchAttempts: marked.dispatchAttempts },
      'Durable AI operation dispatch budget exhausted',
    )
    return 'exhausted'
  }
  log.warn(
    { operationId: input.operationId, dispatchAttempts: marked.dispatchAttempts },
    'Durable AI operation dispatch failed; will reconcile again',
  )
  return 'failed'
}

async function resolveUsableJobId(
  queue: AiOperationQueuePort,
  candidate: { id: string; workerJobId: string | null },
): Promise<{ jobId: string; usable: boolean } | null> {
  const persisted = candidate.workerJobId
    ? await queue.getJob(candidate.workerJobId).catch(() => null)
    : null
  const deterministic = persisted ? null : await queue.getJob(candidate.id).catch(() => null)
  const job = persisted ?? deterministic
  if (!job) return null
  const usable = job.state === 'created' || job.state === 'retry' || job.state === 'active'
  return { jobId: job.id, usable }
}

async function reconcileDispatch(
  options: RecoveryCycleOptions,
  config: AiReliabilityConfig,
  report: RecoveryCycleReport,
): Promise<void> {
  const candidates = await listQueuedDispatchCandidates({
    limit: config.recoveryBatchSize,
    olderThanMs: config.dispatchGraceMs,
    ...(options.now ? { now: options.now } : {}),
    ...(options.scope?.accountIds ? { accountIds: options.scope.accountIds } : {}),
  })
  report.scannedDispatch = candidates.length
  for (const candidate of candidates) {
    try {
      const existing = await resolveUsableJobId(options.queue, candidate)
      if (existing?.usable) {
        await setOperationWorkerJobId(candidate.id, existing.jobId).catch(() => null)
        continue
      }
      if (existing) {
        // A terminal job with the deterministic id blocks re-insertion.
        await options.queue.deleteJob(existing.jobId).catch(() => null)
      }
      const outcome = await dispatchQueuedOperation({
        operationId: candidate.id,
        queue: options.queue,
        config,
      })
      if (outcome === 'recovered') report.dispatchRecovered += 1
      if (outcome === 'failed') report.dispatchFailed += 1
      if (outcome === 'exhausted') report.dispatchExhausted += 1
    } catch (error) {
      report.errors += 1
      log.error(
        { operationId: candidate.id, error: summarizeAiError(error) },
        'Dispatch reconciliation failed for operation',
      )
    }
  }
}

async function reconcileExecution(
  options: RecoveryCycleOptions,
  config: AiReliabilityConfig,
  report: RecoveryCycleReport,
): Promise<void> {
  const candidates = await listRecoveryCandidates(
    config.recoveryBatchSize,
    options.scope?.accountIds,
  )
  report.scannedExecutions = candidates.length
  for (const candidate of candidates) {
    try {
      const acquired = await acquireExpiredExecution(
        candidate.id,
        config,
        options.now ?? new Date(),
      )
      if (!acquired) continue
      if (acquired.decision === 'requeued') {
        report.requeued += 1
        log.info(
          {
            operationId: acquired.operationId,
            operationType: acquired.executionMode,
            executionGeneration: acquired.executionGeneration,
            recoveryReason: acquired.interruptionReason,
            recoveryOutcome: 'requeued',
          },
          'Recovered interrupted AI operation before provider execution',
        )
      } else {
        report[acquired.decision] += 1
        log.info(
          {
            operationId: acquired.operationId,
            executionGeneration: acquired.executionGeneration,
            attemptCount: acquired.attemptCount,
            recoveryReason: acquired.interruptionReason,
            recoveryOutcome: acquired.decision,
          },
          'Finalized orphaned AI operation',
        )
      }
      report.abandonedAttempts += await reconcileAbandonedAttempts(acquired.operationId)

      const job = await options.queue.getJob(acquired.operationId).catch(() => null)
      if (acquired.decision === 'requeued') {
        if (job) {
          if (job.state === 'created' || job.state === 'retry' || job.state === 'active') continue
          await options.queue.deleteJob(job.id).catch(() => null)
        }
        const outcome = await dispatchQueuedOperation({
          operationId: acquired.operationId,
          queue: options.queue,
          config,
        })
        if (outcome === 'recovered') report.dispatchRecovered += 1
        if (outcome === 'exhausted') report.dispatchExhausted += 1
        if (outcome === 'failed') report.dispatchFailed += 1
      } else if (job && (job.state === 'created' || job.state === 'retry')) {
        // Terminal operation: remove a pending duplicate job. Delivered jobs
        // are harmless (the claim gate rejects them) but should not linger.
        await options.queue.deleteJob(job.id).catch(() => null)
      }
    } catch (error) {
      report.errors += 1
      log.error(
        { operationId: candidate.id, error: summarizeAiError(error) },
        'Execution recovery failed for operation',
      )
    }
  }
}

/** Runs one bounded reconciliation cycle. Safe to run concurrently across processes. */
export async function runRecoveryCycle(
  options: RecoveryCycleOptions,
): Promise<RecoveryCycleReport> {
  const config = options.config ?? loadAiReliabilityConfig()
  const report = emptyReport()
  await reconcileDispatch(options, config, report)
  await reconcileExecution(options, config, report)
  try {
    await reconcileOpenCommercialReservations(config.recoveryBatchSize, options.scope?.accountIds)
  } catch (error) {
    report.errors += 1
    log.error({ error: summarizeAiError(error) }, 'Commercial reservation reconciliation failed')
  }
  try {
    await reconcilePendingPaymentActivations(config.recoveryBatchSize)
  } catch (error) {
    report.errors += 1
    log.error({ error: summarizeAiError(error) }, 'Payment activation reconciliation failed')
  }
  log.info({ ...report }, 'AI recovery cycle completed')
  return report
}

export interface RecoveryCoordinatorHandle {
  /** Runs a cycle now, or joins the in-flight one. Resolves null when stopped. */
  runNow(): Promise<RecoveryCycleReport | null>
  stop(): Promise<void>
  isRunning(): boolean
}

export interface RecoveryCoordinatorOptions extends RecoveryCycleOptions {
  intervalMs?: number
  runImmediately?: boolean
  /** Injectable cycle for deterministic lifecycle tests. */
  runCycle?: (options: RecoveryCycleOptions) => Promise<RecoveryCycleReport>
}

/**
 * In-worker recovery coordinator. One process runs one cycle at a time; across
 * processes correctness comes from the database transitions, never from this
 * in-process guard.
 */
export function startRecoveryCoordinator(
  options: RecoveryCoordinatorOptions,
): RecoveryCoordinatorHandle {
  const config = options.config ?? loadAiReliabilityConfig()
  const intervalMs = options.intervalMs ?? config.recoveryIntervalMs
  const runCycle = options.runCycle ?? runRecoveryCycle
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let inFlight: Promise<RecoveryCycleReport | null> | null = null
  let backoffMs = config.recoveryErrorBackoffMs

  const schedule = (delayMs: number) => {
    if (stopped) return
    timer = setTimeout(() => {
      timer = null
      void runNow()
    }, delayMs)
  }

  const runNow = (): Promise<RecoveryCycleReport | null> => {
    if (stopped) return Promise.resolve(null)
    if (inFlight) return inFlight
    inFlight = runCycle(options)
      .then((report) => {
        backoffMs = config.recoveryErrorBackoffMs
        schedule(intervalMs)
        return report
      })
      .catch((error: unknown) => {
        log.error({ error: summarizeAiError(error) }, 'AI recovery cycle failed')
        schedule(backoffMs)
        backoffMs = Math.min(backoffMs * 2, config.recoveryErrorBackoffMs * 4)
        return null
      })
      .finally(() => {
        inFlight = null
      })
    return inFlight
  }

  if (options.runImmediately !== false) {
    void runNow()
  } else {
    schedule(intervalMs)
  }

  return {
    runNow,
    isRunning: () => inFlight !== null,
    async stop(): Promise<void> {
      stopped = true
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      await inFlight?.catch(() => undefined)
    },
  }
}
