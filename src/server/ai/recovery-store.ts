import '@tanstack/react-start/server-only'
import { and, asc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { AiOperationExecutionMode } from '@/schemas/ai'
import type { AiReliabilityConfig } from './reliability-config'
import { DEFAULT_AI_RELIABILITY_CONFIG } from './reliability-config'

/**
 * Authoritative PostgreSQL primitives for P11 recovery.
 *
 * All transitions are conditional or row-locked so concurrent recovery
 * coordinators, stale workers and cancellation requests cannot overwrite each
 * other. No provider call is ever made while a row lock is held.
 */

export interface RecoveryCandidate {
  id: string
  executionMode: AiOperationExecutionMode
  status: 'running' | 'cancellation_requested'
  attemptCount: number
  startedAt: Date | null
  leaseExpiresAt: Date | null
}

export type RecoveryDecision = 'cancelled' | 'requeued' | 'interrupted'

export interface AcquiredRecovery {
  operationId: string
  decision: RecoveryDecision
  previousStatus: 'running' | 'cancellation_requested'
  executionMode: AiOperationExecutionMode
  attemptCount: number
  interruptionReason: string
  executionGeneration: number
}

/** Bounded, indexed scan of queued operations older than the dispatch grace. */
export async function listQueuedDispatchCandidates(input: {
  limit: number
  olderThanMs: number
  now?: Date
  accountIds?: readonly string[]
}): Promise<Array<{ id: string; workerJobId: string | null; dispatchAttempts: number }>> {
  // Database time is authoritative for "old enough": the application process
  // clock may differ from the PostgreSQL clock by a few milliseconds.
  const cutoffCondition = input.now
    ? lt(schema.executionOperations.createdAt, new Date(input.now.getTime() - input.olderThanMs))
    : sql`${schema.executionOperations.createdAt} < now() - (${input.olderThanMs} * interval '1 millisecond')`
  return getDatabase()
    .select({
      id: schema.executionOperations.id,
      workerJobId: schema.executionOperations.workerJobId,
      dispatchAttempts: schema.executionOperations.dispatchAttempts,
    })
    .from(schema.executionOperations)
    .where(
      and(
        eq(schema.executionOperations.status, 'queued'),
        cutoffCondition,
        ...(input.accountIds && input.accountIds.length > 0
          ? [inArray(schema.executionOperations.accountId, [...input.accountIds])]
          : []),
      ),
    )
    .orderBy(asc(schema.executionOperations.createdAt))
    .limit(input.limit)
}

/** Bounded, indexed scan of nonterminal operations that may hold an expired lease. */
export async function listRecoveryCandidates(
  limit: number,
  accountIds?: readonly string[],
): Promise<RecoveryCandidate[]> {
  const rows = await getDatabase()
    .select({
      id: schema.executionOperations.id,
      executionMode: schema.executionOperations.executionMode,
      status: schema.executionOperations.status,
      attemptCount: schema.executionOperations.attemptCount,
      startedAt: schema.executionOperations.startedAt,
      leaseExpiresAt: schema.executionOperations.leaseExpiresAt,
    })
    .from(schema.executionOperations)
    .where(
      and(
        inArray(schema.executionOperations.status, ['running', 'cancellation_requested']),
        isNotNull(schema.executionOperations.startedAt),
        ...(accountIds && accountIds.length > 0
          ? [inArray(schema.executionOperations.accountId, [...accountIds])]
          : []),
      ),
    )
    .orderBy(asc(schema.executionOperations.startedAt))
    .limit(limit)
  return rows.flatMap((row) =>
    row.status === 'running' || row.status === 'cancellation_requested'
      ? [{ ...row, status: row.status }]
      : [],
  )
}

function isExpiredExecution(
  row: { leaseExpiresAt: Date | null; startedAt: Date | null },
  config: AiReliabilityConfig,
  now: Date,
): boolean {
  if (row.leaseExpiresAt !== null) {
    return row.leaseExpiresAt.getTime() <= now.getTime()
  }
  // Legacy row without lease metadata: abandoned only when it is far beyond
  // any legitimate operation deadline.
  return (
    row.startedAt !== null &&
    row.startedAt.getTime() + config.legacyInterruptionGraceMs <= now.getTime()
  )
}

/**
 * Atomically decides the fate of one nonterminal operation whose execution
 * ownership has expired. The row is locked and re-checked; exactly one
 * coordinator can acquire it. Returns null when the lease is still valid or
 * another coordinator already handled it.
 */
export async function acquireExpiredExecution(
  operationId: string,
  config: AiReliabilityConfig,
  now: Date = new Date(),
): Promise<AcquiredRecovery | null> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, operationId))
      .limit(1)
      .for('update')
    if (!locked) return null
    if (locked.status !== 'running' && locked.status !== 'cancellation_requested') return null
    if (!isExpiredExecution(locked, config, now)) return null

    const legacy = locked.executionGeneration === 0 || locked.executionOwner === null
    let decision: RecoveryDecision
    let interruptionReason: string
    if (locked.status === 'cancellation_requested') {
      decision = 'cancelled'
      interruptionReason = 'cancellation-requested-orphan'
    } else if (
      locked.executionMode === 'worker' &&
      locked.attemptCount === 0 &&
      !legacy &&
      locked.recoveryAttempts < config.maxRecoveryAttempts
    ) {
      decision = 'requeued'
      interruptionReason = 'interrupted-before-provider-attempt'
    } else {
      decision = 'interrupted'
      interruptionReason =
        locked.attemptCount > 0
          ? 'ambiguous-provider-execution'
          : legacy
            ? 'legacy-nonterminal-operation'
            : locked.executionMode === 'interactive'
              ? 'interactive-execution-interrupted'
              : locked.recoveryAttempts >= config.maxRecoveryAttempts
                ? 'recovery-budget-exhausted'
                : 'execution-interrupted'
    }

    const shared = {
      executionOwner: null,
      leaseExpiresAt: null,
      executionGeneration: sql`${schema.executionOperations.executionGeneration} + 1`,
      recoveryAttempts: sql`${schema.executionOperations.recoveryAttempts} + 1`,
      lastRecoveryAt: now,
      interruptionReason,
    }
    const patch =
      decision === 'cancelled'
        ? {
            ...shared,
            status: 'cancelled' as const,
            completedAt: now,
            cancelledAt: now,
            errorCode: 'cancelled',
            errorMessage: null,
          }
        : decision === 'requeued'
          ? {
              ...shared,
              status: 'queued' as const,
              startedAt: null,
              completedAt: null,
              cancelledAt: null,
              errorCode: null,
              errorMessage: null,
            }
          : {
              ...shared,
              status: 'failed' as const,
              completedAt: now,
              errorCode: 'interrupted',
              errorMessage:
                'Generation was interrupted before it completed. Retry to generate again.',
            }

    const [updated] = await tx
      .update(schema.executionOperations)
      .set(patch)
      .where(
        and(
          eq(schema.executionOperations.id, operationId),
          eq(schema.executionOperations.status, locked.status),
        ),
      )
      .returning()
    if (!updated) return null
    return {
      operationId,
      decision,
      previousStatus: locked.status,
      executionMode: locked.executionMode,
      attemptCount: locked.attemptCount,
      interruptionReason,
      executionGeneration: updated.executionGeneration,
    }
  })
}

/**
 * Finalizes attempts abandoned by an interrupted execution into an honest
 * terminal state and records idempotent unknown usage. It never converts
 * unknown measurements into zero and never overwrites an existing usage row.
 */
export async function reconcileAbandonedAttempts(operationId: string): Promise<number> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const abandoned = await tx
      .select()
      .from(schema.executionOperationAttempts)
      .where(
        and(
          eq(schema.executionOperationAttempts.operationId, operationId),
          eq(schema.executionOperationAttempts.status, 'running'),
        ),
      )
      .for('update')
    if (abandoned.length === 0) return 0

    const [operation] = await tx
      .select({
        accountId: schema.executionOperations.accountId,
        projectId: schema.executionOperations.projectId,
        operationType: schema.executionOperations.operationType,
        provider: schema.executionOperations.provider,
      })
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, operationId))
      .limit(1)
    if (!operation) return 0

    let reconciled = 0
    for (const attempt of abandoned) {
      const completedAt = new Date()
      const [updated] = await tx
        .update(schema.executionOperationAttempts)
        .set({
          status: 'failed',
          errorCode: 'interrupted',
          completedAt,
          durationMs: Math.max(0, completedAt.getTime() - attempt.startedAt.getTime()),
          usageStatus: 'unknown',
        })
        .where(
          and(
            eq(schema.executionOperationAttempts.id, attempt.id),
            eq(schema.executionOperationAttempts.status, 'running'),
          ),
        )
        .returning()
      if (!updated) continue
      await tx
        .insert(schema.usageRecords)
        .values({
          operationId,
          attemptId: updated.id,
          accountId: operation.accountId,
          projectId: operation.projectId,
          operationType: operation.operationType,
          provider: operation.provider,
          modelId: updated.modelId,
          outcome: 'failed',
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          cachedInputTokens: null,
          reasoningTokens: null,
          usageStatus: 'unknown',
          isEstimated: false,
          durationMs: updated.durationMs,
          recordedAt: completedAt,
        })
        .onConflictDoNothing({ target: schema.usageRecords.attemptId })
      reconciled += 1
    }
    return reconciled
  })
}

/**
 * Server-only operational read model. Bounded aggregate queries over indexed
 * columns; it never returns prompts, artifact contents or provider payloads.
 */
export interface AiOperationalSummary {
  queuedCount: number
  runningCount: number
  cancellationRequestedCount: number
  terminalFailureCount: number
  expiredLeaseCount: number
  recoverableDispatchCount: number
  unfinishedAttemptCount: number
  oldestQueuedAt: string | null
  oldestQueuedAgeSeconds: number | null
}

export async function getAiOperationalSummary(
  options: { maxDispatchAttempts?: number } = {},
): Promise<AiOperationalSummary> {
  const maxDispatchAttempts =
    options.maxDispatchAttempts ?? DEFAULT_AI_RELIABILITY_CONFIG.maxDispatchAttempts
  const [row] = await getDatabase()
    .select({
      queuedCount: sql<number>`count(*) filter (where ${schema.executionOperations.status} = 'queued')::int`,
      runningCount: sql<number>`count(*) filter (where ${schema.executionOperations.status} = 'running')::int`,
      cancellationRequestedCount: sql<number>`count(*) filter (where ${schema.executionOperations.status} = 'cancellation_requested')::int`,
      terminalFailureCount: sql<number>`count(*) filter (where ${schema.executionOperations.status} = 'failed')::int`,
      expiredLeaseCount: sql<number>`count(*) filter (where ${schema.executionOperations.status} in ('running', 'cancellation_requested') and ${schema.executionOperations.leaseExpiresAt} is not null and ${schema.executionOperations.leaseExpiresAt} < now())::int`,
      recoverableDispatchCount: sql<number>`count(*) filter (where ${schema.executionOperations.status} = 'queued' and ${schema.executionOperations.dispatchAttempts} < ${maxDispatchAttempts})::int`,
      unfinishedAttemptCount: sql<number>`count(*) filter (where ${schema.executionOperations.status} in ('running', 'cancellation_requested') and ${schema.executionOperations.attemptCount} > 0)::int`,
      oldestQueuedAt: sql<
        string | null
      >`min(${schema.executionOperations.createdAt}) filter (where ${schema.executionOperations.status} = 'queued')`,
    })
    .from(schema.executionOperations)

  const oldestQueuedAt = row?.oldestQueuedAt ? new Date(row.oldestQueuedAt) : null
  return {
    queuedCount: Number(row?.queuedCount ?? 0),
    runningCount: Number(row?.runningCount ?? 0),
    cancellationRequestedCount: Number(row?.cancellationRequestedCount ?? 0),
    terminalFailureCount: Number(row?.terminalFailureCount ?? 0),
    expiredLeaseCount: Number(row?.expiredLeaseCount ?? 0),
    recoverableDispatchCount: Number(row?.recoverableDispatchCount ?? 0),
    unfinishedAttemptCount: Number(row?.unfinishedAttemptCount ?? 0),
    oldestQueuedAt: oldestQueuedAt ? oldestQueuedAt.toISOString() : null,
    oldestQueuedAgeSeconds: oldestQueuedAt
      ? Math.max(0, Math.floor((Date.now() - oldestQueuedAt.getTime()) / 1000))
      : null,
  }
}
