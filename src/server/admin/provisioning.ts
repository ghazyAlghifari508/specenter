import '@tanstack/react-start/server-only'
import { eq, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { createServerLogger } from '@/server/logger'
import {
  countUsableAdministrators,
  hasEffectiveRestriction,
  lockAdministrativePrivileges,
  type AdminTransaction,
} from '@/server/admin/privileges'

const log = createServerLogger({ name: 'admin-provisioning' })

/**
 * Operator-only administrator provisioning.
 *
 * Exposed through the trusted CLI (`pnpm admin ...`), never through the public
 * browser API. The target is resolved by its existing Better Auth email, the
 * only attribute changed is `accounts.is_admin`, and every actual change
 * records durable audit evidence attributed to a trusted operator.
 */

export type ProvisioningStatus =
  | 'granted'
  | 'already-administrator'
  | 'revoked'
  | 'not-administrator'
  | 'last-administrator'
  | 'not-found'
  | 'invalid-input'

export interface ProvisioningResult {
  status: ProvisioningStatus
  accountId: string | null
}

export interface AdministratorEntry {
  accountId: string
  email: string
  fullName: string
  createdAt: Date
  restricted: boolean
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeReason(reason: string): string | null {
  const trimmed = reason.trim()
  return trimmed.length >= 3 && trimmed.length <= 200 ? trimmed : null
}

function normalizeEmail(email: string): string | null {
  const trimmed = email.trim()
  return EMAIL_PATTERN.test(trimmed) ? trimmed : null
}

async function writeProvisioningAudit(
  tx: AdminTransaction,
  input: {
    actionType: 'admin.provision.grant' | 'admin.provision.revoke'
    targetAccountId: string
    reason: string
    resultingState: Record<string, unknown>
  },
): Promise<void> {
  await tx.insert(schema.adminAuditEvents).values({
    actorAccountId: null,
    actorType: 'operator',
    actionType: input.actionType,
    targetType: 'account',
    targetId: input.targetAccountId,
    reason: input.reason,
    previousState: { isAdmin: input.actionType === 'admin.provision.revoke' },
    resultingState: input.resultingState,
    outcome: 'succeeded',
    correlationId: globalThis.crypto.randomUUID(),
  })
}

export async function grantAdministrator(input: {
  email: string
  reason: string
}): Promise<ProvisioningResult> {
  const email = normalizeEmail(input.email)
  const reason = normalizeReason(input.reason)
  if (!email || !reason) return { status: 'invalid-input', accountId: null }

  const db = getDatabase()
  const result = await db.transaction(async (tx) => {
    await lockAdministrativePrivileges(tx)
    const [target] = await tx
      .select({
        accountId: schema.accounts.id,
        isAdmin: schema.accounts.isAdmin,
        deletedAt: schema.accounts.deletedAt,
      })
      .from(schema.accounts)
      .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
      .where(sql`lower(${schema.user.email}) = lower(${email})`)
      .for('update', { of: schema.accounts })

    if (!target || target.deletedAt) return { status: 'not-found' as const, accountId: null }
    if (target.isAdmin) {
      return { status: 'already-administrator' as const, accountId: target.accountId }
    }

    await tx
      .update(schema.accounts)
      .set({ isAdmin: true, updatedAt: new Date() })
      .where(eq(schema.accounts.id, target.accountId))
    await writeProvisioningAudit(tx, {
      actionType: 'admin.provision.grant',
      targetAccountId: target.accountId,
      reason,
      resultingState: { isAdmin: true },
    })
    return { status: 'granted' as const, accountId: target.accountId }
  })

  log.info({ status: result.status, accountId: result.accountId }, 'Administrator grant processed')
  return result
}

export async function revokeAdministrator(input: {
  email: string
  reason: string
}): Promise<ProvisioningResult> {
  const email = normalizeEmail(input.email)
  const reason = normalizeReason(input.reason)
  if (!email || !reason) return { status: 'invalid-input', accountId: null }

  const db = getDatabase()
  const result = await db.transaction(async (tx) => {
    await lockAdministrativePrivileges(tx)
    const [target] = await tx
      .select({
        accountId: schema.accounts.id,
        isAdmin: schema.accounts.isAdmin,
        deletedAt: schema.accounts.deletedAt,
      })
      .from(schema.accounts)
      .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
      .where(sql`lower(${schema.user.email}) = lower(${email})`)
      .for('update', { of: schema.accounts })

    if (!target || target.deletedAt) return { status: 'not-found' as const, accountId: null }
    if (!target.isAdmin) {
      return { status: 'not-administrator' as const, accountId: target.accountId }
    }

    const usable = await countUsableAdministrators(tx)
    const targetRestricted = await hasEffectiveRestriction(tx, target.accountId)
    if (!targetRestricted && usable <= 1) {
      return { status: 'last-administrator' as const, accountId: target.accountId }
    }

    await tx
      .update(schema.accounts)
      .set({ isAdmin: false, updatedAt: new Date() })
      .where(eq(schema.accounts.id, target.accountId))
    await writeProvisioningAudit(tx, {
      actionType: 'admin.provision.revoke',
      targetAccountId: target.accountId,
      reason,
      resultingState: { isAdmin: false },
    })
    return { status: 'revoked' as const, accountId: target.accountId }
  })

  log.info({ status: result.status, accountId: result.accountId }, 'Administrator revoke processed')
  return result
}

export async function listAdministrators(): Promise<AdministratorEntry[]> {
  const db = getDatabase()
  const rows = await db
    .select({
      accountId: schema.accounts.id,
      email: schema.user.email,
      fullName: schema.accounts.fullName,
      createdAt: schema.accounts.createdAt,
    })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(eq(schema.accounts.isAdmin, true))
    .orderBy(schema.accounts.createdAt)

  const restrictions = await db
    .select({
      accountId: schema.accountRestrictions.accountId,
      endsAt: schema.accountRestrictions.endsAt,
    })
    .from(schema.accountRestrictions)
    .where(eq(schema.accountRestrictions.status, 'active'))
  const now = Date.now()
  const restrictedIds = new Set(
    restrictions
      .filter((row) => row.endsAt === null || row.endsAt.getTime() > now)
      .map((row) => row.accountId),
  )

  return rows.map((row) => ({
    accountId: row.accountId,
    email: row.email,
    fullName: row.fullName,
    createdAt: row.createdAt,
    restricted: restrictedIds.has(row.accountId),
  }))
}
