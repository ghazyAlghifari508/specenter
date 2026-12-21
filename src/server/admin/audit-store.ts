import '@tanstack/react-start/server-only'
import { and, eq } from 'drizzle-orm'
import * as schema from '@/db/schema'
import type { AdminAuditActorType, AdminAuditOutcome } from '@/db/schema/admin'
import type { AdminTransaction } from './privileges'

/**
 * Durable administrative audit evidence.
 *
 * Writes happen inside the caller's transaction so an administrative mutation
 * and its evidence commit or roll back together. The application exposes no
 * update or delete path for these rows.
 */
export interface AdminAuditInput {
  actorAccountId: string | null
  actorType: AdminAuditActorType
  actionType: string
  targetType: string
  targetId: string
  reason?: string | null
  previousState?: Record<string, unknown> | null
  resultingState?: Record<string, unknown> | null
  outcome: AdminAuditOutcome
  idempotencyKey?: string | null
  correlationId?: string
}

export async function recordAdminAudit(
  tx: AdminTransaction,
  input: AdminAuditInput,
): Promise<string> {
  const [row] = await tx
    .insert(schema.adminAuditEvents)
    .values({
      actorAccountId: input.actorAccountId,
      actorType: input.actorType,
      actionType: input.actionType,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason ?? null,
      previousState: input.previousState ?? null,
      resultingState: input.resultingState ?? null,
      outcome: input.outcome,
      idempotencyKey: input.idempotencyKey ?? null,
      correlationId: input.correlationId ?? globalThis.crypto.randomUUID(),
    })
    .returning({ id: schema.adminAuditEvents.id })
  if (!row) {
    throw new Error('Administrative audit record was not written')
  }
  return row.id
}

export async function findAdminAuditByIdempotency(
  tx: AdminTransaction,
  actionType: string,
  idempotencyKey: string,
): Promise<typeof schema.adminAuditEvents.$inferSelect | null> {
  const [row] = await tx
    .select()
    .from(schema.adminAuditEvents)
    .where(
      and(
        eq(schema.adminAuditEvents.actionType, actionType),
        eq(schema.adminAuditEvents.idempotencyKey, idempotencyKey),
      ),
    )
    .limit(1)
  return row ?? null
}
