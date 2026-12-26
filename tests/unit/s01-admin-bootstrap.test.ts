// @vitest-environment node
/**
 * Administrator bootstrap policy.
 *
 * Verifies that `ADMIN_EMAILS` is a grant policy with exact, verified identity
 * matching, and that it never becomes a second authorization authority.
 */
import { eq, inArray, or } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { requireAdminActor } from '@/server/admin/authorization'
import {
  applyAdminBootstrapForUser,
  bootstrapConfiguredAdministrators,
  parseAdminEmails,
  readAdminBootstrapConfig,
} from '@/server/admin/bootstrap'
import { createP13Actor, setAdministratorFlag, type P13Actor } from './p13-fixtures'

const HAS_DATABASE = !!process.env.DATABASE_URL
const createdActors: P13Actor[] = []

async function newActor(label: string): Promise<P13Actor> {
  const actor = await createP13Actor(label)
  createdActors.push(actor)
  return actor
}

/** Runs a scenario with a temporary ADMIN_EMAILS value, then restores it. */
async function withAdminEmails<T>(value: string | undefined, run: () => Promise<T>): Promise<T> {
  const previous = process.env.ADMIN_EMAILS
  if (value === undefined) {
    delete process.env.ADMIN_EMAILS
  } else {
    process.env.ADMIN_EMAILS = value
  }
  try {
    return await run()
  } finally {
    if (previous === undefined) {
      delete process.env.ADMIN_EMAILS
    } else {
      process.env.ADMIN_EMAILS = previous
    }
  }
}

describe('administrator bootstrap configuration', () => {
  it('normalizes, deduplicates and preserves configured order', () => {
    expect(parseAdminEmails(' Owner@Example.com , ops@example.com ,owner@example.com, ')).toEqual({
      emails: ['owner@example.com', 'ops@example.com'],
      rejected: [],
    })
  })

  it('reports malformed entries instead of accepting a partial policy', () => {
    expect(parseAdminEmails('owner@example.com,not-an-email')).toEqual({
      emails: ['owner@example.com'],
      rejected: ['not-an-email'],
    })
  })

  it('treats an unset or empty value as no bootstrap policy', () => {
    expect(parseAdminEmails(undefined)).toEqual({ emails: [], rejected: [] })
    expect(parseAdminEmails('   ')).toEqual({ emails: [], rejected: [] })
  })

  it('fails closed when the configured value is malformed', () => {
    const config = readAdminBootstrapConfig({ ADMIN_EMAILS: 'owner@example.com, <script>' })
    expect(config.emails).toEqual([])
    expect(config.rejected).toEqual(['<script>'])
  })

  it('accepts a valid comma-separated list through the server env schema', () => {
    expect(readAdminBootstrapConfig({ ADMIN_EMAILS: 'Owner@Example.com,ops@example.com' })).toEqual(
      {
        emails: ['owner@example.com', 'ops@example.com'],
        rejected: [],
      },
    )
  })
})

describe.runIf(HAS_DATABASE)('administrator bootstrap on the real account boundary', () => {
  it('promotes the configured verified account exactly once', async () => {
    const owner = await newActor('bootstrap-owner')

    await withAdminEmails(owner.email.toUpperCase(), async () => {
      const first = await applyAdminBootstrapForUser({ userId: owner.userId, email: owner.email })
      expect(first).toMatchObject({ status: 'granted', accountId: owner.accountId })

      const second = await applyAdminBootstrapForUser({ userId: owner.userId, email: owner.email })
      expect(second?.status).toBe('already-administrator')

      // The promoted account can now use the administrative boundary.
      await expect(requireAdminActor(owner.request)).resolves.toMatchObject({
        accountId: owner.accountId,
      })
    })
  })

  it('never promotes a different account, a domain match, or a display name', async () => {
    const configured = await newActor('bootstrap-configured')
    const other = await newActor('bootstrap-other')

    await withAdminEmails(configured.email, async () => {
      expect(await applyAdminBootstrapForUser({ userId: other.userId, email: other.email })).toBe(
        null,
      )
      expect(
        await applyAdminBootstrapForUser({
          userId: other.userId,
          email: `not-${configured.email}`,
        }),
      ).toBe(null)
    })

    await withAdminEmails(undefined, async () => {
      expect(
        await applyAdminBootstrapForUser({ userId: configured.userId, email: configured.email }),
      ).toBe(null)
    })

    const rows = await getDatabase()
      .select({ accountId: schema.accounts.id, isAdmin: schema.accounts.isAdmin })
      .from(schema.accounts)
      .where(inArray(schema.accounts.id, [configured.accountId, other.accountId]))
    expect(rows.every((row) => row.isAdmin === false)).toBe(true)
  })

  it('never promotes an unverified email address', async () => {
    const actor = await newActor('bootstrap-unverified')
    await getDatabase()
      .update(schema.user)
      .set({ emailVerified: false })
      .where(eq(schema.user.id, actor.userId))

    await withAdminEmails(actor.email, async () => {
      expect(await applyAdminBootstrapForUser({ userId: actor.userId, email: actor.email })).toBe(
        null,
      )
      // The request boundary must also refuse: no promotion, no admin access.
      await expect(requireAdminActor(actor.request)).rejects.toMatchObject({ reason: 'forbidden' })
    })

    const [row] = await getDatabase()
      .select({ isAdmin: schema.accounts.isAdmin })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, actor.accountId))
    expect(row?.isAdmin).toBe(false)
  })

  it('grants every configured address and skips unknown ones', async () => {
    const first = await newActor('bootstrap-batch-a')
    const second = await newActor('bootstrap-batch-b')

    const results = await bootstrapConfiguredAdministrators({
      ADMIN_EMAILS: `${first.email},${second.email},nobody@example.test`,
    })

    expect(results.map((entry) => entry.result.status)).toEqual(['granted', 'granted', 'not-found'])
  })

  it('grants nothing when the configuration is malformed', async () => {
    const actor = await newActor('bootstrap-malformed')

    const results = await bootstrapConfiguredAdministrators({
      ADMIN_EMAILS: `${actor.email},not-an-email`,
    })

    expect(results).toEqual([])
    const [row] = await getDatabase()
      .select({ isAdmin: schema.accounts.isAdmin })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, actor.accountId))
    expect(row?.isAdmin).toBe(false)
  })

  it('does not revoke an administrator when its address leaves the configuration', async () => {
    const actor = await newActor('bootstrap-removed')
    await withAdminEmails(actor.email, async () => {
      expect(
        (await applyAdminBootstrapForUser({ userId: actor.userId, email: actor.email }))?.status,
      ).toBe('granted')
    })

    // Configuration removed: access is retained until an explicit revocation.
    await withAdminEmails(undefined, async () => {
      expect(await applyAdminBootstrapForUser({ userId: actor.userId, email: actor.email })).toBe(
        null,
      )
      await expect(requireAdminActor(actor.request)).resolves.toMatchObject({
        accountId: actor.accountId,
      })
    })

    await setAdministratorFlag(actor.accountId, false)
    await expect(requireAdminActor(actor.request)).rejects.toMatchObject({ reason: 'forbidden' })
  })
})

afterAll(async () => {
  if (createdActors.length === 0) return
  const accountIds = createdActors.map((actor) => actor.accountId)
  // Bootstrap audit rows reference the target account with a restrict policy.
  await getDatabase()
    .delete(schema.adminAuditEvents)
    .where(
      or(
        inArray(schema.adminAuditEvents.actorAccountId, accountIds),
        inArray(schema.adminAuditEvents.targetId, accountIds),
      ),
    )
  const { cleanupP13Actors } = await import('./p13-fixtures')
  await cleanupP13Actors(createdActors)
})
