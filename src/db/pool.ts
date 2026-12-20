import '@tanstack/react-start/server-only'
import { Pool, type PoolConfig } from 'pg'
import { loadDatabaseConfig } from '@/db/config'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'db-pool' })

/**
 * Default connection pool configuration.
 *
 * - max: 10 concurrent connections. Sufficient for the single-server
 *   modular monolith during P02–P05. Can be increased if connection
 *   pressure arises during P06+ generation workloads.
 * - connectionTimeoutMillis: 10s. A query waiting longer likely
 *   indicates a PostgreSQL or network issue, not transient load.
 * - idleTimeoutMillis: 30s. Frees connections during low-activity
 *   periods while avoiding rapid churn on fluctuating traffic.
 */
const DEFAULT_POOL_CONFIG: PoolConfig = {
  max: 10,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
}

let _pool: Pool | null = null
let _closing: Promise<void> | null = null

/**
 * Returns the application-wide PostgreSQL connection pool.
 *
 * The pool is lazily initialised on first call and cached via the
 * Node.js module-level cache. During TanStack Start's Vite dev server
 * hot-reload, the `globalThis` guard below prevents duplicate pool
 * creation across restarts.
 *
 * After the pool is created, every subsequent call returns the same
 * singleton instance.
 */
export function getPool(): Pool {
  if (_pool) return _pool

  // Prevent pool duplication during TanStack Start HMR.
  // Vite re-evaluates server modules on each request during dev,
  // which would create a new pool. The globalThis cache survives
  // module reloads while the Vite dev server process lives.
  const GLOBAL_KEY = '__specenter_db_pool__'
  if (globalThis[GLOBAL_KEY as keyof typeof globalThis] instanceof Pool) {
    _pool = globalThis[GLOBAL_KEY as keyof typeof globalThis] as Pool
    log.info('Database pool reused from global cache')
    return _pool
  }

  const config = loadDatabaseConfig()
  const poolConfig: PoolConfig = { ...DEFAULT_POOL_CONFIG, connectionString: config.url }

  _pool = new Pool(poolConfig)

  // Store on globalThis for HMR survival
  ;(globalThis as Record<string, unknown>)[GLOBAL_KEY] = _pool

  // Log pool creation (no credentials in the log)
  log.info(
    { poolMax: poolConfig.max, connectionTimeoutMs: poolConfig.connectionTimeoutMillis },
    'Database pool created',
  )

  // Handle idle-client errors: log and discard the client.
  // The pool will create a replacement client on the next request.
  _pool.on('error', (err, _client) => {
    log.error({ err }, 'Unexpected database pool client error')
  })

  // Log connection acquisition and release at trace level when needed
  // for debugging. Not enabled by default.

  return _pool
}

/**
 * Closes the database pool and releases all connections.
 *
 * This should be called once during server shutdown. Calling it
 * during normal operation will make subsequent `getPool()` calls
 * create a new pool.
 *
 * After calling this function, the global cache is also cleared so
 * a subsequent `getPool()` call initialises a fresh pool.
 *
 * Repeated calls are safe — the pool is closed at most once.
 * Concurrent shutdown calls are serialized through the async end().
 */
export async function closePool(): Promise<void> {
  const GLOBAL_KEY = '__specenter_db_pool__'

  // A shutdown already in progress owns the close — concurrent callers
  // await the same promise instead of calling end() twice.
  if (_closing) return _closing

  const cached = (globalThis as Record<string, unknown>)[GLOBAL_KEY]
  const poolToClose = _pool ?? (cached instanceof Pool ? cached : null)

  // Clear cached references BEFORE awaiting end() so no caller can obtain
  // a pool that is being (or has been) closed, and so a later getPool()
  // starts a fresh instance instead of reusing the dying one.
  _pool = null
  delete (globalThis as Record<string, unknown>)[GLOBAL_KEY]

  if (!poolToClose) {
    return
  }

  log.info('Closing database pool')
  const closing = poolToClose
    .end()
    .then(() => {
      log.info('Database pool closed')
    })
    .finally(() => {
      // Allow a later shutdown after this cycle (e.g. pool re-created).
      _closing = null
    })

  _closing = closing
  return closing
}
