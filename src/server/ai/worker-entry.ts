import '@tanstack/react-start/server-only'
import { closeDatabase } from '@/db'
import { createServerLogger } from '@/server/logger'
import { loadProjectEnv } from '../../../scripts/lib/load-env.mjs'
import { summarizeAiError } from './errors'
import { AI_WORKER_CONCURRENCY } from './operation-definitions'
import { loadAiReliabilityConfig } from './reliability-config'
import { AI_OPERATION_QUEUE } from './worker-protocol'
import { startAiWorker, type AiWorkerRuntimeHandle } from './worker-runtime'
import { startWorkerHealthReporter } from './worker-health-store'

const log = createServerLogger({ name: 'ai-worker-process' })

/**
 * Standalone worker process lifecycle:
 * - loads environment with process env > .env.local > .env precedence
 * - starts the pg-boss worker runtime with the recovery coordinator
 * - handles SIGINT/SIGTERM with graceful drain, then closes the app DB pool once
 */
export async function runWorkerMain(): Promise<void> {
  loadProjectEnv(process.cwd())

  const health = startWorkerHealthReporter()

  let handle: AiWorkerRuntimeHandle
  try {
    handle = await startAiWorker({
      reliability: loadAiReliabilityConfig(),
      recovery: { enabled: true },
    })
  } catch (error) {
    log.error({ error: summarizeAiError(error) }, 'Failed to start Specenter AI worker')
    await health.markStopped()
    process.exitCode = 1
    await closeDatabase().catch(() => undefined)
    return
  }
  await health.markReady()

  log.info(
    {
      queue: AI_OPERATION_QUEUE,
      concurrency: AI_WORKER_CONCURRENCY,
      pid: process.pid,
    },
    'Specenter AI worker started',
  )

  await new Promise<void>((resolve) => {
    let shuttingDown = false
    const shutdown = async (signal: string) => {
      if (shuttingDown) return
      shuttingDown = true
      log.info({ signal }, 'Specenter AI worker stopping')
      await health.markDraining()
      try {
        await handle.stop()
        log.info('Specenter AI worker stopped')
      } catch (error) {
        log.error({ error: summarizeAiError(error) }, 'Specenter AI worker shutdown failed')
        process.exitCode = 1
      } finally {
        await health.markStopped()
        await closeDatabase().catch((error: unknown) => {
          log.error({ error: summarizeAiError(error) }, 'Failed to close worker database pool')
          process.exitCode = 1
        })
        resolve()
      }
    }
    process.once('SIGINT', () => void shutdown('SIGINT'))
    process.once('SIGTERM', () => void shutdown('SIGTERM'))
  })
}
