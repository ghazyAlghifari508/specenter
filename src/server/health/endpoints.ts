import '@tanstack/react-start/server-only'
import { getPool } from '@/db/pool'

/**
 * Public health endpoints.
 *
 * - Liveness: the process can answer.
 * - Readiness: configuration is valid and the database is reachable.
 *
 * Responses are deliberately minimal: no credentials, connection strings,
 * stack traces, account/project data or provider details. Detailed operational
 * health remains behind authenticated administrative read models.
 */
export interface HealthRequestLike {
  method: string
  pathname: string
}

export interface HealthDependencies {
  checkDatabase: () => Promise<void>
  evaluateConfiguration: () => { ready: boolean }
}

export interface HealthEndpointResponse {
  status: number
  body: Record<string, unknown>
}

const LIVENESS_PATHS = new Set(['/api/health', '/api/health/live'])
const READINESS_PATHS = new Set(['/api/ready', '/api/health/ready'])

export async function evaluateHealthRequest(
  request: HealthRequestLike,
  dependencies: HealthDependencies,
): Promise<HealthEndpointResponse | null> {
  const isLiveness = LIVENESS_PATHS.has(request.pathname)
  const isReadiness = READINESS_PATHS.has(request.pathname)
  if (!isLiveness && !isReadiness) {
    return null
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return { status: 405, body: { status: 'method-not-allowed' } }
  }

  if (isLiveness) {
    return { status: 200, body: { status: 'ok' } }
  }

  if (!dependencies.evaluateConfiguration().ready) {
    return { status: 503, body: { status: 'unavailable' } }
  }

  try {
    await dependencies.checkDatabase()
    return { status: 200, body: { status: 'ready' } }
  } catch {
    return { status: 503, body: { status: 'unavailable' } }
  }
}

export const HEALTH_CHECK_TIMEOUT_MS = 2000

/**
 * Bounded database readiness probe. Uses the shared application pool and
 * always releases the client exactly once.
 */
export async function checkDatabaseConnection(
  timeoutMs: number = HEALTH_CHECK_TIMEOUT_MS,
): Promise<void> {
  const pool = getPool()
  const client = await pool.connect()
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    await Promise.race([
      client.query('select 1'),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Database readiness check timed out')), timeoutMs)
      }),
    ])
  } finally {
    if (timer) {
      clearTimeout(timer)
    }
    client.release()
  }
}
