import '@tanstack/react-start/server-only'
import { sql } from 'drizzle-orm'
import type { SpecenterDatabase } from '@/db'

/**
 * Shared primitives for privileged administrative changes (administrator
 * provisioning and account restrictions).
 *
 * All privileged mutations serialize on one transaction-scoped advisory lock
 * before locking target rows. That keeps the lock order identical everywhere
 * and makes the "final usable administrator" check race-free without locking
 * every administrator row.
 */

export const ADMIN_PRIVILEGE_LOCK_KEY = 'specenter:admin:privilege'

export type AdminTransaction = Parameters<Parameters<SpecenterDatabase['transaction']>[0]>[0]

export async function lockAdministrativePrivileges(tx: AdminTransaction): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ADMIN_PRIVILEGE_LOCK_KEY}))`)
}

/**
 * Whether an account has an effective restriction right now. Must be called
 * inside the privileged transaction for a consistent final-admin decision.
 */
export async function hasEffectiveRestriction(
  tx: AdminTransaction,
  accountId: string,
): Promise<boolean> {
  const rows = await tx.execute<{ present: number }>(sql`
    select 1 as present
    from account_restrictions
    where account_id = ${accountId}
      and status = 'active'
      and (ends_at is null or ends_at > now())
    limit 1
  `)
  return rows.rows.length > 0
}

/**
 * Administrators who can actually use administrative access now: flagged,
 * not soft-deleted, and without an effective restriction. Must be called
 * inside the privileged transaction.
 */
export async function countUsableAdministrators(tx: AdminTransaction): Promise<number> {
  const rows = await tx.execute<{ count: string }>(sql`
    select count(*)::text as count
    from accounts a
    where a.is_admin = true
      and a.deleted_at is null
      and not exists (
        select 1
        from account_restrictions r
        where r.account_id = a.id
          and r.status = 'active'
          and (r.ends_at is null or r.ends_at > now())
      )
  `)
  const first = rows.rows[0]
  return first ? Number(first.count) : 0
}
