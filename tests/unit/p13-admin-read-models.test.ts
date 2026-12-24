// @vitest-environment node
/**
 * P13 canonical administrative read models and supported mutations against
 * real PostgreSQL: overview semantics, bounded search/pagination, user
 * management, subscription monitoring, payment monitoring, AI operation
 * monitoring, health evidence, catalog visibility and audit history.
 */
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { createDraftProject } from '@/server/project-lifecycle'
import {
  listAdminUsersOperation,
  getAdminUserOperation,
  getAdminRestrictionOperation,
} from '@/server/admin/users'
import { getAdminOverviewOperation } from '@/server/admin/overview'
import {
  getAdminSubscriptionOperation,
  listAdminSubscriptionsOperation,
} from '@/server/admin/subscriptions'
import {
  getAdminTransactionOperation,
  listAdminTransactionsOperation,
  verifyPaymentStatusOperation,
} from '@/server/admin/transactions'
import {
  getAdminOperationOperation,
  listAdminOperationsOperation,
  retryAdminOperationOperation,
  reviewAdminOperationUsageOperation,
} from '@/server/admin/operations'
import { getSystemHealthOperation } from '@/server/admin/health'
import { listAdminPackagesOperation, listAdminPlansOperation } from '@/server/admin/catalog'
import { listAdminAuditEntriesOperation } from '@/server/admin/audit'
import { suspendAccountOperation } from '@/server/admin/restrictions'
import { createDefaultAdminAuditFilter } from '@/features/admin/domain/admin-schema'
import { cleanupP13Actors, createP13Actor, hoursFromNow, type P13Actor } from './p13-fixtures'
import {
  makeIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
} from './project-integration-helpers'

const HAS_DATABASE = !!process.env.DATABASE_URL
const createdActors: P13Actor[] = []

async function newActor(label: string, options: { isAdmin?: boolean } = {}): Promise<P13Actor> {
  const actor = await createP13Actor(label, options)
  createdActors.push(actor)
  return actor
}

async function createProject(actor: P13Actor, label: string): Promise<string> {
  const result = await createDraftProject(
    {
      projectId: makeIntegrationProjectId(label),
      name: `${label} App`,
      description: 'P13 administrative read-model fixture',
      discoveryDraft: makeIntegrationDiscoveryDraft({ inferredName: `${label} App` }),
    },
    actor.request,
  )
  if (!result.ok) throw new Error(`Project fixture failed: ${result.reason}`)
  return result.project.id
}

async function seedSubscription(input: {
  accountId: string
  planId: 'free' | 'starter' | 'pro' | 'max'
  status: 'free' | 'active' | 'ending' | 'expired'
  periodStart?: Date | null
  periodEnd?: Date | null
}) {
  await getDatabase()
    .insert(schema.subscriptions)
    .values({
      accountId: input.accountId,
      planId: input.planId,
      status: input.status,
      billingInterval: input.planId === 'free' ? null : 'monthly',
      periodStart: input.periodStart ?? null,
      periodEnd: input.periodEnd ?? null,
    })
    .onConflictDoUpdate({
      target: schema.subscriptions.accountId,
      set: {
        planId: input.planId,
        status: input.status,
        periodStart: input.periodStart ?? null,
        periodEnd: input.periodEnd ?? null,
        updatedAt: new Date(),
      },
    })
}

async function seedPayment(input: {
  accountId: string
  amount: number
  status: 'pending' | 'paid' | 'failed'
  planId?: 'pro' | 'max'
  purchaseAmount?: number
}): Promise<string> {
  const [row] = await getDatabase()
    .insert(schema.paymentOrders)
    .values({
      accountId: input.accountId,
      planId: input.planId ?? 'pro',
      billingInterval: 'monthly',
      purpose: 'subscribe',
      amount: input.amount,
      currency: 'IDR',
      providerOrderId: `P13-${crypto.randomUUID()}`,
      status: input.status,
      idempotencyKey: crypto.randomUUID(),
      purchaseSnapshot: { amount: input.purchaseAmount ?? input.amount, currency: 'IDR' },
      activationStatus: input.status === 'paid' ? 'pending' : 'not-required',
      paidAt: input.status === 'paid' ? new Date() : null,
    })
    .returning({ id: schema.paymentOrders.id })
  if (!row) throw new Error('Payment fixture failed')
  return row.id
}

async function seedOperation(input: {
  accountId: string
  status?: 'queued' | 'failed' | 'running'
  attemptCount?: number
  projectId?: string | null
}): Promise<string> {
  const id = crypto.randomUUID()
  await getDatabase()
    .insert(schema.executionOperations)
    .values({
      id,
      accountId: input.accountId,
      projectId: input.projectId ?? null,
      operationType: 'spec.generate-document',
      executionMode: 'worker',
      status: input.status ?? 'failed',
      modelId: 'p13-fixture-model',
      requestFingerprint: id,
      attemptCount: input.attemptCount ?? 0,
      executableInput: {},
      completedAt: input.status === 'failed' ? new Date() : null,
    })
  return id
}

describe.runIf(HAS_DATABASE)('P13 administrative read models', () => {
  it('derives overview metrics from canonical accounts and payments', async () => {
    const admin = await newActor('rm-overview-admin', { isAdmin: true })
    const target = await newActor('rm-overview-target')
    await seedPayment({ accountId: target.accountId, amount: 250_000, status: 'paid' })

    const snapshot = await getAdminOverviewOperation({ period: 'this-month' }, admin.request)
    expect(snapshot.accountId).toBe(admin.accountId)
    expect(snapshot.simulated).toBe(false)
    expect(snapshot.totalUsers).toBeGreaterThanOrEqual(2)
    expect(snapshot.platformEmpty).toBe(false)
    expect(snapshot.attention.cliSyncFailures).toBeNull()

    const revenue = snapshot.revenue
    if (revenue) {
      expect(revenue.currency).toBe('IDR')
      expect(revenue.amountMinor).toBeGreaterThanOrEqual(250_000)
      expect(snapshot.revenueSeries.length).toBeGreaterThan(0)
      expect(snapshot.revenueSeries.every((bucket) => bucket.amount.currency === 'IDR')).toBe(true)
    }

    const before = snapshot.revenue
    await seedPayment({ accountId: target.accountId, amount: 999_000, status: 'pending' })
    const after = await getAdminOverviewOperation({ period: 'this-month' }, admin.request)
    expect(after.revenue).toEqual(before)
  })

  it('bounds user search, page size and pagination deterministically', async () => {
    const admin = await newActor('rm-users-admin', { isAdmin: true })
    const target = await newActor('rm-users-target')
    await createProject(target, 'rm-users-project')

    const searched = await listAdminUsersOperation(
      {
        filter: { search: target.email, planId: null, accountStatus: null, sort: 'newest' },
        page: 1,
        pageSize: 25,
      },
      admin.request,
    )
    expect(searched.rows).toHaveLength(1)
    expect(searched.rows[0]?.id).toBe(target.accountId)
    expect(searched.rows[0]?.email).toBe(target.email)

    const oversized = await listAdminUsersOperation(
      {
        filter: { search: '', planId: null, accountStatus: null, sort: 'newest' },
        page: 1,
        pageSize: 1000,
      },
      admin.request,
    )
    expect(oversized.pageSize).toBe(100)

    const first = await listAdminUsersOperation(
      {
        filter: { search: '', planId: null, accountStatus: null, sort: 'newest' },
        page: 1,
        pageSize: 1,
      },
      admin.request,
    )
    const second = await listAdminUsersOperation(
      {
        filter: { search: '', planId: null, accountStatus: null, sort: 'newest' },
        page: 2,
        pageSize: 1,
      },
      admin.request,
    )
    expect(first.firstIndex).toBe(1)
    expect(first.lastIndex).toBe(1)
    expect(second.firstIndex).toBe(2)
    expect(second.lastIndex).toBe(2)

    const ordered = await listAdminUsersOperation(
      {
        filter: { search: '', planId: null, accountStatus: null, sort: 'newest' },
        page: 1,
        pageSize: 100,
      },
      admin.request,
    )
    for (let index = 1; index < ordered.rows.length; index += 1) {
      const previous = ordered.rows[index - 1]
      const current = ordered.rows[index]
      if (!previous || !current) continue
      const previousTime = Date.parse(previous.registeredAt)
      const currentTime = Date.parse(current.registeredAt)
      expect(previousTime).toBeGreaterThanOrEqual(currentTime)
      if (previousTime === currentTime) {
        expect(previous.id.localeCompare(current.id)).toBeGreaterThanOrEqual(0)
      }
    }

    const clamped = await listAdminUsersOperation(
      {
        filter: { search: '', planId: null, accountStatus: null, sort: 'newest' },
        page: 9999,
        pageSize: 25,
      },
      admin.request,
    )
    expect(clamped.page).toBe(clamped.totalPages)
  })

  it('reads canonical user detail without fabricated sign-in history', async () => {
    const admin = await newActor('rm-detail-admin', { isAdmin: true })
    const target = await newActor('rm-detail-target')

    const detail = await getAdminUserOperation({ userId: target.accountId }, admin.request)
    expect(detail.user.id).toBe(target.accountId)
    // The disposable test user has no OAuth provider association, so the
    // projection is honestly empty instead of inventing a provider.
    expect(detail.user.signInProvider).toBeNull()
    expect(detail.restriction).toBeNull()
    expect(detail.events.map((event) => event.type)).toContain('registered')
    expect(detail.events.map((event) => event.type)).not.toContain('signed-in')
  })

  it('resolves expired subscriptions as expired even when the stored status is active', async () => {
    const admin = await newActor('rm-sub-admin', { isAdmin: true })
    const target = await newActor('rm-sub-target')
    await seedSubscription({
      accountId: target.accountId,
      planId: 'pro',
      status: 'active',
      periodStart: hoursFromNow(-48),
      periodEnd: hoursFromNow(-24),
    })

    const page = await listAdminSubscriptionsOperation(
      {
        filter: {
          search: target.email,
          planId: null,
          status: null,
          expiration: 'any',
          sort: 'recently-updated',
        },
        page: 1,
        pageSize: 25,
      },
      admin.request,
    )
    expect(page.rows).toHaveLength(1)
    expect(page.rows[0]?.status).toBe('expired')
    expect(page.rows[0]?.planId).toBe('free')

    const detail = await getAdminSubscriptionOperation(
      { subscriptionId: target.accountId },
      admin.request,
    )
    expect(detail.subscription.subscription.status).toBe('expired')
    expect(detail.subscription.usage.status).toBe('unconfigured')
  })

  it('monitors canonical payments and never turns a pending order into revenue', async () => {
    const admin = await newActor('rm-pay-admin', { isAdmin: true })
    const target = await newActor('rm-pay-target')
    const paidId = await seedPayment({
      accountId: target.accountId,
      amount: 150_000,
      status: 'paid',
    })
    const pendingId = await seedPayment({
      accountId: target.accountId,
      amount: 90_000,
      status: 'pending',
    })
    const mismatchId = await seedPayment({
      accountId: target.accountId,
      amount: 40_000,
      status: 'failed',
      purchaseAmount: 41_000,
    })

    const page = await listAdminTransactionsOperation(
      {
        filter: { search: '', status: null, kind: null, dateRange: 'any', sort: 'newest' },
        page: 1,
        pageSize: 25,
      },
      admin.request,
    )
    const byId = new Map(page.rows.map((row) => [row.id, row]))
    expect(byId.get(paidId)?.status).toBe('paid')
    expect(byId.get(pendingId)?.status).toBe('pending')

    const mismatch = await getAdminTransactionOperation(
      { transactionId: mismatchId },
      admin.request,
    )
    expect(mismatch.mismatch).toBe(true)

    // Provider reconciliation without configuration keeps canonical state.
    const verified = await verifyPaymentStatusOperation({ transactionId: paidId }, admin.request)
    expect(verified.transaction.id).toBe(paidId)
    expect(verified.transaction.status).toBe('paid')
  })

  it('monitors operations with bounded evidence and refuses unsafe redrive', async () => {
    const admin = await newActor('rm-ops-admin', { isAdmin: true })
    const target = await newActor('rm-ops-target')
    const projectId = await createProject(target, 'rm-ops-project')
    const failedId = await seedOperation({
      accountId: target.accountId,
      status: 'failed',
      projectId,
    })

    const page = await listAdminOperationsOperation(
      {
        filter: {
          search: failedId,
          operation: null,
          status: null,
          provider: null,
          period: 'last-24-hours',
          sort: 'newest',
        },
        cursor: null,
        pageSize: 25,
      },
      admin.request,
    )
    expect(page.rows.some((row) => row.id === failedId)).toBe(true)
    expect(page.metrics.operations).toBeGreaterThanOrEqual(1)

    const detail = await getAdminOperationOperation({ operationId: failedId }, admin.request)
    expect(detail.operation.status).toBe('failed')
    expect(detail.attempts).toEqual([])
    expect(detail.providerUsage.recordCount).toBe(0)
    expect(detail.acceptance).toBe('unknown')

    await expect(
      retryAdminOperationOperation({ operationId: failedId }, admin.request),
    ).rejects.toMatchObject({ failure: 'conflict' })

    const ambiguousId = await seedOperation({
      accountId: target.accountId,
      status: 'queued',
      attemptCount: 1,
      projectId,
    })
    await expect(
      retryAdminOperationOperation({ operationId: ambiguousId }, admin.request),
    ).rejects.toMatchObject({ failure: 'conflict' })

    const reviewed = await reviewAdminOperationUsageOperation(
      { operationId: failedId },
      admin.request,
    )
    expect(reviewed.operation.id).toBe(failedId)
    const audits = await getDatabase()
      .select()
      .from(schema.adminAuditEvents)
      .where(eq(schema.adminAuditEvents.actionType, 'operation.usage.review'))
    expect(audits.length).toBeGreaterThanOrEqual(1)
  })

  it('reports health from actual evidence, not fixtures', async () => {
    const admin = await newActor('rm-health-admin', { isAdmin: true })
    const workerId = `p13-test-worker-${crypto.randomUUID()}`
    const db = getDatabase()
    // Worker suites leave their own health evidence behind. Preserve those
    // timestamps so the stale-evidence assertion is deterministic without
    // deleting another suite's rows.
    const previousHeartbeats = await db
      .select({
        workerId: schema.workerHealth.workerId,
        lastHeartbeatAt: schema.workerHealth.lastHeartbeatAt,
      })
      .from(schema.workerHealth)
    await getDatabase().insert(schema.workerHealth).values({
      workerId,
      state: 'ready',
      startedAt: new Date(),
      lastHeartbeatAt: new Date(),
    })
    try {
      const snapshot = await getSystemHealthOperation(
        { cursor: null, pageSize: 25 },
        admin.request,
      )
      const byId = new Map(snapshot.services.map((service) => [service.id, service]))
      expect(byId.get('database')?.status).toBe('operational')
      expect(byId.get('background-workers')?.status).toBe('operational')
      expect(byId.get('cli-synchronization')?.status).toBe('not-implemented')
      expect(['unknown', 'not-configured']).toContain(byId.get('ai-provider')?.status)
      expect(['unknown', 'not-configured']).toContain(byId.get('payment-integration')?.status)
      expect(byId.get('application-api')?.status).toBe('operational')
      for (const service of snapshot.services) {
        expect(service.detail.length).toBeGreaterThan(0)
        expect(service.observedAt.length).toBeGreaterThan(0)
      }
      expect(snapshot.backgroundJobs.queued).toBeGreaterThanOrEqual(0)
      expect(snapshot.incidents.rows).toEqual([])
      expect(snapshot.cliSyncIssues).toEqual([])

      // Stale heartbeats are never proof of a live worker.
      await getDatabase()
        .update(schema.workerHealth)
        .set({ lastHeartbeatAt: hoursFromNow(-1) })
      const stale = await getSystemHealthOperation({ cursor: null, pageSize: 25 }, admin.request)
      const staleWorkers = stale.services.find((service) => service.id === 'background-workers')
      expect(staleWorkers?.status).toBe('unknown')
      expect(staleWorkers?.detail).toContain('stale')
    } finally {
      await getDatabase()
        .delete(schema.workerHealth)
        .where(eq(schema.workerHealth.workerId, workerId))
      for (const previous of previousHeartbeats) {
        await getDatabase()
          .update(schema.workerHealth)
          .set({ lastHeartbeatAt: previous.lastHeartbeatAt })
          .where(eq(schema.workerHealth.workerId, previous.workerId))
      }
    }
  })

  it('exposes the authoritative catalog read-only and no packages', async () => {
    const admin = await newActor('rm-catalog-admin', { isAdmin: true })
    const plans = await listAdminPlansOperation(admin.request)
    expect(plans.map((plan) => plan.id)).toEqual(['free', 'starter', 'pro', 'max'])
    expect(plans[0]?.checkoutAvailable).toBe(false)
    expect(plans[0]?.monthlyAllowance).toBeNull()
    expect(plans[0]?.checkoutCurrency).toBe('IDR')
    expect(plans[1]?.configurationVersion.length).toBeGreaterThan(0)
    expect(await listAdminPackagesOperation(admin.request)).toEqual([])
  })

  it('lists durable audit history with filters and pagination', async () => {
    const admin = await newActor('rm-audit-admin', { isAdmin: true })
    const target = await newActor('rm-audit-target')
    await suspendAccountOperation(
      { accountId: target.accountId, durationDays: 1, reason: 'Audit read fixture' },
      admin.request,
    )

    const page = await listAdminAuditEntriesOperation(
      {
        filter: {
          ...createDefaultAdminAuditFilter(),
          action: 'account.restriction.suspend',
        },
        cursor: null,
        pageSize: 1,
      },
      admin.request,
    )
    expect(page.rows.length).toBe(1)
    expect(page.rows[0]?.result).toBe('success')
    expect(page.rows[0]?.detail).toContain('Audit read fixture')
    expect(page.rows[0]?.performedBy).not.toBe('Unknown actor')

    const filteredByActor = await listAdminAuditEntriesOperation(
      {
        filter: { ...createDefaultAdminAuditFilter(), administrator: admin.accountId },
        cursor: null,
        pageSize: 25,
      },
      admin.request,
    )
    expect(filteredByActor.rows.length).toBeGreaterThanOrEqual(1)

    const restriction = await getAdminRestrictionOperation(
      { accountId: target.accountId },
      admin.request,
    )
    expect(restriction?.kind).toBe('suspended')
  })

  it('rejects ordinary accounts at the administrative read boundary', async () => {
    const ordinary = await newActor('rm-ordinary')
    await expect(
      listAdminUsersOperation(
        {
          filter: { search: '', planId: null, accountStatus: null, sort: 'newest' },
          page: 1,
          pageSize: 25,
        },
        ordinary.request,
      ),
    ).rejects.toMatchObject({ reason: 'forbidden' })
    await expect(
      getAdminOverviewOperation({ period: 'this-month' }, ordinary.request),
    ).rejects.toMatchObject({ reason: 'forbidden' })
  })
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP13Actors(createdActors)
  }
})
