import '@tanstack/react-start/server-only'
import { and, desc, eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  BanAccountInputSchema,
  RestoreAccountInputSchema,
  SuspendAccountInputSchema,
} from '@/features/admin/domain/admin-schema'
import { requireAdminActor } from './authorization'
import { recordAdminAudit } from './audit-store'
import {
  countUsableAdministrators,
  lockAdministrativePrivileges,
  type AdminTransaction,
} from './privileges'
import { isRestrictionEffective } from '@/server/restrictions'

/**
 * Canonical account-restriction mutations.
 *
 * One active restriction per account is enforced by a partial unique index and
 * by serializing privileged changes on an advisory lock. Every applied action
 * writes its audit record in the same transaction; rejected or idempotent
 * requests write none.
 */

export type AdminRestrictionMutationStatus =
  | 'applied'
  | 'idempotent'
  | 'not-found'
  | 'conflict'
  | 'invalid'
  | 'self-restriction'
  | 'last-administrator'

export interface AdminRestrictionView {
  id: string
  accountId: string
  kind: 'suspended' | 'banned'
  status: 'active' | 'restored' | 'expired' | 'superseded'
  reason: string
  startsAt: string
  endsAt: string | null
  createdAt: string
  closedAt: string | null
  revision: number
}

export interface AdminRestrictionMutationResult {
  status: AdminRestrictionMutationStatus
  restriction: AdminRestrictionView | null
}

type RestrictionRow = typeof schema.accountRestrictions.$inferSelect

function toView(row: RestrictionRow): AdminRestrictionView {
  return {
    id: row.id,
    accountId: row.accountId,
    kind: row.kind,
    status: row.status,
    reason: row.reason,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    revision: row.revision,
  }
}

function safeSummary(row: RestrictionRow): Record<string, unknown> {
  return {
    restrictionId: row.id,
    kind: row.kind,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
  }
}

async function applyRestriction(input: {
  adminAccountId: string
  accountId: string
  kind: 'suspended' | 'banned'
  reason: string
  endsAt: Date | null
  actionType: 'account.restriction.suspend' | 'account.restriction.ban'
}): Promise<AdminRestrictionMutationResult> {
  const db = getDatabase()
  return db.transaction(async (tx: AdminTransaction) => {
    await lockAdministrativePrivileges(tx)

    const [target] = await tx
      .select({
        id: schema.accounts.id,
        isAdmin: schema.accounts.isAdmin,
        deletedAt: schema.accounts.deletedAt,
      })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, input.accountId))
      .limit(1)
      .for('update')
    if (!target || target.deletedAt) {
      return { status: 'not-found', restriction: null }
    }
    if (target.id === input.adminAccountId) {
      return { status: 'self-restriction', restriction: null }
    }
    if (target.isAdmin) {
      const usable = await countUsableAdministrators(tx)
      if (usable <= 1) {
        return { status: 'last-administrator', restriction: null }
      }
    }

    const now = new Date()
    const [existing] = await tx
      .select()
      .from(schema.accountRestrictions)
      .where(
        and(
          eq(schema.accountRestrictions.accountId, input.accountId),
          eq(schema.accountRestrictions.status, 'active'),
        ),
      )
      .limit(1)
      .for('update')

    let previousState: Record<string, unknown> | null = null
    if (existing) {
      if (isRestrictionEffective(existing, now)) {
        const equivalent = existing.kind === input.kind && existing.reason === input.reason
        return {
          status: equivalent ? 'idempotent' : 'conflict',
          restriction: toView(existing),
        }
      }
      // Materialize an already-expired row so the active uniqueness constraint
      // admits the new, legitimate restriction.
      const [expired] = await tx
        .update(schema.accountRestrictions)
        .set({
          status: 'expired',
          closedAt: now,
          closeReason: 'Expired before a new restriction was applied',
          revision: existing.revision + 1,
        })
        .where(
          and(
            eq(schema.accountRestrictions.id, existing.id),
            eq(schema.accountRestrictions.revision, existing.revision),
          ),
        )
        .returning()
      previousState = { restriction: expired ? safeSummary(expired) : null }
    }

    const [inserted] = await tx
      .insert(schema.accountRestrictions)
      .values({
        accountId: input.accountId,
        kind: input.kind,
        status: 'active',
        reason: input.reason,
        startsAt: now,
        endsAt: input.endsAt,
        createdByAccountId: input.adminAccountId,
      })
      .returning()
    if (!inserted) {
      throw new Error('Account restriction was not persisted')
    }

    await recordAdminAudit(tx, {
      actorAccountId: input.adminAccountId,
      actorType: 'administrator',
      actionType: input.actionType,
      targetType: 'account',
      targetId: input.accountId,
      reason: input.reason,
      previousState,
      resultingState: { restriction: safeSummary(inserted) },
      outcome: 'succeeded',
    })
    return { status: 'applied', restriction: toView(inserted) }
  })
}

export async function suspendAccountOperation(
  input: unknown,
  request?: Request,
): Promise<AdminRestrictionMutationResult> {
  const admin = await requireAdminActor(request)
  const parsed = SuspendAccountInputSchema.safeParse(input)
  if (!parsed.success) return { status: 'invalid', restriction: null }
  return applyRestriction({
    adminAccountId: admin.accountId,
    accountId: parsed.data.accountId,
    kind: 'suspended',
    reason: parsed.data.reason,
    endsAt: new Date(Date.now() + parsed.data.durationDays * 24 * 60 * 60 * 1000),
    actionType: 'account.restriction.suspend',
  })
}

export async function banAccountOperation(
  input: unknown,
  request?: Request,
): Promise<AdminRestrictionMutationResult> {
  const admin = await requireAdminActor(request)
  const parsed = BanAccountInputSchema.safeParse(input)
  if (!parsed.success) return { status: 'invalid', restriction: null }
  return applyRestriction({
    adminAccountId: admin.accountId,
    accountId: parsed.data.accountId,
    kind: 'banned',
    reason: parsed.data.reason,
    endsAt: null,
    actionType: 'account.restriction.ban',
  })
}

export async function restoreAccountOperation(
  input: unknown,
  request?: Request,
): Promise<AdminRestrictionMutationResult> {
  const admin = await requireAdminActor(request)
  const parsed = RestoreAccountInputSchema.safeParse(input)
  if (!parsed.success) return { status: 'invalid', restriction: null }

  const db = getDatabase()
  return db.transaction(async (tx: AdminTransaction) => {
    await lockAdministrativePrivileges(tx)
    const [target] = await tx
      .select({ id: schema.accounts.id, deletedAt: schema.accounts.deletedAt })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, parsed.data.accountId))
      .limit(1)
      .for('update')
    if (!target || target.deletedAt) {
      return { status: 'not-found', restriction: null }
    }

    const [active] = await tx
      .select()
      .from(schema.accountRestrictions)
      .where(
        and(
          eq(schema.accountRestrictions.accountId, parsed.data.accountId),
          eq(schema.accountRestrictions.status, 'active'),
        ),
      )
      .limit(1)
      .for('update')

    const now = new Date()
    if (!active) {
      const [latest] = await tx
        .select()
        .from(schema.accountRestrictions)
        .where(eq(schema.accountRestrictions.accountId, parsed.data.accountId))
        .orderBy(desc(schema.accountRestrictions.createdAt))
        .limit(1)
      return {
        status: latest ? 'idempotent' : 'not-found',
        restriction: latest ? toView(latest) : null,
      }
    }

    if (!isRestrictionEffective(active, now)) {
      // Access already resumed by expiry; nothing is rewritten by a restore.
      return {
        status: 'idempotent',
        restriction: toView({ ...active, status: 'expired' }),
      }
    }

    const [updated] = await tx
      .update(schema.accountRestrictions)
      .set({
        status: 'restored',
        closedAt: now,
        closedByAccountId: admin.accountId,
        closeReason: parsed.data.reason,
        revision: active.revision + 1,
      })
      .where(
        and(
          eq(schema.accountRestrictions.id, active.id),
          eq(schema.accountRestrictions.status, 'active'),
          eq(schema.accountRestrictions.revision, active.revision),
        ),
      )
      .returning()
    if (!updated) {
      return { status: 'conflict', restriction: toView(active) }
    }

    await recordAdminAudit(tx, {
      actorAccountId: admin.accountId,
      actorType: 'administrator',
      actionType: 'account.restriction.restore',
      targetType: 'account',
      targetId: parsed.data.accountId,
      reason: parsed.data.reason,
      previousState: { restriction: safeSummary(active) },
      resultingState: { restriction: safeSummary(updated) },
      outcome: 'succeeded',
    })
    return { status: 'applied', restriction: toView(updated) }
  })
}
