// @vitest-environment node
/**
 * P12 commercial usage accounting against real PostgreSQL: usage periods,
 * atomic reservation, idempotent settlement/release and orphan reconciliation.
 * Uses explicit test-only policies; no value here represents approved pricing.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  UNCONFIGURED_COMMERCIAL_USAGE_POLICY,
  registerCommercialUsagePolicy,
} from '@/server/billing/commercial-policy'
import {
  claimQueuedOperation,
  finalizeOperationFailure,
  finalizeOperationSuccess,
  registerOperation,
} from '@/server/ai/operations-store'
import { registerOperationWithCommercialUsage } from '@/server/billing/operation-usage'
import {
  ensureUsagePeriod,
  getCommercialUsageSummary,
  reconcileOpenCommercialReservations,
  settleCommercialUsageForOperation,
} from '@/server/billing/usage-accounting'
import { AiOperationError } from '@/server/ai/errors'
import type { ProjectIntegrationActor } from './project-integration-helpers'
import {
  cleanupP12Actors,
  createP12Actor,
  readSubscription,
  testCommercialPolicy,
} from './p12-fixtures'

const HAS_DATABASE = !!process.env.DATABASE_URL
const createdActors: ProjectIntegrationActor[] = []

async function newActor(label: string): Promise<ProjectIntegrationActor> {
  const actor = await createP12Actor(label)
  createdActors.push(actor)
  return actor
}

function registrationInput(actor: ProjectIntegrationActor, operationId: string) {
  return {
    operationId,
    accountId: actor.accountId,
    projectId: null,
    operationType: 'tech-stack.recommend-stack' as const,
    executionMode: 'worker' as const,
    modelId: 'test-model',
    requestFingerprint: `fingerprint-${operationId}`,
    sourceRevisions: {},
  }
}

async function registerReserved(
  actor: ProjectIntegrationActor,
  policy: ReturnType<typeof testCommercialPolicy>,
) {
  const operationId = globalThis.crypto.randomUUID()
  registerCommercialUsagePolicy(policy)
  const registration = await registerOperationWithCommercialUsage(
    registrationInput(actor, operationId),
    policy,
  )
  if (registration.status !== 'created') {
    throw new Error(`Expected created registration, got ${registration.status}`)
  }
  return operationId
}

async function ledgerFor(operationId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.usageLedger)
    .where(eq(schema.usageLedger.operationId, operationId))
    .limit(1)
  return row ?? null
}

async function periodFor(periodId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.usagePeriods)
    .where(eq(schema.usagePeriods.id, periodId))
    .limit(1)
  return row ?? null
}

async function completeSuccess(operationId: string) {
  const claimed = await claimQueuedOperation(operationId)
  if (!claimed) throw new Error('claim failed')
  const finalized = await finalizeOperationSuccess(operationId, {
    operationType: 'tech-stack.recommend-stack',
    result: { ok: true },
  })
  if (!finalized) throw new Error('finalize failed')
}

describe.runIf(HAS_DATABASE)('P12 commercial usage accounting', () => {
  it('does not reserve usage under the unconfigured shipped policy', async () => {
    const actor = await newActor('usage-disabled')
    const operationId = globalThis.crypto.randomUUID()
    const registration = await registerOperation(registrationInput(actor, operationId))
    expect(registration.status).toBe('created')
    expect(await ledgerFor(operationId)).toBeNull()

    await completeSuccess(operationId)
    const settlement = await settleCommercialUsageForOperation(operationId)
    expect(settlement.status).toBe('none')
    expect(UNCONFIGURED_COMMERCIAL_USAGE_POLICY.enabled).toBe(false)
  })

  it('creates one usage period idempotently and preserves history across rollover', async () => {
    const actor = await newActor('usage-periods')
    const policy = testCommercialPolicy()
    registerCommercialUsagePolicy(policy)
    const now = new Date('2026-05-15T10:00:00.000Z')
    const first = await ensureUsagePeriod(getDatabase(), {
      accountId: actor.accountId,
      policy,
      now,
    })
    const again = await ensureUsagePeriod(getDatabase(), {
      accountId: actor.accountId,
      policy,
      now,
    })
    expect(again.id).toBe(first.id)

    const nextMonth = await ensureUsagePeriod(getDatabase(), {
      accountId: actor.accountId,
      policy,
      now: new Date('2026-06-02T00:00:00.000Z'),
    })
    expect(nextMonth.id).not.toBe(first.id)
    expect(nextMonth.periodStart.getTime()).toBeGreaterThan(first.periodStart.getTime())

    const rows = await getDatabase()
      .select()
      .from(schema.usagePeriods)
      .where(eq(schema.usagePeriods.accountId, actor.accountId))
    expect(rows).toHaveLength(2)
  })

  it('reserves once per operation and rejects a duplicate registration reservation', async () => {
    const actor = await newActor('usage-reserve-once')
    const policy = testCommercialPolicy({ planAllowances: { free: 5 } })
    const operationId = await registerReserved(actor, policy)
    const ledger = await ledgerFor(operationId)
    expect(ledger?.entryType).toBe('reserved')
    expect(ledger?.unitAmount).toBe(1)

    registerCommercialUsagePolicy(policy)
    const retry = await registerOperationWithCommercialUsage(
      registrationInput(actor, operationId),
      policy,
    )
    expect(retry.status).toBe('existing')
    const period = await periodFor(ledger!.usagePeriodId)
    expect(period?.reserved).toBe(1)
  })

  it('rejects registration beyond the configured allowance', async () => {
    const actor = await newActor('usage-limit')
    const policy = testCommercialPolicy({ planAllowances: { free: 1 } })
    await registerReserved(actor, policy)
    await expect(registerReserved(actor, policy)).rejects.toBeInstanceOf(AiOperationError)
  })

  it('never over-reserves under concurrent registrations', async () => {
    const actor = await newActor('usage-concurrent')
    const policy = testCommercialPolicy({ planAllowances: { free: 3 } })
    registerCommercialUsagePolicy(policy)
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        registerOperationWithCommercialUsage(
          registrationInput(actor, globalThis.crypto.randomUUID()),
          policy,
        ),
      ),
    )
    const reserved = results.filter((result) => result.status === 'fulfilled')
    const rejected = results.filter((result) => result.status === 'rejected')
    expect(reserved).toHaveLength(3)
    expect(rejected).toHaveLength(2)

    const [period] = await getDatabase()
      .select()
      .from(schema.usagePeriods)
      .where(eq(schema.usagePeriods.accountId, actor.accountId))
    expect(period?.reserved).toBe(3)
    expect(period?.consumed).toBe(0)
  })

  it('settles a successful operation exactly once', async () => {
    const actor = await newActor('usage-settle')
    const policy = testCommercialPolicy({ planAllowances: { free: 5 } })
    const operationId = await registerReserved(actor, policy)
    const ledger = await ledgerFor(operationId)
    await completeSuccess(operationId)

    const first = await settleCommercialUsageForOperation(operationId)
    expect(first.status).toBe('settled')
    const second = await settleCommercialUsageForOperation(operationId)
    expect(second.status).toBe('none')

    const period = await periodFor(ledger!.usagePeriodId)
    expect(period?.consumed).toBe(1)
    expect(period?.reserved).toBe(0)
  })

  it('releases a failed operation according to the configured policy', async () => {
    const actor = await newActor('usage-release-failure')
    const policy = testCommercialPolicy({ planAllowances: { free: 5 } })
    const operationId = await registerReserved(actor, policy)
    const ledger = await ledgerFor(operationId)
    await finalizeOperationFailure(operationId, { code: 'provider', message: 'Provider failed.' })

    const settlement = await settleCommercialUsageForOperation(operationId)
    expect(settlement.status).toBe('released')
    const period = await periodFor(ledger!.usagePeriodId)
    expect(period?.consumed).toBe(0)
    expect(period?.reserved).toBe(0)
  })

  it('settles a failed operation when the approved policy says failures are chargeable', async () => {
    const actor = await newActor('usage-settle-failure')
    const policy = testCommercialPolicy({
      planAllowances: { free: 5 },
      outcomes: {
        success: 'settle',
        failure: 'settle',
        cancelled: 'release',
        interrupted: 'release',
        unknownUsage: 'release',
      },
    })
    const operationId = await registerReserved(actor, policy)
    const ledger = await ledgerFor(operationId)
    await finalizeOperationFailure(operationId, { code: 'provider', message: 'Provider failed.' })
    const settlement = await settleCommercialUsageForOperation(operationId)
    expect(settlement.status).toBe('settled')
    const period = await periodFor(ledger!.usagePeriodId)
    expect(period?.consumed).toBe(1)
  })

  it('releases an interrupted operation and preserves unknown provider usage', async () => {
    const actor = await newActor('usage-interrupted')
    const policy = testCommercialPolicy({ planAllowances: { free: 5 } })
    const operationId = await registerReserved(actor, policy)
    const ledger = await ledgerFor(operationId)

    const attemptId = globalThis.crypto.randomUUID()
    const db = getDatabase()
    await db.insert(schema.executionOperationAttempts).values({
      id: attemptId,
      operationId,
      attemptNumber: 1,
      status: 'failed',
      modelId: 'test-model',
      usageStatus: 'unknown',
    })
    await db.insert(schema.usageRecords).values({
      operationId,
      attemptId,
      accountId: actor.accountId,
      operationType: 'tech-stack.recommend-stack',
      modelId: 'test-model',
      outcome: 'failed',
      usageStatus: 'unknown',
    })
    await db
      .update(schema.executionOperations)
      .set({
        status: 'failed',
        interruptionReason: 'execution-lease-expired',
        completedAt: new Date(),
      })
      .where(eq(schema.executionOperations.id, operationId))

    const settlement = await settleCommercialUsageForOperation(operationId)
    expect(settlement.status).toBe('released')
    const period = await periodFor(ledger!.usagePeriodId)
    expect(period?.reserved).toBe(0)

    const [usage] = await db
      .select()
      .from(schema.usageRecords)
      .where(eq(schema.usageRecords.operationId, operationId))
    expect(usage?.usageStatus).toBe('unknown')
    expect(usage?.totalTokens).toBeNull()
  })

  it('reconciles orphaned reservations from terminal operations', async () => {
    const actor = await newActor('usage-orphan')
    const policy = testCommercialPolicy({ planAllowances: { free: 5 } })
    const operationId = await registerReserved(actor, policy)
    const ledger = await ledgerFor(operationId)
    await completeSuccess(operationId)

    const report = await reconcileOpenCommercialReservations(20, [actor.accountId])
    expect(report.scanned).toBe(1)
    expect(report.settled).toBe(1)
    const period = await periodFor(ledger!.usagePeriodId)
    expect(period?.consumed).toBe(1)
  })

  it('does not retroactively charge operations registered before enforcement', async () => {
    const actor = await newActor('usage-historical')
    const operationId = globalThis.crypto.randomUUID()
    await registerOperation(registrationInput(actor, operationId))
    await completeSuccess(operationId)

    const policy = testCommercialPolicy({ planAllowances: { free: 5 } })
    registerCommercialUsagePolicy(policy)
    await reconcileOpenCommercialReservations(20, [actor.accountId])

    expect(await ledgerFor(operationId)).toBeNull()
  })

  it('reports unconfigured usage honestly instead of unlimited or zero', async () => {
    const actor = await newActor('usage-summary')
    // Ensure a canonical Free subscription exists.
    await readSubscription(actor.accountId)
    const { resolveEffectiveSubscriptionFromDb } = await import('@/server/billing/entitlements')
    const subscription = await resolveEffectiveSubscriptionFromDb(getDatabase(), actor.accountId)
    const summary = await getCommercialUsageSummary({
      accountId: actor.accountId,
      subscription,
    })
    expect(summary.status).toBe('unconfigured')
    expect(summary.allowance).toBeNull()
    expect(summary.remaining).toBeNull()
    expect(summary.consumed).toBe(0)
  })
})

afterAll(async () => {
  if (HAS_DATABASE) {
    await cleanupP12Actors(createdActors)
  }
})
