// @vitest-environment node
/**
 * P12 entitlement resolution and atomic project-limit enforcement against
 * real PostgreSQL. Skips when DATABASE_URL is unavailable.
 */
import { afterAll, describe, expect, it } from 'vitest'
import {
  makeIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { activePeriod, cleanupP12Actors, createP12Actor, seedSubscription } from './p12-fixtures'
import { createDraftProject, getProject } from '@/server/project-lifecycle'
import { PROJECT_COUNTING_POLICY, resolveAccountEntitlements } from '@/server/billing/entitlements'

const HAS_DATABASE = !!process.env.DATABASE_URL
const createdActors: ProjectIntegrationActor[] = []

async function newActor(label: string): Promise<ProjectIntegrationActor> {
  const actor = await createP12Actor(label)
  createdActors.push(actor)
  return actor
}

function draft(label: string) {
  return makeIntegrationDiscoveryDraft({ inferredName: `${label} App` })
}

async function createProject(actor: ProjectIntegrationActor, label: string) {
  return createDraftProject(
    {
      projectId: makeIntegrationProjectId(label),
      name: `${label} App`,
      description: 'P12 limit verification project',
      discoveryDraft: draft(label),
    },
    actor.request,
  )
}

describe.runIf(HAS_DATABASE)('P12 entitlements and project limits', () => {
  it('resolves the confirmed plan entitlements from canonical subscriptions', async () => {
    const free = await newActor('ent-free')
    const freeEntitlements = await resolveAccountEntitlements(free.accountId)
    expect(freeEntitlements.planId).toBe('free')
    expect(freeEntitlements.projectLimit).toBe(1)
    expect(freeEntitlements.features.implementationAgent).toBe(false)
    expect(freeEntitlements.commercialPolicy).toBe('unconfigured')

    const starter = await newActor('ent-starter')
    const period = activePeriod()
    await seedSubscription({
      accountId: starter.accountId,
      planId: 'starter',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    const starterEntitlements = await resolveAccountEntitlements(starter.accountId)
    expect(starterEntitlements.planId).toBe('starter')
    expect(starterEntitlements.projectLimit).toBe(3)
    expect(starterEntitlements.features.implementationAgent).toBe(false)

    const pro = await newActor('ent-pro')
    await seedSubscription({
      accountId: pro.accountId,
      planId: 'pro',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    const proEntitlements = await resolveAccountEntitlements(pro.accountId)
    expect(proEntitlements.planId).toBe('pro')
    expect(proEntitlements.projectLimit).toBeNull()
    expect(proEntitlements.features.implementationAgent).toBe(true)

    const max = await newActor('ent-max')
    await seedSubscription({
      accountId: max.accountId,
      planId: 'max',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    const maxEntitlements = await resolveAccountEntitlements(max.accountId)
    expect(maxEntitlements.planId).toBe('max')
    expect(maxEntitlements.projectLimit).toBeNull()
  })

  it('treats an ended paid period as expired even when the stored status is active', async () => {
    const actor = await newActor('ent-expired')
    const now = new Date()
    await seedSubscription({
      accountId: actor.accountId,
      planId: 'pro',
      status: 'active',
      periodStart: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000),
      periodEnd: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    })
    const entitlements = await resolveAccountEntitlements(actor.accountId)
    expect(entitlements.subscription.status).toBe('expired')
    expect(entitlements.subscription.planId).toBe('pro')
    expect(entitlements.planId).toBe('free')
    expect(entitlements.projectLimit).toBe(1)
    expect(entitlements.subscription.paidEntitlementActive).toBe(false)
  })

  it('does not leak entitlements between accounts', async () => {
    const paid = await newActor('ent-isolation-paid')
    const other = await newActor('ent-isolation-other')
    const period = activePeriod()
    await seedSubscription({
      accountId: paid.accountId,
      planId: 'max',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    const otherEntitlements = await resolveAccountEntitlements(other.accountId)
    expect(otherEntitlements.planId).toBe('free')
    expect(otherEntitlements.projectLimit).toBe(1)
  })

  it('enforces the Free project limit and keeps existing projects intact', async () => {
    const actor = await newActor('limit-free')
    const first = await createProject(actor, 'free-one')
    expect(first.ok).toBe(true)

    const second = await createProject(actor, 'free-two')
    expect(second).toEqual({ ok: false, reason: 'project-limit' })

    if (!first.ok) throw new Error('expected first project')
    const stillThere = await getProject({ projectId: first.project.id }, actor.request)
    expect(stillThere.ok).toBe(true)
  })

  it('enforces the Starter project limit at three', async () => {
    const actor = await newActor('limit-starter')
    const period = activePeriod()
    await seedSubscription({
      accountId: actor.accountId,
      planId: 'starter',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    for (let index = 1; index <= 3; index += 1) {
      const result = await createProject(actor, `starter-${index}`)
      expect(result.ok).toBe(true)
    }
    expect(await createProject(actor, 'starter-4')).toEqual({
      ok: false,
      reason: 'project-limit',
    })
  })

  it('allows unlimited creation for an unlimited entitlement', async () => {
    const actor = await newActor('limit-pro')
    const period = activePeriod()
    await seedSubscription({
      accountId: actor.accountId,
      planId: 'pro',
      status: 'active',
      periodStart: period.start,
      periodEnd: period.end,
    })
    for (let index = 1; index <= 4; index += 1) {
      const result = await createProject(actor, `pro-${index}`)
      expect(result.ok).toBe(true)
    }
  })

  it('cannot exceed the limit under concurrent creation', async () => {
    const actor = await newActor('limit-concurrent')
    const results = await Promise.all(
      Array.from({ length: 4 }, (_, index) => createProject(actor, `concurrent-${index}`)),
    )
    const created = results.filter((result) => result.ok)
    const rejected = results.filter((result) => !result.ok)
    expect(created).toHaveLength(1)
    expect(rejected).toHaveLength(3)
    for (const result of rejected) {
      expect(result).toEqual({ ok: false, reason: 'project-limit' })
    }
  })

  it('does not consume another slot on an idempotent creation retry', async () => {
    const actor = await newActor('limit-idempotent')
    const input = {
      projectId: makeIntegrationProjectId('idempotent'),
      name: 'Idempotent App',
      description: 'Retry safe',
      discoveryDraft: draft('idempotent'),
    }
    const first = await createDraftProject(input, actor.request)
    expect(first.ok).toBe(true)
    const retry = await createDraftProject(input, actor.request)
    expect(retry.ok).toBe(true)
    if (first.ok && retry.ok) {
      expect(retry.project.id).toBe(first.project.id)
    }
    // The single Free slot is still consumed exactly once.
    expect(await createProject(actor, 'after-retry')).toEqual({
      ok: false,
      reason: 'project-limit',
    })
  })

  it('keeps archived projects counted and restorable without deleting data', async () => {
    const actor = await newActor('limit-archive')
    const created = await createProject(actor, 'archive-one')
    if (!created.ok) throw new Error('expected project')

    const { archiveProject, restoreProject } = await import('@/server/project-lifecycle')
    const archived = await archiveProject(
      { projectId: created.project.id, expectedRevision: created.project.revision },
      actor.request,
    )
    expect(archived.ok).toBe(true)
    expect(PROJECT_COUNTING_POLICY.countsArchivedProjects).toBe(true)

    // Archived projects still occupy the stored-project slot.
    expect(await createProject(actor, 'archive-two')).toEqual({
      ok: false,
      reason: 'project-limit',
    })

    if (archived.ok) {
      const restored = await restoreProject(
        { projectId: archived.project.id, expectedRevision: archived.project.revision },
        actor.request,
      )
      expect(restored.ok).toBe(true)
    }
  })

  it('rejects cross-account project access and id collisions', async () => {
    const owner = await newActor('limit-owner')
    const intruder = await newActor('limit-intruder')
    const created = await createProject(owner, 'owned')
    if (!created.ok) throw new Error('expected project')

    const read = await getProject({ projectId: created.project.id }, intruder.request)
    expect(read).toEqual({ ok: false, reason: 'not-found' })

    const collision = await createDraftProject(
      {
        projectId: created.project.id,
        name: 'Collision App',
        description: 'Another owner',
        discoveryDraft: draft('collision'),
      },
      intruder.request,
    )
    expect(collision).toEqual({ ok: false, reason: 'conflict' })
  })

  it('removes paid creation entitlement after the subscription expires', async () => {
    const actor = await newActor('limit-expiry')
    const now = new Date()
    await seedSubscription({
      accountId: actor.accountId,
      planId: 'pro',
      status: 'active',
      periodStart: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000),
      periodEnd: new Date(now.getTime() - 60 * 1000),
    })
    const first = await createProject(actor, 'expired-1')
    expect(first.ok).toBe(true)
    expect(await createProject(actor, 'expired-2')).toEqual({
      ok: false,
      reason: 'project-limit',
    })
  })
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP12Actors(createdActors)
  }
})
