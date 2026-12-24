import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { AiOperationType } from '@/schemas/ai'
import { accounts } from './account'
import { projects } from './projects'

/**
 * P06 AI execution tracking entities.
 *
 * Factual execution/usage data is stored separately from commercial billing
 * policy (D25). Operations can be account-scoped (no project, e.g. idea
 * analysis before project creation) or project-scoped. Foreign keys use
 * `ON DELETE restrict` while account/project retention policies remain
 * unresolved (UD04/UD06).
 */
export const AI_OPERATION_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancellation_requested',
  'cancelled',
] as const
export type AiOperationStatus = (typeof AI_OPERATION_STATUSES)[number]

export const AI_OPERATION_EXECUTION_MODES = ['interactive', 'worker'] as const
export type AiOperationExecutionMode = (typeof AI_OPERATION_EXECUTION_MODES)[number]

export const AI_ATTEMPT_STATUSES = [
  'running',
  'succeeded',
  'failed',
  'cancelled',
  'timed_out',
  'invalid_output',
] as const
export type AiAttemptStatus = (typeof AI_ATTEMPT_STATUSES)[number]

export const AI_USAGE_STATUSES = ['reported', 'partial', 'missing', 'unknown'] as const
export type AiUsageStatus = (typeof AI_USAGE_STATUSES)[number]

export const executionOperations = pgTable(
  'execution_operations',
  {
    /** Stable operation id (client-generated UUID for interactive operations). */
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    /** Null for legitimately account-scoped operations without a project yet. */
    projectId: text('project_id').references(() => projects.id, { onDelete: 'restrict' }),
    operationType: text('operation_type').$type<AiOperationType>().notNull(),
    executionMode: text('execution_mode').$type<AiOperationExecutionMode>().notNull(),
    status: text('status').$type<AiOperationStatus>().notNull().default('queued'),
    modelId: text('model_id').notNull(),
    provider: text('provider').notNull().default('9router'),
    /** Deterministic hash of the validated request input (idempotency check). */
    requestFingerprint: text('request_fingerprint').notNull(),
    /** Trusted source revision digests captured when execution started. */
    sourceRevisions: jsonb('source_revisions')
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** Number of provider attempts started for this logical operation. */
    attemptCount: integer('attempt_count').notNull().default(0),
    /** pg-boss job id for worker-backed operations. */
    workerJobId: text('worker_job_id'),
    /**
     * P11 execution ownership. The owner identity and generation (fencing
     * token) are established atomically by the claim and must match for every
     * execution-sensitive mutation.
     */
    executionOwner: text('execution_owner'),
    executionGeneration: integer('execution_generation').notNull().default(0),
    /** Database-clock lease expiry; renewed by the owning worker heartbeat. */
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
    /** Bounded dispatch intent metadata; the operation row is the intent. */
    dispatchAttempts: integer('dispatch_attempts').notNull().default(0),
    lastDispatchAt: timestamp('last_dispatch_at', { withTimezone: true }),
    /** Bounded recovery metadata for orphaned nonterminal operations. */
    recoveryAttempts: integer('recovery_attempts').notNull().default(0),
    lastRecoveryAt: timestamp('last_recovery_at', { withTimezone: true }),
    interruptionReason: text('interruption_reason'),
    /** Validated operation input required to dispatch durable worker jobs. */
    executableInput: jsonb('executable_input').$type<unknown>(),
    /** Validated result for durable/worker operations and idempotent retrieval. */
    result: jsonb('result').$type<unknown>(),
    /**
     * Bounded provisional progress for streaming worker operations. It is a
     * preview only: it is overwritten in place, never becomes an artifact, and
     * is cleared when the operation reaches a terminal state.
     */
    progress: jsonb('progress').$type<unknown>(),
    progressUpdatedAt: timestamp('progress_updated_at', { withTimezone: true }),
    /** Safe error classification code (never raw provider responses). */
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    /** Safe bounded drift diagnostic; field names only, never content. */
    errorDetail: text('error_detail'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'execution_operations_status_valid',
      sql`${table.status} in ('queued', 'running', 'succeeded', 'failed', 'cancellation_requested', 'cancelled')`,
    ),
    check(
      'execution_operations_execution_mode_valid',
      sql`${table.executionMode} in ('interactive', 'worker')`,
    ),
    check('execution_operations_attempt_count_valid', sql`${table.attemptCount} >= 0`),
    check(
      'execution_operations_completion_coherent',
      sql`(${table.status} in ('succeeded', 'failed', 'cancelled') and ${table.completedAt} is not null) or (${table.status} in ('queued', 'running', 'cancellation_requested') and ${table.completedAt} is null)`,
    ),
    check(
      'execution_operations_cancelled_at_coherent',
      sql`${table.cancelledAt} is null or ${table.status} = 'cancelled'`,
    ),
    check(
      'execution_operations_reliability_counters_valid',
      sql`${table.executionGeneration} >= 0 and ${table.dispatchAttempts} >= 0 and ${table.recoveryAttempts} >= 0`,
    ),
    check(
      'execution_operations_execution_ownership_coherent',
      sql`(${table.executionOwner} is null) = (${table.leaseExpiresAt} is null) and (${table.status} not in ('succeeded', 'failed', 'cancelled') or ${table.executionOwner} is null)`,
    ),
    index('ix_execution_operations_account_created').on(table.accountId, table.createdAt),
    index('ix_execution_operations_project_id').on(table.projectId),
    index('ix_execution_operations_status').on(table.status),
    // Bounded recovery scans read only nonterminal rows, oldest first. Neither
    // index is on a heartbeat-mutated column, so lease renewal does not bloat them.
    index('ix_execution_operations_recovery_candidates')
      .on(table.startedAt)
      .where(sql`${table.status} in ('running', 'cancellation_requested')`),
    index('ix_execution_operations_dispatch_candidates')
      .on(table.createdAt)
      .where(sql`${table.status} = 'queued'`),
  ],
)

export const executionOperationAttempts = pgTable(
  'execution_operation_attempts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    operationId: uuid('operation_id')
      .notNull()
      .references(() => executionOperations.id, { onDelete: 'restrict' }),
    attemptNumber: integer('attempt_number').notNull(),
    status: text('status').$type<AiAttemptStatus>().notNull().default('running'),
    modelId: text('model_id').notNull(),
    providerRequestId: text('provider_request_id'),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    totalTokens: integer('total_tokens'),
    cachedInputTokens: integer('cached_input_tokens'),
    reasoningTokens: integer('reasoning_tokens'),
    usageStatus: text('usage_status').$type<AiUsageStatus>().notNull().default('missing'),
    errorCode: text('error_code'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    durationMs: integer('duration_ms'),
  },
  (table) => [
    uniqueIndex('ux_execution_operation_attempts_operation_attempt').on(
      table.operationId,
      table.attemptNumber,
    ),
    check('execution_operation_attempts_number_valid', sql`${table.attemptNumber} >= 1`),
    check(
      'execution_operation_attempts_status_valid',
      sql`${table.status} in ('running', 'succeeded', 'failed', 'cancelled', 'timed_out', 'invalid_output')`,
    ),
    check(
      'execution_operation_attempts_usage_status_valid',
      sql`${table.usageStatus} in ('reported', 'partial', 'missing', 'unknown')`,
    ),
    check(
      'execution_operation_attempts_tokens_non_negative',
      sql`(${table.inputTokens} is null or ${table.inputTokens} >= 0) and (${table.outputTokens} is null or ${table.outputTokens} >= 0) and (${table.totalTokens} is null or ${table.totalTokens} >= 0) and (${table.cachedInputTokens} is null or ${table.cachedInputTokens} >= 0) and (${table.reasoningTokens} is null or ${table.reasoningTokens} >= 0)`,
    ),
    check(
      'execution_operation_attempts_duration_valid',
      sql`${table.durationMs} is null or ${table.durationMs} >= 0`,
    ),
    index('ix_execution_operation_attempts_operation_id').on(table.operationId),
  ],
)

export const usageRecords = pgTable(
  'usage_records',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    operationId: uuid('operation_id')
      .notNull()
      .references(() => executionOperations.id, { onDelete: 'restrict' }),
    /** One usage record per provider attempt; unique constraint enforces idempotency. */
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => executionOperationAttempts.id, { onDelete: 'restrict' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'restrict' }),
    operationType: text('operation_type').$type<AiOperationType>().notNull(),
    provider: text('provider').notNull().default('9router'),
    modelId: text('model_id').notNull(),
    outcome: text('outcome').$type<AiAttemptStatus>().notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    totalTokens: integer('total_tokens'),
    cachedInputTokens: integer('cached_input_tokens'),
    reasoningTokens: integer('reasoning_tokens'),
    usageStatus: text('usage_status').$type<AiUsageStatus>().notNull(),
    isEstimated: boolean('is_estimated').notNull().default(false),
    durationMs: integer('duration_ms'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_usage_records_attempt_id').on(table.attemptId),
    check(
      'usage_records_outcome_valid',
      sql`${table.outcome} in ('succeeded', 'failed', 'cancelled', 'timed_out', 'invalid_output')`,
    ),
    check(
      'usage_records_usage_status_valid',
      sql`${table.usageStatus} in ('reported', 'partial', 'missing', 'unknown')`,
    ),
    check(
      'usage_records_tokens_non_negative',
      sql`(${table.inputTokens} is null or ${table.inputTokens} >= 0) and (${table.outputTokens} is null or ${table.outputTokens} >= 0) and (${table.totalTokens} is null or ${table.totalTokens} >= 0) and (${table.cachedInputTokens} is null or ${table.cachedInputTokens} >= 0) and (${table.reasoningTokens} is null or ${table.reasoningTokens} >= 0)`,
    ),
    check(
      'usage_records_duration_valid',
      sql`${table.durationMs} is null or ${table.durationMs} >= 0`,
    ),
    index('ix_usage_records_account_recorded').on(table.accountId, table.recordedAt),
    index('ix_usage_records_operation_id').on(table.operationId),
    index('ix_usage_records_project_id').on(table.projectId),
  ],
)
