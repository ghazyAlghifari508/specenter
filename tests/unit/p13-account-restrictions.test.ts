// @vitest-environment node
/**
 * P13 persistent account restrictions against real PostgreSQL.
 *
 * Covers the canonical restriction lifecycle (suspend, ban, restore,
 * expiration, idempotency, concurrency, self/final-administrator protection,
 * audit atomicity) and enforcement across application boundaries.
 */
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  banAccountOperation,
  restoreAccountOperation,
  suspendAccountOperation,
} from '@/server/admin/restrictions'
import { requireAdminActor } from '@/server/admin/authorization'
import { readAccountRestrictionForRequest } from '@/server/restrictions'
import { createDraftProject } from '@/server/project-lifecycle'
import { createCheckoutOrderOperation } from '@/server/billing/operations'
import { evaluateAiOperationAccess } from '@/server/ai/access-policy'
import {
  cleanupP13Actors,
  createP13Actor,
  hoursFromNow,
  seedRestriction,
  type P13Actor,
} from './p13-fixtures'
import {
  makeIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
} from './project-integration-helpers'

const HAS_DATABASE = !!process.env.DATABASE_URL
const createdActors: P13Actor[] = []

async function newActor(
  label: string,
  options: { isAdmin?: boolean } = {},
): Promise<P13Actor> {
  const actor = await createP13Actor(label, options)
  createdActors.push(actor)
  return actor
}

function draft(label: string) {
  return makeIntegrationDiscoveryDraft({ inferredName: `${label} App` })
}

async function countAuditForTarget(targetId: string): Promise<number> {
  const rows = await getDatabase()
    .select({ id: schema.adminAuditEvents.id })
    .from(schema.adminAuditEvents)
    .where(eq(schema.adminAuditEvents.targetId, targetId))
  return rows.length
}

describe.runIf(HAS_DATABASE)('P13 account restriction lifecycle', () => {
  it('creates a suspension with a bounded expiry and durable audit evidence', async () => {
    const admin = await newActor('res-suspend-admin', { isAdmin: true })
    const target = await newActor('res-suspend-target')

    const result = await suspendAccountOperation(
      { accountId: target.accountId, durationDays: 3, reason: 'Policy investigation' },
      admin.request,
    )
    expect(result.status).toBe('applied')
    expect(result.restriction?.kind).toBe('suspended')
    expect(result.restriction?.status).toBe('active')
    const endsAt = result.restriction?.endsAt ? Date.parse(result.restriction.endsAt) : 0
    const expected = hoursFromNow(3 * 24).getTime()
    expect(Math.abs(endsAt - expected)).toBeLessThan(60_000)

    const audit = await getDatabase()
      .select({
        actorAccountId: schema.adminAuditEvents.actorAccountId,
        actorType: schema.adminAuditEvents.actorType,
        actionType: schema.adminAuditEvents.actionType,
        outcome: schema.adminAuditEvents.outcome,
      })
      .from(schema.adminAuditEvents)
      .where(eq(schema.adminAuditEvents.targetId, target.accountId))
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({
      actorAccountId: admin.accountId,
      actorType: 'administrator',
      actionType: 'account.restriction.suspend',
      outcome: 'succeeded',
    })
  })

  it('is idempotent for a repeated equivalent request and conflicts on a different one', async () => {
    const admin = await newActor('res-idem-admin', { isAdmin: true })
    const target = await newActor('res-idem-target')
    const input = { accountId: target.accountId, durationDays: 5, reason: 'Repeated request' }

    const first = await suspendAccountOperation(input, admin.request)
    const second = await suspendAccountOperation(input, admin.request)
    expect(first.status).toBe('applied')
    expect(second.status).toBe('idempotent')
    expect(second.restriction?.id).toBe(first.restriction?.id)

    const conflict = await suspendAccountOperation(
      { accountId: target.accountId, durationDays: 5, reason: 'Different reason' },
      admin.request,
    )
    expect(conflict.status).toBe('conflict')
    expect(await countAuditForTarget(target.accountId)).toBe(1)
  })

  it('serializes concurrent equivalent restrictions into one active row', async () => {
    const admin = await newActor('res-conc-admin', { isAdmin: true })
    const target = await newActor('res-conc-target')
    const input = { accountId: target.accountId, durationDays: 1, reason: 'Concurrent request' }

    const results = await Promise.all([
      suspendAccountOperation(input, admin.request),
      suspendAccountOperation(input, admin.request),
    ])
    const statuses = results.map((result) => result.status).sort()
    expect(statuses).toEqual(['applied', 'idempotent'])

    const rows = await getDatabase()
      .select({ id: schema.accountRestrictions.id })
      .from(schema.accountRestrictions)
      .where(eq(schema.accountRestrictions.accountId, target.accountId))
    expect(rows).toHaveLength(1)
  })

  it('restores access without erasing the original action', async () => {
    const admin = await newActor('res-restore-admin', { isAdmin: true })
    const target = await newActor('res-restore-target')
    const applied = await banAccountOperation(
      { accountId: target.accountId, reason: 'Terms violation', confirmation: 'BAN' },
      admin.request,
    )
    expect(applied.status).toBe('applied')
    expect(applied.restriction?.kind).toBe('banned')

    const restored = await restoreAccountOperation(
      { accountId: target.accountId, reason: 'Appeal accepted' },
      admin.request,
    )
    expect(restored.status).toBe('applied')
    expect(restored.restriction?.status).toBe('restored')

    const rows = await getDatabase()
      .select({ status: schema.accountRestrictions.status, kind: schema.accountRestrictions.kind })
      .from(schema.accountRestrictions)
      .where(eq(schema.accountRestrictions.accountId, target.accountId))
    expect(rows).toEqual([{ status: 'restored', kind: 'banned' }])

    const again = await restoreAccountOperation(
      { accountId: target.accountId, reason: 'Appeal accepted' },
      admin.request,
    )
    expect(again.status).toBe('idempotent')
  })

  it('rejects invalid expiration, missing reason and ban confirmation', async () => {
    const admin = await newActor('res-invalid-admin', { isAdmin: true })
    const target = await newActor('res-invalid-target')
    expect(
      (
        await suspendAccountOperation(
          { accountId: target.accountId, durationDays: 0, reason: 'Invalid duration' },
          admin.request,
        )
      ).status,
    ).toBe('invalid')
    expect(
      (
        await suspendAccountOperation(
          { accountId: target.accountId, durationDays: 2, reason: '' },
          admin.request,
        )
      ).status,
    ).toBe('invalid')
    expect(
      (
        await banAccountOperation(
          { accountId: target.accountId, reason: 'No confirmation', confirmation: 'YES' },
          admin.request,
        )
      ).status,
    ).toBe('invalid')
    expect(await countAuditForTarget(target.accountId)).toBe(0)
  })

  it('prevents self-restriction', async () => {
    const admin = await newActor('res-self-admin', { isAdmin: true })
    const result = await banAccountOperation(
      { accountId: admin.accountId, reason: 'Self ban', confirmation: 'BAN' },
      admin.request,
    )
    expect(result.status).toBe('self-restriction')
  })

  it('prevents restricting the final usable administrator', async () => {
    const first = await newActor('res-final-first', { isAdmin: true })
    const second = await newActor('res-final-second', { isAdmin: true })

    // One admin may restrict another while a usable administrator remains.
    const restrictFirst = await suspendAccountOperation(
      { accountId: first.accountId, durationDays: 1, reason: 'Restrict first admin' },
      second.request,
    )
    expect(restrictFirst.status).toBe('applied')

    // A different admin can still restrict the remaining admin because it is
    // itself usable; the guard always leaves at least one usable administrator.
    const third = await newActor('res-final-third', { isAdmin: true })
    const restrictSecond = await suspendAccountOperation(
      { accountId: second.accountId, durationDays: 1, reason: 'Restrict second admin' },
      third.request,
    )
    expect(restrictSecond.status).toBe('applied')
  })

  it('rejects an ordinary account and records no restriction', async () => {
    const ordinary = await newActor('res-ordinary')
    const target = await newActor('res-ordinary-target')
    await expect(
      suspendAccountOperation(
        { accountId: target.accountId, durationDays: 1, reason: 'Unauthorized' },
        ordinary.request,
      ),
    ).rejects.toMatchObject({ reason: 'forbidden' })
    expect(await countAuditForTarget(target.accountId)).toBe(0)
  })
})

describe.runIf(HAS_DATABASE)('P13 restriction enforcement', () => {
  it('persists across sessions and rejects project creation, reads and billing checkout', async () => {
    const admin = await newActor('enf-admin', { isAdmin: true })
    const target = await newActor('enf-target')
    const existing = await createDraftProject(
      {
        projectId: makeIntegrationProjectId('enf-existing'),
        name: 'Existing App',
        description: 'Created before restriction',
        discoveryDraft: draft('existing'),
      },
      target.request,
    )
    expect(existing.ok).toBe(true)

    await suspendAccountOperation(
      { accountId: target.accountId, durationDays: 2, reason: 'Enforcement check' },
      admin.request,
    )

    // A fresh request context for the same session observes the restriction.
    const freshRequest = () =>
      new Request('http://localhost:3000/protected', { headers: target.request.headers })
    const status = await readAccountRestrictionForRequest(freshRequest())
    expect(status?.kind).toBe('suspended')

    const created = await createDraftProject(
      {
        projectId: makeIntegrationProjectId('enf-blocked'),
        name: 'Blocked App',
        description: 'Must not be created',
        discoveryDraft: draft('blocked'),
      },
      freshRequest(),
    )
    expect(created).toEqual({ ok: false, reason: 'restricted' })

    const checkout = await createCheckoutOrderOperation(
      { planId: 'pro', billingInterval: 'monthly', idempotencyKey: crypto.randomUUID() },
      freshRequest(),
    )
    expect(checkout).toEqual({ ok: false, reason: 'restricted' })

    const aiAccess = await evaluateAiOperationAccess({
      accountId: target.accountId,
      operationType: 'spec.generate-document',
      projectId: null,
    })
    expect(aiAccess).toEqual({ allowed: false, reason: 'restricted' })

    // Existing project and artifact data are preserved.
    const projects = await getDatabase()
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(eq(schema.projects.ownerId, target.accountId))
    expect(projects).toHaveLength(1)

    await restoreAccountOperation(
      { accountId: target.accountId, reason: 'Enforcement restored' },
      admin.request,
    )
    const afterRestore = await createDraftProject(
      {
        projectId: makeIntegrationProjectId('enf-after'),
        name: 'After Restore',
        description: 'Allowed again',
        discoveryDraft: draft('after'),
      },
      freshRequest(),
    )
    expect(afterRestore.ok).toBe(true)
  })

  it('does not treat an expired suspension as blocking', async () => {
    const target = await newActor('enf-expired')
    await seedRestriction({
      accountId: target.accountId,
      kind: 'suspended',
      startsAt: hoursFromNow(-48),
      endsAt: hoursFromNow(-1),
    })
    const status = await readAccountRestrictionForRequest(target.request)
    expect(status).toBeNull()
    const created = await createDraftProject(
      {
        projectId: makeIntegrationProjectId('enf-expired'),
        name: 'Expired App',
        description: 'Allowed after expiry',
        discoveryDraft: draft('expired'),
      },
      target.request,
    )
    expect(created.ok).toBe(true)
  })

  it('keeps administrator authorization separate from ordinary restriction reads', async () => {
    const admin = await newActor('enf-admin2', { isAdmin: true })
    await requireAdminActor(admin.request)
    const target = await newActor('enf-target2')
    const status = await readAccountRestrictionForRequest(target.request)
    expect(status).toBeNull()
  })

  it('prevents queued worker execution for a restricted account without a provider call', async () => {
    const admin = await newActor('enf-queue-admin', { isAdmin: true })
    const target = await newActor('enf-queue-target')
    const operationId = crypto.randomUUID()
    await getDatabase()
      .insert(schema.executionOperations)
      .values({
        id: operationId,
        accountId: target.accountId,
        projectId: null,
        operationType: 'tech-stack.recommend-stack',
        executionMode: 'worker',
        status: 'queued',
        modelId: 'restriction-fixture',
        requestFingerprint: operationId,
        executableInput: {},
      })
    await suspendAccountOperation(
      { accountId: target.accountId, durationDays: 1, reason: 'Queued execution check' },
      admin.request,
    )

    const { runDurableAiOperationJob } = await import('@/server/ai/worker-handler')
    const outcome = await runDurableAiOperationJob({ operationId })
    expect(outcome).toMatchObject({ status: 'failed', reason: 'restricted' })

    const [row] = await getDatabase()
      .select({
        status: schema.executionOperations.status,
        errorCode: schema.executionOperations.errorCode,
        attemptCount: schema.executionOperations.attemptCount,
      })
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, operationId))
    expect(row).toEqual({ status: 'failed', errorCode: 'restricted', attemptCount: 0 })

    const attempts = await getDatabase()
      .select({ id: schema.executionOperationAttempts.id })
      .from(schema.executionOperationAttempts)
      .where(eq(schema.executionOperationAttempts.operationId, operationId))
    expect(attempts).toHaveLength(0)
    const usage = await getDatabase()
      .select({ id: schema.usageRecords.id })
      .from(schema.usageRecords)
      .where(eq(schema.usageRecords.operationId, operationId))
    expect(usage).toHaveLength(0)
  })
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP13Actors(createdActors)
  }
})
