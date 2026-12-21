import '@tanstack/react-start/server-only'
import { sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type {
  AdminBackgroundJobs,
  AdminSystemHealthService,
  AdminSystemHealthSnapshot,
} from '@/features/admin/domain/admin-schema'
import { getServerEnv } from '@/server/env'
import { requireAdminActor } from './authorization'
import { normalizePageSize } from './accounts'

/**
 * Evidence-based system health.
 *
 * - Application API: operational because this authenticated request is being
 *   served (not because an environment variable exists).
 * - Database: a bounded local query; failure is an outage.
 * - Background workers: persisted readiness heartbeats; stale evidence is
 *   `unknown`, never proof of a live worker.
 * - AI provider / payment integration: configuration presence only. They are
 *   `unknown` when configured because no safe non-mutating probe is performed
 *   on every dashboard render; missing credentials are `not-configured`, not an
 *   outage.
 * - CLI synchronization: `not-implemented` while M22 remains deferred.
 *
 * No external provider request is sent for health, so no probe rate limit is
 * needed. Incidents have no canonical persistence and are reported as empty.
 */

const WORKER_FRESHNESS_MS = 90_000

export async function getSystemHealthOperation(
  input: { cursor: unknown; pageSize: unknown },
  request?: Request,
): Promise<AdminSystemHealthSnapshot> {
  await requireAdminActor(request)
  const now = new Date()
  const observedAt = now.toISOString()
  const env = getServerEnv()
  const db = getDatabase()

  let databaseHealthy = true
  try {
    await db.execute(sql`select 1`)
  } catch {
    databaseHealthy = false
  }

  const workerRows = await db
    .select({
      workerId: schema.workerHealth.workerId,
      state: schema.workerHealth.state,
      lastHeartbeatAt: schema.workerHealth.lastHeartbeatAt,
      lastRecoveryAt: schema.workerHealth.lastRecoveryAt,
      lastRecoveryOutcome: schema.workerHealth.lastRecoveryOutcome,
    })
    .from(schema.workerHealth)
    .orderBy(sql`${schema.workerHealth.lastHeartbeatAt} desc`)
    .limit(50)

  const fresh = workerRows.filter(
    (row) => now.getTime() - row.lastHeartbeatAt.getTime() <= WORKER_FRESHNESS_MS,
  )
  const readyWorkers = fresh.filter((row) => row.state === 'ready')
  const drainingWorkers = fresh.filter((row) => row.state === 'draining')
  const stoppedWorkers = fresh.filter((row) => row.state === 'stopped')
  const latestRecovery = workerRows.find((row) => row.lastRecoveryAt !== null)

  let workerStatus: AdminSystemHealthService['status']
  let workerDetail: string
  if (workerRows.length === 0) {
    workerStatus = 'unknown'
    workerDetail = 'No worker has reported readiness evidence.'
  } else if (readyWorkers.length > 0) {
    workerStatus = 'operational'
    workerDetail = `${readyWorkers.length} of ${workerRows.length} worker instance(s) reported ready within ${
      WORKER_FRESHNESS_MS / 1000
    }s.`
  } else if (drainingWorkers.length > 0) {
    workerStatus = 'degraded'
    workerDetail = 'Worker evidence is fresh but every worker is draining.'
  } else if (stoppedWorkers.length === fresh.length && fresh.length > 0) {
    workerStatus = 'outage'
    workerDetail = 'Every recently observed worker is stopped.'
  } else {
    workerStatus = 'unknown'
    workerDetail = `Worker evidence is stale (last heartbeat older than ${
      WORKER_FRESHNESS_MS / 1000
    }s); liveness is unknown.`
  }
  if (latestRecovery?.lastRecoveryAt) {
    workerDetail += ` Last recovery cycle: ${
      latestRecovery.lastRecoveryOutcome ?? 'outcome not recorded'
    } at ${latestRecovery.lastRecoveryAt.toISOString()}.`
  }

  const services: AdminSystemHealthService[] = [
    {
      id: 'application-api',
      name: 'Application API',
      status: 'operational',
      detail: 'Serving this authenticated administrative request.',
      observedAt,
    },
    {
      id: 'database',
      name: 'Database',
      status: databaseHealthy ? 'operational' : 'outage',
      detail: databaseHealthy
        ? 'A bounded local query succeeded.'
        : 'The local database query failed.',
      observedAt,
    },
    {
      id: 'background-workers',
      name: 'Background workers',
      status: workerStatus,
      detail: workerDetail,
      observedAt,
    },
    {
      id: 'ai-provider',
      name: 'AI provider',
      status:
        env.NINE_ROUTER_API_KEY && env.NINE_ROUTER_BASE_URL ? 'unknown' : 'not-configured',
      detail:
        env.NINE_ROUTER_API_KEY && env.NINE_ROUTER_BASE_URL
          ? 'Credentials are configured; no active probe was performed, so provider availability is unknown.'
          : 'No 9Router credentials are configured in this environment.',
      observedAt,
    },
    {
      id: 'payment-integration',
      name: 'Payment integration',
      status:
        env.MIDTRANS_SERVER_KEY && env.MIDTRANS_CLIENT_KEY ? 'unknown' : 'not-configured',
      detail:
        env.MIDTRANS_SERVER_KEY && env.MIDTRANS_CLIENT_KEY
          ? 'Midtrans credentials are configured; no transaction was created and external notification delivery cannot be verified here.'
          : 'No Midtrans credentials are configured in this environment.',
      observedAt,
    },
    {
      id: 'cli-synchronization',
      name: 'CLI synchronization',
      status: 'not-implemented',
      detail: 'Real CLI integration (M22) remains deferred; no sync issues can be observed.',
      observedAt,
    },
  ]

  const jobRows = await db
    .select({
      status: schema.executionOperations.status,
      count: sql<number>`count(*)::int`,
    })
    .from(schema.executionOperations)
    .groupBy(schema.executionOperations.status)
  const jobCount = (statuses: string[]) =>
    jobRows
      .filter((row) => statuses.includes(row.status))
      .reduce((total, row) => total + row.count, 0)
  const backgroundJobs: AdminBackgroundJobs = {
    queued: jobCount(['queued']),
    running: jobCount(['running', 'cancellation_requested']),
    failed: jobCount(['failed']),
  }

  void normalizePageSize(input.pageSize)
  return {
    lastCheckedAt: observedAt,
    services,
    backgroundJobs,
    cliSyncIssues: [],
    incidents: { rows: [], previousCursor: null, nextCursor: null },
  }
}
