/** P11 reliability configuration validation (no database required). */
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_AI_RELIABILITY_CONFIG,
  loadAiReliabilityConfig,
} from '@/server/ai/reliability-config'

describe('P11 reliability configuration', () => {
  it('provides validated defaults without new mandatory environment variables', () => {
    expect(loadAiReliabilityConfig({})).toEqual(DEFAULT_AI_RELIABILITY_CONFIG)
  })

  it('accepts bounded overrides', () => {
    const config = loadAiReliabilityConfig({
      AI_EXECUTION_LEASE_MS: '90000',
      AI_EXECUTION_HEARTBEAT_MS: '30000',
      AI_RECOVERY_INTERVAL_MS: '15000',
      AI_RECOVERY_BATCH_SIZE: '5',
      AI_DISPATCH_MAX_ATTEMPTS: '2',
      AI_WORKER_SHUTDOWN_TIMEOUT_MS: '45000',
    })
    expect(config).toMatchObject({
      executionLeaseMs: 90_000,
      heartbeatIntervalMs: 30_000,
      recoveryIntervalMs: 15_000,
      recoveryBatchSize: 5,
      maxDispatchAttempts: 2,
      shutdownTimeoutMs: 45_000,
    })
  })

  it('rejects a heartbeat that is not comfortably shorter than the lease', () => {
    expect(() =>
      loadAiReliabilityConfig({
        AI_EXECUTION_LEASE_MS: '30000',
        AI_EXECUTION_HEARTBEAT_MS: '20000',
      }),
    ).toThrow(/AI_EXECUTION_HEARTBEAT_MS/)
  })

  it('rejects non-numeric and out-of-range values', () => {
    expect(() => loadAiReliabilityConfig({ AI_RECOVERY_INTERVAL_MS: '-5' })).toThrow(
      /AI_RECOVERY_INTERVAL_MS/,
    )
    expect(() => loadAiReliabilityConfig({ AI_RECOVERY_BATCH_SIZE: '0' })).toThrow(
      /AI_RECOVERY_BATCH_SIZE/,
    )
    expect(() => loadAiReliabilityConfig({ AI_RECOVERY_BATCH_SIZE: '101' })).toThrow(
      /AI_RECOVERY_BATCH_SIZE/,
    )
    expect(() => loadAiReliabilityConfig({ AI_DISPATCH_MAX_ATTEMPTS: 'lots' })).toThrow(
      /AI_DISPATCH_MAX_ATTEMPTS/,
    )
  })

  it('rejects a recovery backoff shorter than the recovery interval', () => {
    expect(() =>
      loadAiReliabilityConfig({
        AI_RECOVERY_INTERVAL_MS: '30000',
        AI_RECOVERY_ERROR_BACKOFF_MS: '1000',
      }),
    ).toThrow(/AI_RECOVERY_ERROR_BACKOFF_MS/)
  })
})
