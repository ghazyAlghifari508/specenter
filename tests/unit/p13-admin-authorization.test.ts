// @vitest-environment node
/**
 * P13 administrator authorization and provisioning against real PostgreSQL.
 *
 * Verifies the server-authoritative boundary: session, canonical account,
 * current persisted administrator flag, effective restriction, and
 * operator-only provisioning with final-administrator protection.
 */
import { and, eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { AdminAuthorizationError, requireAdminActor } from '@/server/admin/authorization'
import {
  grantAdministrator,
  listAdministrators,
  revokeAdministrator,
} from '@/server/admin/provisioning'
import { countUsableAdministrators } from '@/server/admin/privileges'
import {
  cleanupP13Actors,
  createP13Actor,
  hoursFromNow,
  seedRestriction,
  setAdministratorFlag,
  type P13Actor,
} from './p13-fixtures'

const HAS_DATABASE = !!process.env.DATABASE_URL
const createdActors: P13Actor[] = []

async function newActor(label: string, options: { isAdmin?: boolean } = {}): Promise<P13Actor> {
  const actor = await createP13Actor(label, options)
  createdActors.push(actor)
  return actor
}

async function authorizationReason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
    return 'allowed'
  } catch (error) {
    return error instanceof AdminAuthorizationError ? error.reason : 'unexpected-error'
  }
}

function unauthenticatedRequest(): Request {
  return new Request('http://localhost:3000/admin')
}

describe.runIf(HAS_DATABASE)('P13 administrator authorization', () => {
  it('rejects unauthenticated requests', async () => {
    expect(await authorizationReason(requireAdminActor(unauthenticatedRequest()))).toBe(
      'unauthenticated',
    )
  })

  it('rejects an ordinary account', async () => {
    const actor = await newActor('auth-ordinary')
    expect(await authorizationReason(requireAdminActor(actor.request))).toBe('forbidden')
  })

  it('allows a canonical administrator', async () => {
    const actor = await newActor('auth-admin', { isAdmin: true })
    const resolved = await requireAdminActor(actor.request)
    expect(resolved.accountId).toBe(actor.accountId)
    expect(resolved.userId).toBe(actor.userId)
  })

  it('ignores a browser-supplied administrator identity', async () => {
    const admin = await newActor('auth-forge-admin', { isAdmin: true })
    const ordinary = await newActor('auth-forge-ordinary')
    const forged = new Request(
      `http://localhost:3000/admin?adminAccountId=${admin.accountId}&isAdmin=true`,
      { headers: ordinary.request.headers },
    )
    expect(await authorizationReason(requireAdminActor(forged))).toBe('forbidden')
  })

  it('respects administrator privilege revocation on the next request', async () => {
    const actor = await newActor('auth-revoked', { isAdmin: true })
    await expect(requireAdminActor(actor.request)).resolves.toMatchObject({
      accountId: actor.accountId,
    })

    await setAdministratorFlag(actor.accountId, false)
    expect(await authorizationReason(requireAdminActor(actor.request))).toBe('forbidden')
  })

  it('rejects an administrator with an effective restriction', async () => {
    const actor = await newActor('auth-restricted-admin', { isAdmin: true })
    await seedRestriction({
      accountId: actor.accountId,
      kind: 'suspended',
      endsAt: hoursFromNow(24),
    })
    expect(await authorizationReason(requireAdminActor(actor.request))).toBe('restricted')
  })

  it('does not treat an expired suspension as active', async () => {
    const actor = await newActor('auth-expired-admin', { isAdmin: true })
    await seedRestriction({
      accountId: actor.accountId,
      kind: 'suspended',
      startsAt: hoursFromNow(-48),
      endsAt: hoursFromNow(-24),
    })
    await expect(requireAdminActor(actor.request)).resolves.toMatchObject({
      accountId: actor.accountId,
    })
  })

  it('rejects a banned administrator until restoration', async () => {
    const actor = await newActor('auth-banned-admin', { isAdmin: true })
    await seedRestriction({ accountId: actor.accountId, kind: 'banned' })
    expect(await authorizationReason(requireAdminActor(actor.request))).toBe('restricted')
  })
})

describe.runIf(HAS_DATABASE)('P13 administrator provisioning', () => {
  it('grants idempotently and records one audit event', async () => {
    const actor = await newActor('prov-grant')
    const first = await grantAdministrator({ email: actor.email, reason: 'Operator grant' })
    expect(first).toEqual({ status: 'granted', accountId: actor.accountId })

    const second = await grantAdministrator({ email: actor.email, reason: 'Operator grant' })
    expect(second.status).toBe('already-administrator')

    const events = await getDatabase()
      .select({ id: schema.adminAuditEvents.id })
      .from(schema.adminAuditEvents)
      .where(
        and(
          eq(schema.adminAuditEvents.actionType, 'admin.provision.grant'),
          eq(schema.adminAuditEvents.targetId, actor.accountId),
        ),
      )
    expect(events).toHaveLength(1)
  })

  it('rejects unknown accounts and invalid input', async () => {
    expect(
      (await grantAdministrator({ email: 'not-an-email', reason: 'Valid reason' })).status,
    ).toBe('invalid-input')
    expect((await grantAdministrator({ email: 'nobody@example.test', reason: 'x' })).status).toBe(
      'invalid-input',
    )
    expect(
      (await grantAdministrator({ email: 'nobody@example.test', reason: 'No such account' }))
        .status,
    ).toBe('not-found')
  })

  it('revokes a non-final administrator and records audit evidence', async () => {
    const actor = await newActor('prov-revoke', { isAdmin: true })
    // A second usable administrator makes the target non-final.
    const backup = await newActor('prov-revoke-backup', { isAdmin: true })

    const result = await revokeAdministrator({ email: actor.email, reason: 'Operator revoke' })
    expect(result.status).toBe('revoked')

    const [row] = await getDatabase()
      .select({ isAdmin: schema.accounts.isAdmin })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, actor.accountId))
    expect(row?.isAdmin).toBe(false)

    const events = await getDatabase()
      .select({ id: schema.adminAuditEvents.id })
      .from(schema.adminAuditEvents)
      .where(
        and(
          eq(schema.adminAuditEvents.actionType, 'admin.provision.revoke'),
          eq(schema.adminAuditEvents.targetId, actor.accountId),
        ),
      )
    expect(events).toHaveLength(1)
    // Release the backup so later tests in this file see controlled admin counts.
    await setAdministratorFlag(backup.accountId, false)
  })

  it('protects the final usable administrator', async () => {
    const actor = await newActor('prov-final', { isAdmin: true })
    // Neutralize every other administrator so the scenario really is the final
    // usable administrator. Non-test-owned administrators (a real deployment
    // operator) are restored afterwards; the scenario must not depend on the
    // machine's ambient administrator set.
    const otherAdmins = await getDatabase()
      .select({ accountId: schema.accounts.id })
      .from(schema.accounts)
      .where(eq(schema.accounts.isAdmin, true))
    const neutralized = otherAdmins
      .map((row) => row.accountId)
      .filter((accountId) => accountId !== actor.accountId)
    for (const accountId of neutralized) {
      await setAdministratorFlag(accountId, false)
    }

    try {
      const usable = await getDatabase().transaction((tx) => countUsableAdministrators(tx))
      // The assertion is explicit: with more usable admins present the scenario
      // is not the final-administrator case, so it fails loudly instead of passing.
      expect(usable).toBe(1)

      const result = await revokeAdministrator({ email: actor.email, reason: 'Remove last admin' })
      expect(result.status).toBe('last-administrator')
    } finally {
      for (const accountId of neutralized) {
        await setAdministratorFlag(accountId, true)
      }
    }
  })

  it('lists administrators without exposing credentials', async () => {
    const actor = await newActor('prov-list', { isAdmin: true })
    const entries = await listAdministrators()
    const entry = entries.find((candidate) => candidate.accountId === actor.accountId)
    expect(entry).toBeDefined()
    expect(entry?.restricted).toBe(false)
    expect(Object.keys(entry ?? {}).sort()).toEqual(
      ['accountId', 'createdAt', 'email', 'fullName', 'restricted'].sort(),
    )
  })
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP13Actors(createdActors)
  }
})
