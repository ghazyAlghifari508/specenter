import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, gte, ilike, or, sql, type SQL } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  AdminOperationFilterSchema,
  createDefaultAdminOperationFilter,
  type AdminAccountStatus,
  type AdminAiOperationRecord,
  type AdminAiOperationStatus,
  type AdminOperationDetail,
  type AdminOperationFilter,
  type AdminOperationMetrics,
  type AdminOperationsPage,
  type AdminOperationSummary,
} from '@/features/admin/domain/admin-schema'
import { AI_OPERATION_TYPE_VALUES } from '@/schemas/ai'
import { AdminMutationError, AdminReadError } from '@/services/admin'
import { assertAiOperationAccess } from '@/server/ai/access-policy'
import { reconcileQueuedOperationDispatch } from '@/server/ai/durable-operations'
import { AiOperationError } from '@/server/ai/errors'
import {
  listAttemptsForOperation,
  listUsageRecordsForOperation,
} from '@/server/ai/operations-store'
import { createServerLogger } from '@/server/logger'
import { decodeAdminCursor, encodeAdminCursor } from '@/features/admin/shared/cursor-model'
import { requireAdminActor } from './authorization'
import { recordAdminAudit } from './audit-store'
import {
  likePattern,
  loadAccountDirectory,
  loadEffectiveRestrictions,
  normalizePageSize,
  normalizeSearch,
} from './accounts'

const log = createServerLogger({ name: 'admin-operations' })

/**
 * Canonical AI operation monitoring over `execution_operations`, attempts and
 * provider usage. Prompts, generated artifacts and fenced worker identities are
 * never projected. Redrive is limited to idempotent dispatch reconciliation of
 * an unattempted queued operation.
 */

type OperationRow = typeof schema.executionOperations.$inferSelect

function statusOf(value: OperationRow['status']): AdminAiOperationStatus {
  return value === 'cancellation_requested' ? 'cancellation-requested' : value
}

function dbStatusOf(value: AdminAiOperationStatus): OperationRow['status'] {
  return value === 'cancellation-requested' ? 'cancellation_requested' : value
}

function durationSecondsOf(operation: OperationRow): number {
  if (operation.startedAt && operation.completedAt) {
    return Math.max(0, Math.round((operation.completedAt.getTime() - operation.startedAt.getTime()) / 1000))
  }
  return 0
}

function displayIdOf(operationId: string): string {
  return `OP-${operationId.slice(0, 8).toUpperCase()}`
}

function conditionsFor(filter: AdminOperationFilter): SQL[] {
  const search = normalizeSearch(filter.search)
  const conditions: SQL[] = []
  const now = Date.now()
  const periodMs =
    filter.period === 'last-24-hours'
      ? 24 * 60 * 60 * 1000
      : filter.period === 'last-7-days'
        ? 7 * 24 * 60 * 60 * 1000
        : 30 * 24 * 60 * 60 * 1000
  conditions.push(gte(schema.executionOperations.createdAt, new Date(now - periodMs)))
  if (search.length > 0) {
    const pattern = likePattern(search)
    const condition = or(
      sql`${schema.executionOperations.id}::text ilike ${pattern}`,
      ilike(schema.executionOperations.operationType, pattern),
      ilike(schema.accounts.fullName, pattern),
      ilike(schema.user.email, pattern),
    )
    if (condition) conditions.push(condition)
  }
  if (filter.operation) {
    const allowed = (AI_OPERATION_TYPE_VALUES as readonly string[]).includes(filter.operation)
    conditions.push(
      allowed
        ? sql`${schema.executionOperations.operationType} = ${filter.operation}`
        : sql`false`,
    )
  }
  if (filter.status) {
    conditions.push(eq(schema.executionOperations.status, dbStatusOf(filter.status)))
  }
  if (filter.provider) {
    conditions.push(eq(schema.executionOperations.provider, filter.provider.slice(0, 40)))
  }
  return conditions
}

function orderByFor(sort: AdminOperationFilter['sort']) {
  return sort === 'oldest'
    ? [asc(schema.executionOperations.createdAt), asc(schema.executionOperations.id)]
    : [desc(schema.executionOperations.createdAt), desc(schema.executionOperations.id)]
}

async function accountStatusOf(accountId: string): Promise<AdminAccountStatus> {
  const restrictions = await loadEffectiveRestrictions([accountId])
  const restriction = restrictions.get(accountId)
  if (!restriction) return 'active'
  return restriction.kind === 'banned' ? 'banned' : 'suspended'
}

async function usageAccountingOf(operationId: string): Promise<AdminAiOperationRecord['usageAccounting']> {
  const [entry] = await getDatabase()
    .select({ entryType: schema.usageLedger.entryType })
    .from(schema.usageLedger)
    .where(eq(schema.usageLedger.operationId, operationId))
    .limit(1)
  if (!entry) return 'unconfigured'
  return entry.entryType === 'reserved' ? 'requires-review' : 'applied'
}

async function retriedAtOf(operationId: string): Promise<string | null> {
  const [row] = await getDatabase()
    .select({ createdAt: schema.adminAuditEvents.createdAt })
    .from(schema.adminAuditEvents)
    .where(
      and(
        eq(schema.adminAuditEvents.targetId, operationId),
        eq(schema.adminAuditEvents.actionType, 'operation.reconcile'),
      ),
    )
    .orderBy(desc(schema.adminAuditEvents.createdAt))
    .limit(1)
  return row ? row.createdAt.toISOString() : null
}

async function toRecord(operation: OperationRow): Promise<AdminAiOperationRecord> {
  const [usageAccounting, retriedAt] = await Promise.all([
    usageAccountingOf(operation.id),
    retriedAtOf(operation.id),
  ])
  return {
    id: operation.id,
    displayId: displayIdOf(operation.id),
    accountId: operation.accountId,
    operation: operation.operationType,
    provider: operation.provider,
    status: statusOf(operation.status),
    durationSeconds: durationSecondsOf(operation),
    errorCategory: operation.errorCode,
    usageAccounting,
    failureResolved: operation.status !== 'failed',
    retriedAt,
    occurredAt: operation.createdAt.toISOString(),
  }
}

async function metricsFor(conditions: SQL[]): Promise<AdminOperationMetrics> {
  const [row] = await getDatabase()
    .select({
      operations: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${schema.executionOperations.status} = 'succeeded')::int`,
      failed: sql<number>`count(*) filter (where ${schema.executionOperations.status} = 'failed')::int`,
      averageDurationSeconds: sql<number>`coalesce(round(avg(
        extract(epoch from (${schema.executionOperations.completedAt} - ${schema.executionOperations.startedAt}))
      ) filter (where ${schema.executionOperations.startedAt} is not null and ${schema.executionOperations.completedAt} is not null)), 0)::int`,
    })
    .from(schema.executionOperations)
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.executionOperations.accountId))
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(and(...conditions))
  return {
    operations: row?.operations ?? 0,
    completed: row?.completed ?? 0,
    failed: row?.failed ?? 0,
    averageDurationSeconds: row?.averageDurationSeconds ?? 0,
  }
}

export async function listAdminOperationsOperation(
  input: { filter: unknown; cursor: unknown; pageSize: unknown },
  request?: Request,
): Promise<AdminOperationsPage> {
  await requireAdminActor(request)
  const parsedFilter = AdminOperationFilterSchema.safeParse(input.filter)
  const filter = parsedFilter.success ? parsedFilter.data : createDefaultAdminOperationFilter()
  const pageSize = normalizePageSize(input.pageSize)
  const cursor = typeof input.cursor === 'string' ? input.cursor.slice(0, 200) : null
  const offset = Math.min(decodeAdminCursor(cursor), 1_000_000)
  const conditions = conditionsFor(filter)
  const db = getDatabase()

  const rows = await db
    .select({ operation: schema.executionOperations })
    .from(schema.executionOperations)
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.executionOperations.accountId))
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(and(...conditions))
    .orderBy(...orderByFor(filter.sort))
    .limit(pageSize)
    .offset(offset)

  const summaries: AdminOperationSummary[] = rows.map(({ operation }) => ({
    id: operation.id,
    displayId: displayIdOf(operation.id),
    accountId: operation.accountId,
    operation: operation.operationType,
    provider: operation.provider,
    durationSeconds: durationSecondsOf(operation),
    status: statusOf(operation.status),
    occurredAt: operation.createdAt.toISOString(),
  }))

  return {
    rows: summaries,
    previousCursor: offset > 0 ? encodeAdminCursor(Math.max(0, offset - pageSize)) : null,
    nextCursor: rows.length === pageSize ? encodeAdminCursor(offset + pageSize) : null,
    metrics: await metricsFor(conditions),
  }
}

async function loadOperation(operationId: string): Promise<OperationRow | null> {
  if (operationId.length === 0) return null
  const [row] = await getDatabase()
    .select()
    .from(schema.executionOperations)
    .where(eq(schema.executionOperations.id, operationId))
    .limit(1)
  return row ?? null
}

async function acceptanceOf(operation: OperationRow): Promise<AdminOperationDetail['acceptance']> {
  const db = getDatabase()
  const operationId = operation.id
  const checks = await Promise.all([
    db
      .select({ id: schema.prdVersions.id })
      .from(schema.prdVersions)
      .where(eq(schema.prdVersions.operationId, operationId))
      .limit(1),
    db
      .select({ id: schema.acVersions.id })
      .from(schema.acVersions)
      .where(eq(schema.acVersions.operationId, operationId))
      .limit(1),
    db
      .select({ id: schema.designVersions.id })
      .from(schema.designVersions)
      .where(eq(schema.designVersions.operationId, operationId))
      .limit(1),
    db
      .select({ id: schema.taskVersions.id })
      .from(schema.taskVersions)
      .where(eq(schema.taskVersions.operationId, operationId))
      .limit(1),
  ])
  if (checks.some((rows) => rows.length > 0)) return 'accepted'
  const generatesArtifact =
    operation.operationType.startsWith('spec.') ||
    operation.operationType.startsWith('ac.') ||
    operation.operationType.startsWith('design.') ||
    operation.operationType.startsWith('build.')
  if (generatesArtifact && operation.result !== null) return 'not-accepted'
  return 'unknown'
}

export async function getAdminOperationOperation(
  input: { operationId: unknown },
  request?: Request,
): Promise<AdminOperationDetail> {
  await requireAdminActor(request)
  const operationId = typeof input.operationId === 'string' ? input.operationId : ''
  const operation = await loadOperation(operationId)
  if (!operation) throw new AdminReadError('not-found', 'Operation not found.')

  const [directory, accountStatus, attempts, usageRecords, acceptance, record] = await Promise.all([
    loadAccountDirectory([operation.accountId]),
    accountStatusOf(operation.accountId),
    listAttemptsForOperation(operation.id),
    listUsageRecordsForOperation(operation.id),
    acceptanceOf(operation),
    toRecord(operation),
  ])
  const account = directory.get(operation.accountId)

  let inputTokens = 0
  let outputTokens = 0
  let totalTokens = 0
  let reported = 0
  let missing = 0
  let unknown = 0
  for (const row of usageRecords) {
    if (row.usageStatus === 'reported' || row.usageStatus === 'partial') {
      inputTokens += row.inputTokens ?? 0
      outputTokens += row.outputTokens ?? 0
      totalTokens += row.totalTokens ?? 0
    }
    if (row.usageStatus === 'reported') reported += 1
    if (row.usageStatus === 'missing') missing += 1
    if (row.usageStatus === 'unknown') unknown += 1
  }

  return {
    operation: record,
    userDisplayId: account ? account.accountId : null,
    userDisplayName: account ? account.fullName : null,
    accountStatus,
    attempts: attempts.map((attempt) => ({
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      modelId: attempt.modelId,
      usageStatus: attempt.usageStatus,
      inputTokens: attempt.inputTokens,
      outputTokens: attempt.outputTokens,
      totalTokens: attempt.totalTokens,
      errorCode: attempt.errorCode,
      startedAt: attempt.startedAt.toISOString(),
      completedAt: attempt.completedAt ? attempt.completedAt.toISOString() : null,
      durationMs: attempt.durationMs,
    })),
    usage: usageRecords.map((row) => ({
      id: row.id,
      modelId: row.modelId,
      provider: row.provider,
      outcome: row.outcome,
      usageStatus: row.usageStatus,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      totalTokens: row.totalTokens,
      recordedAt: row.recordedAt.toISOString(),
    })),
    providerUsage: {
      recordCount: usageRecords.length,
      reported,
      missing,
      unknown,
      inputTokens,
      outputTokens,
      totalTokens,
    },
    recovery: {
      executionMode: operation.executionMode,
      attemptCount: operation.attemptCount,
      dispatchAttempts: operation.dispatchAttempts,
      recoveryAttempts: operation.recoveryAttempts,
      lastRecoveryAt: operation.lastRecoveryAt ? operation.lastRecoveryAt.toISOString() : null,
      interruptionReason: operation.interruptionReason,
      executionOwned: operation.executionOwner !== null,
      executionGeneration: operation.executionGeneration,
      leaseExpiresAt: operation.leaseExpiresAt ? operation.leaseExpiresAt.toISOString() : null,
      lastHeartbeatAt: operation.lastHeartbeatAt
        ? operation.lastHeartbeatAt.toISOString()
        : null,
    },
    cancellation: {
      requested:
        operation.status === 'cancellation_requested' || operation.status === 'cancelled',
      cancelledAt: operation.cancelledAt ? operation.cancelledAt.toISOString() : null,
    },
    acceptance,
    resultAvailable: operation.result !== null,
  }
}

/**
 * Safe redrive eligibility matrix (enforced below):
 *
 * | State                                   | Redrive |
 * | --------------------------------------- | ------- |
 * | queued, no provider attempt, eligible account/project | allowed (dispatch reconciliation only) |
 * | queued, provider attempt registered      | refused (ambiguous provider execution) |
 * | running / cancellation_requested        | refused (ownership; use cancellation) |
 * | succeeded / failed / cancelled          | refused (terminal; never reset) |
 * | restricted account                      | refused |
 */
export async function retryAdminOperationOperation(
  input: { operationId: unknown },
  request?: Request,
): Promise<AdminOperationDetail> {
  const admin = await requireAdminActor(request)
  const operationId = typeof input.operationId === 'string' ? input.operationId : ''
  const operation = await loadOperation(operationId)
  if (!operation) throw new AdminReadError('not-found', 'Operation not found.')

  try {
    await assertAiOperationAccess(
      {
        accountId: operation.accountId,
        operationType: operation.operationType,
        projectId: operation.projectId,
      },
      { checkCapacity: false },
    )
  } catch (error) {
    if (error instanceof AiOperationError) {
      throw new AdminMutationError(
        error.reason === 'restricted' ? 'forbidden' : 'conflict',
        error.reason === 'restricted'
          ? 'The owning account is restricted; the operation cannot be redriven.'
          : 'The operation is not eligible for redrive.',
      )
    }
    throw error
  }
  if (operation.attemptCount > 0) {
    throw new AdminMutationError(
      'conflict',
      'A provider attempt was already registered. Ambiguous execution is never replayed automatically.',
    )
  }
  if (operation.status !== 'queued') {
    throw new AdminMutationError(
      'conflict',
      'Only a queued operation can be reconciled. Terminal operations are never reset.',
    )
  }

  const outcome = await reconcileQueuedOperationDispatch(operation.id)
  const refreshed = (await loadOperation(operation.id)) ?? operation
  await getDatabase().transaction(async (tx) => {
    await recordAdminAudit(tx, {
      actorAccountId: admin.accountId,
      actorType: 'administrator',
      actionType: 'operation.reconcile',
      targetType: 'execution-operation',
      targetId: operation.id,
      reason: 'Administrative dispatch reconciliation',
      previousState: {
        status: operation.status,
        dispatchAttempts: operation.dispatchAttempts,
        workerJobPresent: operation.workerJobId !== null,
      },
      resultingState: {
        outcome: outcome.status,
        status: refreshed.status,
        dispatchAttempts: refreshed.dispatchAttempts,
      },
      outcome: outcome.status === 'reconciled' ? 'succeeded' : 'requires-review',
    })
  })
  log.info({ operationId: operation.id, outcome: outcome.status }, 'Administrative operation reconciliation')
  return getAdminOperationOperation({ operationId: operation.id }, request)
}

/**
 * Records that an administrator inspected an operation's usage evidence.
 * It never fabricates or overwrites provider measurements.
 */
export async function reviewAdminOperationUsageOperation(
  input: { operationId: unknown },
  request?: Request,
): Promise<AdminOperationDetail> {
  const admin = await requireAdminActor(request)
  const operationId = typeof input.operationId === 'string' ? input.operationId : ''
  const operation = await loadOperation(operationId)
  if (!operation) throw new AdminReadError('not-found', 'Operation not found.')

  const usageRecords = await listUsageRecordsForOperation(operation.id)
  const counts = { reported: 0, partial: 0, missing: 0, unknown: 0 }
  for (const row of usageRecords) counts[row.usageStatus] += 1

  await getDatabase().transaction(async (tx) => {
    await recordAdminAudit(tx, {
      actorAccountId: admin.accountId,
      actorType: 'administrator',
      actionType: 'operation.usage.review',
      targetType: 'execution-operation',
      targetId: operation.id,
      reason: 'Administrative usage review',
      previousState: null,
      resultingState: { usageRecords: usageRecords.length, ...counts },
      outcome: 'succeeded',
    })
  })
  return getAdminOperationOperation({ operationId: operation.id }, request)
}
