import '@tanstack/react-start/server-only'
import { createHash } from 'node:crypto'
import { and, count, desc, eq, inArray } from 'drizzle-orm'
import { getDatabase } from '@/db'
import { executionOperations } from '@/db/schema'
import type { AiOperationStatus, AiOperationType } from '@/schemas/ai'

const REUSABLE_STATUSES: readonly AiOperationStatus[] = [
  'queued',
  'running',
  'cancellation_requested',
  'succeeded',
]
const TERMINAL_RETRYABLE_STATUSES: readonly AiOperationStatus[] = ['failed', 'cancelled']

/**
 * Formats a digest as a deterministic RFC 4122-shaped UUID so repeated
 * registrations for the same source fingerprint converge on one operation row.
 */
export function deterministicOperationId(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex')
  const variant = ((Number.parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16)
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `${variant}${hex.slice(18, 20)}`,
    hex.slice(20, 32),
  ].join('-')
}

/**
 * Resolves the canonical operation id for one source fingerprint:
 * - an active or succeeded operation is reused (recovery / awaiting acceptance);
 * - otherwise a deterministic id derived from the terminal retry epoch starts
 *   exactly one new execution, even when several tabs or retries race.
 */
export async function resolveIdempotentOperationId(input: {
  accountId: string
  projectId: string
  operationType: AiOperationType
  requestFingerprint: string
}): Promise<string> {
  const db = getDatabase()
  const scope = and(
    eq(executionOperations.accountId, input.accountId),
    eq(executionOperations.projectId, input.projectId),
    eq(executionOperations.operationType, input.operationType),
    eq(executionOperations.requestFingerprint, input.requestFingerprint),
  )
  const [latest] = await db
    .select({ id: executionOperations.id, status: executionOperations.status })
    .from(executionOperations)
    .where(scope)
    .orderBy(desc(executionOperations.createdAt))
    .limit(1)
  if (latest && REUSABLE_STATUSES.includes(latest.status)) {
    return latest.id
  }
  const [terminal] = await db
    .select({ value: count() })
    .from(executionOperations)
    .where(and(scope, inArray(executionOperations.status, [...TERMINAL_RETRYABLE_STATUSES])))
  const epoch = terminal?.value ?? 0
  return deterministicOperationId(
    `${input.projectId}:${input.operationType}:${input.requestFingerprint}:${epoch}`,
  )
}

export interface FingerprintOperationSummary {
  id: string
  status: AiOperationStatus
  result: unknown
}

/** Most recent operation for one exact source fingerprint (recovery lookup). */
export async function findLatestOperationForFingerprint(input: {
  accountId: string
  projectId: string
  operationType: AiOperationType
  requestFingerprint: string
}): Promise<FingerprintOperationSummary | null> {
  const [latest] = await getDatabase()
    .select({
      id: executionOperations.id,
      status: executionOperations.status,
      result: executionOperations.result,
    })
    .from(executionOperations)
    .where(
      and(
        eq(executionOperations.accountId, input.accountId),
        eq(executionOperations.projectId, input.projectId),
        eq(executionOperations.operationType, input.operationType),
        eq(executionOperations.requestFingerprint, input.requestFingerprint),
      ),
    )
    .orderBy(desc(executionOperations.createdAt))
    .limit(1)
  return latest ?? null
}
