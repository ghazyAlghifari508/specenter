import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { AiAttemptStatus, AiUsageStatus } from '@/db/schema/ai'
import { createServerLogger } from '@/server/logger'
import {
  OperationProgressSchema,
  type AiFailureReason,
  type AiOperationExecutionMode,
  type AiOperationType,
  type OperationProgress,
} from '@/schemas/ai'
import { boundProvisionalSpec } from '@/features/prd/domain/generation/provisional-document'
import { boundAcProvisional } from '@/features/ac/domain/generation/provisional-criteria'
import { boundBuildProvisional } from '@/features/tasks/domain/generation/provisional-plan'
import { boundDesignProvisional } from '@/features/design/domain/generation/provisional-design'
import { boundProvisionalScope } from '@/features/feature-canvas/domain/generation/provisional-scope'
import { AiOperationError, summarizeAiError } from './errors'
import type { ExecutionAuthority } from './execution-authority'
import type { AttemptDescriptor, ExecutionHooks } from './execution'
import type { NormalizedUsage } from './usage'

export type AiOperationRow = typeof schema.executionOperations.$inferSelect
export type AiAttemptRow = typeof schema.executionOperationAttempts.$inferSelect
export type AiUsageRow = typeof schema.usageRecords.$inferSelect

const log = createServerLogger({ name: 'ai-operations' })

type OperationDb = Pick<SpecenterDatabase, 'select' | 'insert' | 'update'>

const TERMINAL_STATUSES: ReadonlyArray<AiOperationRow['status']> = [
  'succeeded',
  'failed',
  'cancelled',
]
const ACTIVE_STATUSES: ReadonlyArray<AiOperationRow['status']> = [
  'queued',
  'running',
  'cancellation_requested',
]

export function isTerminalOperationStatus(status: AiOperationRow['status']): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'cancelled'
}

export interface RegisterOperationInput {
  operationId?: string
  accountId: string
  projectId: string | null
  operationType: AiOperationType
  executionMode: AiOperationExecutionMode
  modelId: string
  provider?: string
  requestFingerprint: string
  sourceRevisions: Record<string, string>
  /** Validated worker input required to execute durable operations. */
  executableInput?: unknown
}

/**
 * Authoritative execution-authority condition for execution-sensitive
 * mutations. A caller without authority may only touch operations that were
 * never claimed under ownership (legacy/interactive rows with a null owner);
 * it can never mutate a fenced claim.
 */
function executionAuthorityCondition(authority?: ExecutionAuthority) {
  return authority
    ? and(
        eq(schema.executionOperations.executionOwner, authority.owner),
        eq(schema.executionOperations.executionGeneration, authority.generation),
      )
    : isNull(schema.executionOperations.executionOwner)
}

export interface ClaimExecutionOptions {
  /** Unique execution owner identity. Omitted only for legacy unfenced claims. */
  owner?: string
  /** Lease length in milliseconds from the database claim time. */
  leaseMs?: number
}

function claimLeaseExpiry(options?: ClaimExecutionOptions): Date | null {
  if (!options?.owner || options.leaseMs === undefined) return null
  return new Date(Date.now() + options.leaseMs)
}

export type RegisterOperationResult =
  | { status: 'created'; operation: AiOperationRow }
  | { status: 'existing'; operation: AiOperationRow }
  | { status: 'conflict' }

function existingOperationResult(
  existing: AiOperationRow,
  input: RegisterOperationInput,
): RegisterOperationResult {
  if (
    existing.accountId !== input.accountId ||
    existing.projectId !== input.projectId ||
    existing.operationType !== input.operationType ||
    existing.executionMode !== input.executionMode ||
    existing.requestFingerprint !== input.requestFingerprint
  ) {
    return { status: 'conflict' }
  }
  return { status: 'existing', operation: existing }
}

/**
 * Inserts an operation row with idempotency semantics keyed by the public
 * operation id. Reusing an id with a different account, operation type,
 * execution mode, or request fingerprint is a conflict (never returns another
 * account's state).
 */
export async function registerOperationWithDb(
  db: OperationDb,
  input: RegisterOperationInput,
): Promise<RegisterOperationResult> {
  const id = input.operationId ?? globalThis.crypto.randomUUID()
  if (input.operationId) {
    const [existing] = await db
      .select()
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, id))
      .limit(1)
    if (existing) {
      return existingOperationResult(existing, input)
    }
  }

  const inserted = await db
    .insert(schema.executionOperations)
    .values({
      id,
      accountId: input.accountId,
      projectId: input.projectId,
      operationType: input.operationType,
      executionMode: input.executionMode,
      modelId: input.modelId,
      provider: input.provider ?? '9router',
      requestFingerprint: input.requestFingerprint,
      sourceRevisions: input.sourceRevisions,
      executableInput: input.executableInput ?? null,
    })
    .onConflictDoNothing()
    .returning()

  const created = inserted[0]
  if (created) {
    return { status: 'created', operation: created }
  }

  const [existing] = await db
    .select()
    .from(schema.executionOperations)
    .where(eq(schema.executionOperations.id, id))
    .limit(1)
  if (!existing) {
    throw new AiOperationError('unavailable', 'Could not register the AI operation.', {
      retryable: false,
    })
  }
  return existingOperationResult(existing, input)
}

export async function registerOperation(
  input: RegisterOperationInput,
): Promise<RegisterOperationResult> {
  return registerOperationWithDb(getDatabase(), input)
}

/**
 * Atomically transitions `queued -> running` and establishes execution
 * ownership. The claim advances the fencing generation; a stale claimant can
 * never present the current generation. Returns null when already claimed.
 */
export async function claimQueuedOperation(
  operationId: string,
  options?: ClaimExecutionOptions,
): Promise<AiOperationRow | null> {
  const now = new Date()
  const [row] = await getDatabase()
    .update(schema.executionOperations)
    .set({
      status: 'running',
      startedAt: sql`coalesce(${schema.executionOperations.startedAt}, ${now})`,
      executionOwner: options?.owner ?? null,
      executionGeneration: sql`${schema.executionOperations.executionGeneration} + 1`,
      leaseExpiresAt: claimLeaseExpiry(options),
      lastHeartbeatAt: options?.owner ? now : null,
      interruptionReason: null,
    })
    .where(
      and(
        eq(schema.executionOperations.id, operationId),
        eq(schema.executionOperations.status, 'queued'),
      ),
    )
    .returning()
  return row ?? null
}

/** Interactive operations register as queued and immediately claim execution. */
export async function startInteractiveOperation(
  operationId: string,
  options?: ClaimExecutionOptions,
): Promise<AiOperationRow | null> {
  return claimQueuedOperation(operationId, options)
}

/**
 * Renews the execution lease only while the caller still owns the claim. Uses
 * database time for the authoritative expiry where practical.
 */
export async function renewExecutionLease(input: {
  operationId: string
  authority: ExecutionAuthority
  leaseMs: number
}): Promise<boolean> {
  const [row] = await getDatabase()
    .update(schema.executionOperations)
    .set({
      leaseExpiresAt: sql`now() + (${input.leaseMs} * interval '1 millisecond')`,
      lastHeartbeatAt: sql`now()`,
    })
    .where(
      and(
        eq(schema.executionOperations.id, input.operationId),
        inArray(schema.executionOperations.status, ['running', 'cancellation_requested']),
        executionAuthorityCondition(input.authority),
      ),
    )
    .returning({ id: schema.executionOperations.id })
  return Boolean(row)
}

export async function getOperationById(operationId: string): Promise<AiOperationRow | null> {
  const [row] = await getDatabase()
    .select()
    .from(schema.executionOperations)
    .where(eq(schema.executionOperations.id, operationId))
    .limit(1)
  return row ?? null
}

/** Records the pg-boss job id for a queued worker operation. */
export async function setOperationWorkerJobId(
  operationId: string,
  workerJobId: string,
): Promise<AiOperationRow | null> {
  const [row] = await getDatabase()
    .update(schema.executionOperations)
    .set({ workerJobId })
    .where(
      and(
        eq(schema.executionOperations.id, operationId),
        eq(schema.executionOperations.executionMode, 'worker'),
        inArray(schema.executionOperations.status, ['queued', 'running']),
      ),
    )
    .returning()
  return row ?? null
}

/**
 * Atomically consumes one bounded dispatch attempt for a queued operation.
 * Concurrent reconcilers cannot exceed the configured dispatch budget because
 * the increment and the budget check are one conditional statement.
 */
export async function recordDispatchAttempt(input: {
  operationId: string
  maxAttempts: number
}): Promise<AiOperationRow | null> {
  const [row] = await getDatabase()
    .update(schema.executionOperations)
    .set({
      dispatchAttempts: sql`${schema.executionOperations.dispatchAttempts} + 1`,
      lastDispatchAt: sql`now()`,
    })
    .where(
      and(
        eq(schema.executionOperations.id, input.operationId),
        eq(schema.executionOperations.status, 'queued'),
        lt(schema.executionOperations.dispatchAttempts, input.maxAttempts),
      ),
    )
    .returning()
  return row ?? null
}

/** Owner-scoped retrieval; foreign-owned and missing ids are both null. */
export async function getOperationForAccount(
  accountId: string,
  operationId: string,
): Promise<AiOperationRow | null> {
  const [row] = await getDatabase()
    .select()
    .from(schema.executionOperations)
    .where(
      and(
        eq(schema.executionOperations.id, operationId),
        eq(schema.executionOperations.accountId, accountId),
      ),
    )
    .limit(1)
  return row ?? null
}

export async function countActiveOperationsForAccount(accountId: string): Promise<number> {
  const [result] = await getDatabase()
    .select({ activeCount: sql<number>`count(*)::int` })
    .from(schema.executionOperations)
    .where(
      and(
        eq(schema.executionOperations.accountId, accountId),
        inArray(schema.executionOperations.status, [...ACTIVE_STATUSES]),
      ),
    )
  return result?.activeCount ?? 0
}

export async function listOperationsForAccount(
  accountId: string,
  limit = 50,
): Promise<AiOperationRow[]> {
  return getDatabase()
    .select()
    .from(schema.executionOperations)
    .where(eq(schema.executionOperations.accountId, accountId))
    .orderBy(desc(schema.executionOperations.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200))
}

/**
 * Atomically starts one provider attempt: increments the operation's attempt
 * counter and inserts an attempt row in the same transaction. Refuses to start
 * when the operation is no longer running (e.g. cancellation won the race).
 */
export async function beginOperationAttempt(input: {
  operationId: string
  modelId: string
  authority?: ExecutionAuthority
}): Promise<AttemptDescriptor> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const now = new Date()
    const [operation] = await tx
      .update(schema.executionOperations)
      .set({ attemptCount: sql`${schema.executionOperations.attemptCount} + 1` })
      .where(
        and(
          eq(schema.executionOperations.id, input.operationId),
          eq(schema.executionOperations.status, 'running'),
          executionAuthorityCondition(input.authority),
        ),
      )
      .returning({
        attemptCount: schema.executionOperations.attemptCount,
        status: schema.executionOperations.status,
      })

    if (!operation) {
      const [current] = await tx
        .select({
          status: schema.executionOperations.status,
          owner: schema.executionOperations.executionOwner,
          generation: schema.executionOperations.executionGeneration,
        })
        .from(schema.executionOperations)
        .where(eq(schema.executionOperations.id, input.operationId))
        .limit(1)
      if (current?.status === 'cancellation_requested' || current?.status === 'cancelled') {
        throw new AiOperationError('cancelled', 'The AI request was cancelled.', {
          retryable: false,
        })
      }
      if (
        input.authority &&
        (current?.owner !== input.authority.owner ||
          current?.generation !== input.authority.generation)
      ) {
        throw new AiOperationError(
          'conflict',
          'This AI execution is no longer owned by the caller.',
          { retryable: false },
        )
      }
      throw new AiOperationError('conflict', 'This AI operation is not running.', {
        retryable: false,
      })
    }

    const [attempt] = await tx
      .insert(schema.executionOperationAttempts)
      .values({
        operationId: input.operationId,
        attemptNumber: operation.attemptCount,
        status: 'running',
        modelId: input.modelId,
        startedAt: now,
      })
      .returning()

    if (!attempt) {
      throw new AiOperationError('unavailable', 'Could not start the AI execution attempt.', {
        retryable: false,
      })
    }

    log.debug(
      {
        operationId: input.operationId,
        attemptNumber: attempt.attemptNumber,
        modelId: input.modelId,
      },
      'AI operation attempt started',
    )
    return {
      attemptId: attempt.id,
      attemptNumber: attempt.attemptNumber,
      startedAtMs: attempt.startedAt.getTime(),
      startedAtIso: attempt.startedAt.toISOString(),
    }
  })
}

export interface FinishAttemptInput {
  operationId: string
  attemptId: string
  modelId: string
  status: Exclude<AiAttemptStatus, 'running'>
  usage: NormalizedUsage
  durationMs: number
  errorCode: string | null
}

/**
 * Completes an attempt and idempotently records its usage measurement.
 *
 * The usage row is unique per attempt (`ux_usage_records_attempt_id`); retrying
 * finalization never double-counts tokens. Terminal attempt state is never
 * overwritten by a duplicate completion.
 */
export async function finishOperationAttempt(
  input: FinishAttemptInput,
): Promise<AiAttemptRow | null> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const now = new Date()
    const [updated] = await tx
      .update(schema.executionOperationAttempts)
      .set({
        status: input.status,
        inputTokens: input.usage.inputTokens,
        outputTokens: input.usage.outputTokens,
        totalTokens: input.usage.totalTokens,
        cachedInputTokens: input.usage.cachedInputTokens,
        reasoningTokens: input.usage.reasoningTokens,
        usageStatus: input.usage.usageStatus,
        errorCode: input.errorCode,
        completedAt: now,
        durationMs: Math.max(0, Math.trunc(input.durationMs)),
      })
      .where(
        and(
          eq(schema.executionOperationAttempts.id, input.attemptId),
          eq(schema.executionOperationAttempts.operationId, input.operationId),
          eq(schema.executionOperationAttempts.status, 'running'),
        ),
      )
      .returning()

    const stored =
      updated ??
      (
        await tx
          .select()
          .from(schema.executionOperationAttempts)
          .where(eq(schema.executionOperationAttempts.id, input.attemptId))
          .limit(1)
      )[0] ??
      null

    if (!stored) {
      throw new AiOperationError('unavailable', 'The AI execution attempt no longer exists.', {
        retryable: false,
      })
    }

    // Late usage evidence from a stale worker: the attempt outcome is already
    // terminal (e.g. reconciled after ownership loss), but its measurement was
    // unknown. Fill only unknown/missing measurements; never overwrite a known
    // outcome, status or reported measurement.
    let attempt = stored
    if (
      !updated &&
      stored.status !== 'running' &&
      (stored.usageStatus === 'missing' || stored.usageStatus === 'unknown') &&
      (input.usage.usageStatus === 'reported' || input.usage.usageStatus === 'partial')
    ) {
      const [enriched] = await tx
        .update(schema.executionOperationAttempts)
        .set({
          inputTokens: input.usage.inputTokens,
          outputTokens: input.usage.outputTokens,
          totalTokens: input.usage.totalTokens,
          cachedInputTokens: input.usage.cachedInputTokens,
          reasoningTokens: input.usage.reasoningTokens,
          usageStatus: input.usage.usageStatus,
        })
        .where(
          and(
            eq(schema.executionOperationAttempts.id, stored.id),
            eq(schema.executionOperationAttempts.operationId, input.operationId),
            sql`${schema.executionOperationAttempts.status} <> 'running'`,
            inArray(schema.executionOperationAttempts.usageStatus, ['missing', 'unknown']),
          ),
        )
        .returning()
      if (enriched) attempt = enriched
    }

    const [operation] = await tx
      .select({
        accountId: schema.executionOperations.accountId,
        projectId: schema.executionOperations.projectId,
        operationType: schema.executionOperations.operationType,
        provider: schema.executionOperations.provider,
      })
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, input.operationId))
      .limit(1)
    if (!operation) {
      throw new AiOperationError('unavailable', 'The AI operation no longer exists.', {
        retryable: false,
      })
    }

    const [usageRow] = await tx
      .insert(schema.usageRecords)
      .values({
        operationId: input.operationId,
        attemptId: attempt.id,
        accountId: operation.accountId,
        projectId: operation.projectId,
        operationType: operation.operationType,
        provider: operation.provider,
        modelId: input.modelId,
        outcome: attempt.status,
        inputTokens: attempt.inputTokens,
        outputTokens: attempt.outputTokens,
        totalTokens: attempt.totalTokens,
        cachedInputTokens: attempt.cachedInputTokens,
        reasoningTokens: attempt.reasoningTokens,
        usageStatus: attempt.usageStatus,
        isEstimated: false,
        durationMs: attempt.durationMs,
        recordedAt: attempt.completedAt ?? now,
      })
      .onConflictDoNothing({ target: schema.usageRecords.attemptId })
      .returning({ id: schema.usageRecords.id })

    if (!usageRow && attempt !== stored) {
      // Preserve late evidence without touching current operation ownership or
      // any already-reported measurement.
      await tx
        .update(schema.usageRecords)
        .set({
          inputTokens: attempt.inputTokens,
          outputTokens: attempt.outputTokens,
          totalTokens: attempt.totalTokens,
          cachedInputTokens: attempt.cachedInputTokens,
          reasoningTokens: attempt.reasoningTokens,
          usageStatus: attempt.usageStatus,
        })
        .where(
          and(
            eq(schema.usageRecords.attemptId, attempt.id),
            inArray(schema.usageRecords.usageStatus, ['missing', 'unknown']),
          ),
        )
    }

    log.info(
      {
        operationId: input.operationId,
        attemptId: attempt.id,
        attemptNumber: attempt.attemptNumber,
        modelId: input.modelId,
        status: attempt.status,
        durationMs: attempt.durationMs,
        usageStatus: attempt.usageStatus,
        errorCode: attempt.errorCode,
      },
      'AI operation attempt finished',
    )
    return attempt
  })
}

/**
 * Finalizes success only when the operation is still `running` under the same
 * execution ownership. Once cancellation has been requested or recovery has
 * advanced the generation, success cannot win the terminal transition.
 */
export async function finalizeOperationSuccess(
  operationId: string,
  result: unknown,
  authority?: ExecutionAuthority,
): Promise<AiOperationRow | null> {
  const now = new Date()
  const [row] = await getDatabase()
    .update(schema.executionOperations)
    .set({
      status: 'succeeded',
      completedAt: now,
      result,
      progress: null,
      progressUpdatedAt: null,
      errorCode: null,
      errorMessage: null,
      errorDetail: null,
      executionOwner: null,
      leaseExpiresAt: null,
      interruptionReason: null,
    })
    .where(
      and(
        eq(schema.executionOperations.id, operationId),
        eq(schema.executionOperations.status, 'running'),
        executionAuthorityCondition(authority),
      ),
    )
    .returning()
  return row ?? null
}

/**
 * Retains validated partial Scope progress on failed/cancelled Scope operations
 * so users can recover generated nodes after interruption or reload. All other
 * operation types clear progress on terminal states to match existing contracts.
 */
function retainRecoverableFailureProgress(
  operationType: AiOperationType,
  progress: unknown,
): OperationProgress | null {
  if (operationType !== 'tech-stack.generate-features' || !progress) {
    return null
  }
  const parsed = OperationProgressSchema.safeParse(progress)
  if (!parsed.success || !parsed.data.features) {
    return null
  }
  const bounded = boundProvisionalScope(parsed.data.features)
  return bounded ? { features: bounded } : null
}

/**
 * Finalizes a non-success terminal state atomically:
 * - `queued` or `running` -> `failed`
 * - `cancellation_requested` -> `cancelled` (cancellation wins)
 * - terminal states are never overwritten (duplicate terminal completion safe)
 *
 * When the operation was claimed under execution ownership, the caller must
 * present the matching authority. A stale worker cannot fail a recovered or
 * re-claimed operation.
 */
export async function finalizeOperationFailure(
  operationId: string,
  failure: { code: AiFailureReason; message: string; detail?: string | null },
  authority?: ExecutionAuthority,
): Promise<AiOperationRow | null> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select({
        status: schema.executionOperations.status,
        owner: schema.executionOperations.executionOwner,
        generation: schema.executionOperations.executionGeneration,
        operationType: schema.executionOperations.operationType,
        progress: schema.executionOperations.progress,
      })
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, operationId))
      .limit(1)
      .for('update')
    if (!locked) return null
    if (locked.owner !== null) {
      if (
        !authority ||
        locked.owner !== authority.owner ||
        locked.generation !== authority.generation
      ) {
        return null
      }
    } else if (authority) {
      return null
    }

    const now = new Date()
    const retainedProgress = retainRecoverableFailureProgress(locked.operationType, locked.progress)
    const terminalPatch = {
      completedAt: now,
      executionOwner: null,
      leaseExpiresAt: null,
    }
    if (locked.status === 'cancellation_requested') {
      const [cancelled] = await tx
        .update(schema.executionOperations)
        .set({
          ...terminalPatch,
          status: 'cancelled',
          cancelledAt: now,
          progress: retainedProgress,
          progressUpdatedAt: retainedProgress ? now : null,
          errorCode: 'cancelled',
          errorMessage: null,
          errorDetail: null,
        })
        .where(
          and(
            eq(schema.executionOperations.id, operationId),
            eq(schema.executionOperations.status, 'cancellation_requested'),
          ),
        )
        .returning()
      return cancelled ?? null
    }
    if (locked.status !== 'queued' && locked.status !== 'running') {
      return null
    }
    const [failed] = await tx
      .update(schema.executionOperations)
      .set({
        ...terminalPatch,
        status: 'failed',
        progress: retainedProgress,
        progressUpdatedAt: retainedProgress ? now : null,
        errorCode: failure.code,
        errorMessage: failure.message,
        errorDetail: failure.detail?.slice(0, 200) ?? null,
      })
      .where(
        and(
          eq(schema.executionOperations.id, operationId),
          inArray(schema.executionOperations.status, ['queued', 'running']),
        ),
      )
      .returning()
    return failed ?? null
  })
}

/** Cancels queued/cancellation-requested operations. */
export async function finalizeOperationCancelled(
  operationId: string,
  authority?: ExecutionAuthority,
): Promise<AiOperationRow | null> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select({
        status: schema.executionOperations.status,
        owner: schema.executionOperations.executionOwner,
        generation: schema.executionOperations.executionGeneration,
        operationType: schema.executionOperations.operationType,
        progress: schema.executionOperations.progress,
      })
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, operationId))
      .limit(1)
      .for('update')
    if (!locked) return null
    if (locked.status !== 'queued' && locked.status !== 'cancellation_requested') {
      return null
    }
    if (locked.owner !== null) {
      if (
        !authority ||
        locked.owner !== authority.owner ||
        locked.generation !== authority.generation
      ) {
        return null
      }
    } else if (authority) {
      return null
    }
    const now = new Date()
    const retainedProgress = retainRecoverableFailureProgress(locked.operationType, locked.progress)
    const [row] = await tx
      .update(schema.executionOperations)
      .set({
        status: 'cancelled',
        completedAt: now,
        cancelledAt: now,
        progress: retainedProgress,
        progressUpdatedAt: retainedProgress ? now : null,
        errorCode: 'cancelled',
        errorMessage: null,
        errorDetail: null,
        executionOwner: null,
        leaseExpiresAt: null,
      })
      .where(
        and(
          eq(schema.executionOperations.id, operationId),
          inArray(schema.executionOperations.status, ['queued', 'cancellation_requested']),
          executionAuthorityCondition(authority),
        ),
      )
      .returning()
    return row ?? null
  })
}

/**
 * Authenticated cancellation request:
 * - queued -> cancelled (terminal)
 * - running -> cancellation_requested (worker/interactive executor observes it)
 * - terminal -> unchanged (idempotent)
 * Foreign-owned ids are indistinguishable from missing (null).
 */
export async function requestOperationCancellation(
  accountId: string,
  operationId: string,
): Promise<AiOperationRow | null> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(schema.executionOperations)
      .where(
        and(
          eq(schema.executionOperations.id, operationId),
          eq(schema.executionOperations.accountId, accountId),
        ),
      )
      .limit(1)
      .for('update')
    if (!existing) return null
    if (isTerminalOperationStatus(existing.status)) {
      return existing
    }
    const now = new Date()
    if (existing.status === 'queued') {
      const [cancelled] = await tx
        .update(schema.executionOperations)
        .set({
          status: 'cancelled',
          completedAt: now,
          cancelledAt: now,
          progress: null,
          progressUpdatedAt: null,
          errorCode: 'cancelled',
          errorMessage: null,
          errorDetail: null,
        })
        .where(
          and(
            eq(schema.executionOperations.id, operationId),
            eq(schema.executionOperations.accountId, accountId),
            eq(schema.executionOperations.status, 'queued'),
          ),
        )
        .returning()
      if (cancelled) return cancelled
    }
    if (existing.status === 'running') {
      const [requested] = await tx
        .update(schema.executionOperations)
        .set({ status: 'cancellation_requested' })
        .where(
          and(
            eq(schema.executionOperations.id, operationId),
            eq(schema.executionOperations.accountId, accountId),
            eq(schema.executionOperations.status, 'running'),
          ),
        )
        .returning()
      if (requested) return requested
    }
    const [current] = await tx
      .select()
      .from(schema.executionOperations)
      .where(
        and(
          eq(schema.executionOperations.id, operationId),
          eq(schema.executionOperations.accountId, accountId),
        ),
      )
      .limit(1)
    return current ?? null
  })
}

export async function isOperationCancellationRequested(operationId: string): Promise<boolean> {
  const [row] = await getDatabase()
    .select({ status: schema.executionOperations.status })
    .from(schema.executionOperations)
    .where(eq(schema.executionOperations.id, operationId))
    .limit(1)
  return row?.status === 'cancellation_requested' || row?.status === 'cancelled'
}

/**
 * Persists a bounded provisional preview for a running operation. Progress is
 * cosmetic: an invalid snapshot is ignored, and only the owning execution may
 * write it. A terminal row is never touched.
 */
export async function updateOperationProgress(
  operationId: string,
  progress: unknown,
  authority?: ExecutionAuthority,
): Promise<boolean> {
  const parsed = OperationProgressSchema.safeParse(progress)
  if (!parsed.success) return false
  const bounded: OperationProgress = {}
  if (parsed.data.features) {
    const features = boundProvisionalScope(parsed.data.features)
    if (features) bounded.features = features
  }
  if (parsed.data.prd) {
    const spec = boundProvisionalSpec(parsed.data.prd)
    if (spec) bounded.prd = spec
  }
  if (parsed.data.ac) {
    const ac = boundAcProvisional(parsed.data.ac)
    if (ac) bounded.ac = ac
  }
  if (parsed.data.design) {
    const design = boundDesignProvisional(parsed.data.design)
    if (design) bounded.design = design
  }
  if (parsed.data.build) {
    const build = boundBuildProvisional(parsed.data.build)
    if (build) bounded.build = build
  }
  if (!bounded.features && !bounded.prd && !bounded.ac && !bounded.design && !bounded.build)
    return false
  const [row] = await getDatabase()
    .update(schema.executionOperations)
    .set({ progress: bounded, progressUpdatedAt: new Date() })
    .where(
      and(
        eq(schema.executionOperations.id, operationId),
        eq(schema.executionOperations.status, 'running'),
        executionAuthorityCondition(authority),
      ),
    )
    .returning({ id: schema.executionOperations.id })
  return Boolean(row)
}

export function createPersistentExecutionHooks(authority?: ExecutionAuthority): ExecutionHooks {
  return {
    beginAttempt: (input) => beginOperationAttempt({ ...input, authority }),
    finishAttempt: async (input) => {
      if (!input.attempt.attemptId) {
        throw new Error('Attempt id is required for persistent execution')
      }
      const status: Exclude<AiAttemptStatus, 'running'> =
        input.status === 'running' ? 'failed' : input.status
      await finishOperationAttempt({
        operationId: input.operationId,
        attemptId: input.attempt.attemptId,
        modelId: input.modelId,
        status,
        usage: input.usage,
        durationMs: input.durationMs,
        errorCode: input.errorCode,
      })
    },
    isCancellationRequested: (operationId) => isOperationCancellationRequested(operationId),
    onProgress: async (operationId, progress) => {
      try {
        const updated = await updateOperationProgress(operationId, progress, authority)
        log.debug({ operationId, updated }, 'AI operation progress observed')
      } catch (error) {
        log.warn(
          { operationId, error: summarizeAiError(error) },
          'Failed to persist AI operation progress',
        )
      }
    },
  }
}

export async function listAttemptsForOperation(operationId: string): Promise<AiAttemptRow[]> {
  return getDatabase()
    .select()
    .from(schema.executionOperationAttempts)
    .where(eq(schema.executionOperationAttempts.operationId, operationId))
    .orderBy(asc(schema.executionOperationAttempts.attemptNumber))
}

export async function listUsageRecordsForOperation(operationId: string): Promise<AiUsageRow[]> {
  return getDatabase()
    .select()
    .from(schema.usageRecords)
    .where(eq(schema.usageRecords.operationId, operationId))
    .orderBy(asc(schema.usageRecords.recordedAt))
}

export interface AccountUsageSummary {
  recordCount: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  reportedRecords: number
  missingRecords: number
  unknownRecords: number
}

/**
 * Internal per-account usage query boundary for future entitlement/billing
 * integration. Values are factual provider-reported sums only; no credit or
 * monetary conversion is applied (UD02 unresolved).
 */
export async function summarizeAccountUsage(accountId: string): Promise<AccountUsageSummary> {
  const [row] = await getDatabase()
    .select({
      recordCount: sql<number>`count(*)::int`,
      inputTokens: sql<number>`coalesce(sum(case when ${schema.usageRecords.usageStatus} in ('reported', 'partial') then ${schema.usageRecords.inputTokens} else 0 end), 0)::bigint`,
      outputTokens: sql<number>`coalesce(sum(case when ${schema.usageRecords.usageStatus} in ('reported', 'partial') then ${schema.usageRecords.outputTokens} else 0 end), 0)::bigint`,
      totalTokens: sql<number>`coalesce(sum(case when ${schema.usageRecords.usageStatus} in ('reported', 'partial') then ${schema.usageRecords.totalTokens} else 0 end), 0)::bigint`,
      reportedRecords: sql<number>`count(*) filter (where ${schema.usageRecords.usageStatus} = 'reported')::int`,
      missingRecords: sql<number>`count(*) filter (where ${schema.usageRecords.usageStatus} = 'missing')::int`,
      unknownRecords: sql<number>`count(*) filter (where ${schema.usageRecords.usageStatus} = 'unknown')::int`,
    })
    .from(schema.usageRecords)
    .where(eq(schema.usageRecords.accountId, accountId))
  return {
    recordCount: Number(row?.recordCount ?? 0),
    inputTokens: Number(row?.inputTokens ?? 0),
    outputTokens: Number(row?.outputTokens ?? 0),
    totalTokens: Number(row?.totalTokens ?? 0),
    reportedRecords: Number(row?.reportedRecords ?? 0),
    missingRecords: Number(row?.missingRecords ?? 0),
    unknownRecords: Number(row?.unknownRecords ?? 0),
  }
}

export function parseStoredOperationResult(
  operationType: AiOperationType,
  result: unknown,
): unknown {
  if (result === null || result === undefined) return null
  if (typeof result !== 'object' || result === null) return null
  if (!('operationType' in result)) return null
  if (result.operationType !== operationType) return null
  if (!('result' in result)) return null
  return result.result
}

// Re-exported status helpers for callers that avoid reaching into schema/ai.
export type { AiUsageStatus }
export { TERMINAL_STATUSES }
