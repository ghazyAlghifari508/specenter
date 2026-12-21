import '@tanstack/react-start/server-only'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { WorkerHealthState } from '@/db/schema/admin'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'worker-health' })

/**
 * Persisted worker readiness evidence.
 *
 * One row per worker instance, written on a bounded interval (default 30 s) and
 * on lifecycle transitions. Best effort: a database failure is logged and never
 * crashes the worker. Rows are retained as operational history; no automatic
 * deletion policy is introduced.
 */
export interface WorkerHealthReporter {
  workerId: string
  markReady(): Promise<void>
  markDraining(): Promise<void>
  markStopped(): Promise<void>
  stop(): void
}

export function startWorkerHealthReporter(
  options: { workerId?: string; heartbeatMs?: number } = {},
): WorkerHealthReporter {
  const workerId = options.workerId ?? `worker-${process.pid}-${crypto.randomUUID().slice(0, 8)}`
  const heartbeatMs = Math.max(5_000, options.heartbeatMs ?? 30_000)
  let state: WorkerHealthState = 'starting'
  let stopped = false

  const write = async (next?: WorkerHealthState): Promise<void> => {
    if (next) state = next
    const now = new Date()
    try {
      await getDatabase()
        .insert(schema.workerHealth)
        .values({
          workerId,
          state,
          startedAt: now,
          lastHeartbeatAt: now,
          updatedAt: now,
          ...(state === 'stopped' ? { stoppedAt: now } : {}),
        })
        .onConflictDoUpdate({
          target: schema.workerHealth.workerId,
          set: {
            state,
            lastHeartbeatAt: now,
            updatedAt: now,
            ...(state === 'stopped' ? { stoppedAt: now } : {}),
          },
        })
    } catch (error) {
      log.warn(
        { workerId, error: error instanceof Error ? error.name : 'unknown' },
        'Failed to persist worker health evidence',
      )
    }
  }

  const timer = setInterval(() => {
    if (!stopped) void write()
  }, heartbeatMs)
  timer.unref?.()
  void write()

  return {
    workerId,
    markReady: () => write('ready'),
    markDraining: () => write('draining'),
    async markStopped() {
      stopped = true
      clearInterval(timer)
      await write('stopped')
    },
    stop() {
      stopped = true
      clearInterval(timer)
    },
  }
}
