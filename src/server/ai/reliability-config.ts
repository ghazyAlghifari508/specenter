import '@tanstack/react-start/server-only'

/**
 * P11 reliability configuration.
 *
 * Values are operational safeguards, not commercial limits. Every value has a
 * validated default so the worker runs without new mandatory environment
 * variables; deployments may override them through the existing server
 * environment boundary.
 */
export interface AiReliabilityConfig {
  /** Execution lease length for one claimed durable operation. */
  executionLeaseMs: number
  /** Heartbeat interval used to renew the lease while executing. */
  heartbeatIntervalMs: number
  /** Recovery coordinator cycle interval. */
  recoveryIntervalMs: number
  /** Maximum operations examined per recovery category per cycle. */
  recoveryBatchSize: number
  /** Queue grace before an undispatched queued operation is reconciled. */
  dispatchGraceMs: number
  /** Maximum dispatch attempts for one operation before terminal failure. */
  maxDispatchAttempts: number
  /** Maximum recovery attempts before an operation is terminally interrupted. */
  maxRecoveryAttempts: number
  /** Backoff applied after a failed recovery cycle before the next one. */
  recoveryErrorBackoffMs: number
  /** Bounded graceful shutdown window for the worker process. */
  shutdownTimeoutMs: number
  /**
   * Extra lease time granted to interactive operations beyond their in-process
   * execution deadline. Interactive execution has no heartbeat: the lease only
   * proves the deadline could not legitimately still be running.
   */
  interactiveLeaseGraceMs: number
  /**
   * For legacy rows created before lease metadata existed: how long after
   * `started_at` a nonterminal operation is considered abandoned.
   */
  legacyInterruptionGraceMs: number
}

export const DEFAULT_AI_RELIABILITY_CONFIG: AiReliabilityConfig = {
  executionLeaseMs: 60_000,
  heartbeatIntervalMs: 15_000,
  recoveryIntervalMs: 30_000,
  recoveryBatchSize: 20,
  dispatchGraceMs: 20_000,
  maxDispatchAttempts: 3,
  maxRecoveryAttempts: 3,
  recoveryErrorBackoffMs: 60_000,
  shutdownTimeoutMs: 30_000,
  interactiveLeaseGraceMs: 120_000,
  legacyInterruptionGraceMs: 15 * 60_000,
}

const ENV_KEYS = {
  executionLeaseMs: 'AI_EXECUTION_LEASE_MS',
  heartbeatIntervalMs: 'AI_EXECUTION_HEARTBEAT_MS',
  recoveryIntervalMs: 'AI_RECOVERY_INTERVAL_MS',
  recoveryBatchSize: 'AI_RECOVERY_BATCH_SIZE',
  dispatchGraceMs: 'AI_DISPATCH_GRACE_MS',
  maxDispatchAttempts: 'AI_DISPATCH_MAX_ATTEMPTS',
  maxRecoveryAttempts: 'AI_RECOVERY_MAX_ATTEMPTS',
  recoveryErrorBackoffMs: 'AI_RECOVERY_ERROR_BACKOFF_MS',
  shutdownTimeoutMs: 'AI_WORKER_SHUTDOWN_TIMEOUT_MS',
  interactiveLeaseGraceMs: 'AI_INTERACTIVE_LEASE_GRACE_MS',
  legacyInterruptionGraceMs: 'AI_LEGACY_INTERRUPTION_GRACE_MS',
} as const satisfies Record<keyof AiReliabilityConfig, string>

function readPositiveInteger(
  source: Record<string, string | undefined>,
  key: string,
  fallback: number,
  bounds: { min: number; max: number },
): number {
  const raw = source[key]
  if (raw === undefined || raw.trim() === '') return fallback
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${key} must be a positive integer.`)
  }
  const value = Number(trimmed)
  if (!Number.isSafeInteger(value) || value < bounds.min || value > bounds.max) {
    throw new Error(`${key} must be between ${bounds.min} and ${bounds.max}.`)
  }
  return value
}

/**
 * Loads and validates reliability configuration. Invalid relationships (a
 * heartbeat that is not comfortably shorter than the lease, unbounded budget
 * values, or an unusable shutdown window) are rejected instead of silently
 * producing unsafe runtime behavior.
 */
export function loadAiReliabilityConfig(
  source: Record<string, string | undefined> = process.env,
): AiReliabilityConfig {
  const config: AiReliabilityConfig = {
    executionLeaseMs: readPositiveInteger(
      source,
      ENV_KEYS.executionLeaseMs,
      DEFAULT_AI_RELIABILITY_CONFIG.executionLeaseMs,
      { min: 5_000, max: 15 * 60_000 },
    ),
    heartbeatIntervalMs: readPositiveInteger(
      source,
      ENV_KEYS.heartbeatIntervalMs,
      DEFAULT_AI_RELIABILITY_CONFIG.heartbeatIntervalMs,
      { min: 1_000, max: 5 * 60_000 },
    ),
    recoveryIntervalMs: readPositiveInteger(
      source,
      ENV_KEYS.recoveryIntervalMs,
      DEFAULT_AI_RELIABILITY_CONFIG.recoveryIntervalMs,
      { min: 1_000, max: 60 * 60_000 },
    ),
    recoveryBatchSize: readPositiveInteger(
      source,
      ENV_KEYS.recoveryBatchSize,
      DEFAULT_AI_RELIABILITY_CONFIG.recoveryBatchSize,
      { min: 1, max: 100 },
    ),
    dispatchGraceMs: readPositiveInteger(
      source,
      ENV_KEYS.dispatchGraceMs,
      DEFAULT_AI_RELIABILITY_CONFIG.dispatchGraceMs,
      { min: 1_000, max: 10 * 60_000 },
    ),
    maxDispatchAttempts: readPositiveInteger(
      source,
      ENV_KEYS.maxDispatchAttempts,
      DEFAULT_AI_RELIABILITY_CONFIG.maxDispatchAttempts,
      { min: 1, max: 10 },
    ),
    maxRecoveryAttempts: readPositiveInteger(
      source,
      ENV_KEYS.maxRecoveryAttempts,
      DEFAULT_AI_RELIABILITY_CONFIG.maxRecoveryAttempts,
      { min: 1, max: 10 },
    ),
    recoveryErrorBackoffMs: readPositiveInteger(
      source,
      ENV_KEYS.recoveryErrorBackoffMs,
      DEFAULT_AI_RELIABILITY_CONFIG.recoveryErrorBackoffMs,
      { min: 1_000, max: 60 * 60_000 },
    ),
    shutdownTimeoutMs: readPositiveInteger(
      source,
      ENV_KEYS.shutdownTimeoutMs,
      DEFAULT_AI_RELIABILITY_CONFIG.shutdownTimeoutMs,
      { min: 1_000, max: 5 * 60_000 },
    ),
    interactiveLeaseGraceMs: readPositiveInteger(
      source,
      ENV_KEYS.interactiveLeaseGraceMs,
      DEFAULT_AI_RELIABILITY_CONFIG.interactiveLeaseGraceMs,
      { min: 1_000, max: 60 * 60_000 },
    ),
    legacyInterruptionGraceMs: readPositiveInteger(
      source,
      ENV_KEYS.legacyInterruptionGraceMs,
      DEFAULT_AI_RELIABILITY_CONFIG.legacyInterruptionGraceMs,
      { min: 60_000, max: 24 * 60 * 60_000 },
    ),
  }

  if (config.heartbeatIntervalMs * 2 > config.executionLeaseMs) {
    throw new Error(
      `${ENV_KEYS.heartbeatIntervalMs} must be at most half of ${ENV_KEYS.executionLeaseMs}.`,
    )
  }
  if (config.recoveryErrorBackoffMs < config.recoveryIntervalMs) {
    throw new Error(
      `${ENV_KEYS.recoveryErrorBackoffMs} must be at least ${ENV_KEYS.recoveryIntervalMs}.`,
    )
  }
  return config
}
