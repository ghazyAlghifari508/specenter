import '@tanstack/react-start/server-only'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { CommercialUsageSummary } from '@/schemas/billing'
import { createServerLogger } from '@/server/logger'
import {
  ACTIVE_COMMERCIAL_USAGE_POLICY,
  resolveCommercialUsagePolicy,
  resolveOperationOutcome,
  resolveSettlementAction,
  type CommercialUsagePolicy,
} from './commercial-policy'
import type { BillingExecutor, EffectiveSubscriptionState } from './entitlements'

const log = createServerLogger({ name: 'billing-usage' })

export type UsagePeriodRow = typeof schema.usagePeriods.$inferSelect
export type UsageLedgerRow = typeof schema.usageLedger.$inferSelect

export class CommercialUsageLimitError extends Error {
  constructor(
    readonly reason: 'usage-limit' | 'usage-unconfigured',
    message: string,
  ) {
    super(message)
    this.name = 'CommercialUsageLimitError'
  }
}

/** UTC calendar-month bounds; unambiguous and independent of browser time. */
export function calendarMonthBounds(now: Date): { start: Date; end: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  return { start, end }
}

/**
 * Usage period bounds for the configured policy. Anniversary periods require
 * an authoritative paid period; they fall back to the calendar month only when
 * no paid period exists (Free accounts), never by silently reinterpreting a
 * paid subscription.
 */
export function resolveUsagePeriodBounds(input: {
  policy: CommercialUsagePolicy
  now: Date
  subscription?: Pick<EffectiveSubscriptionState, 'periodStart' | 'periodEnd' | 'status'>
}): { start: Date; end: Date } {
  const { policy, now, subscription } = input
  if (
    policy.periodMode === 'subscription-anniversary' &&
    subscription?.periodStart &&
    subscription.periodEnd &&
    (subscription.status === 'active' || subscription.status === 'ending')
  ) {
    return { start: subscription.periodStart, end: subscription.periodEnd }
  }
  return calendarMonthBounds(now)
}

/** Idempotent period initialization keyed by (account, period start). */
export async function ensureUsagePeriod(
  db: BillingExecutor,
  input: {
    accountId: string
    policy: CommercialUsagePolicy
    now: Date
    subscription?: Pick<
      EffectiveSubscriptionState,
      'planId' | 'periodStart' | 'periodEnd' | 'status'
    >
  },
): Promise<UsagePeriodRow> {
  const bounds = resolveUsagePeriodBounds(input)
  const allowance =
    input.policy.planAllowances[input.subscription?.planId ?? 'free'] === undefined
      ? null
      : (input.policy.planAllowances[input.subscription?.planId ?? 'free'] ?? null)

  const [existing] = await db
    .select()
    .from(schema.usagePeriods)
    .where(
      and(
        eq(schema.usagePeriods.accountId, input.accountId),
        eq(schema.usagePeriods.periodStart, bounds.start),
      ),
    )
    .limit(1)
  if (existing) return existing

  await db
    .insert(schema.usagePeriods)
    .values({
      accountId: input.accountId,
      periodStart: bounds.start,
      periodEnd: bounds.end,
      policyVersion: input.policy.version,
      allowance,
    })
    .onConflictDoNothing({
      target: [schema.usagePeriods.accountId, schema.usagePeriods.periodStart],
    })

  const [row] = await db
    .select()
    .from(schema.usagePeriods)
    .where(
      and(
        eq(schema.usagePeriods.accountId, input.accountId),
        eq(schema.usagePeriods.periodStart, bounds.start),
      ),
    )
    .limit(1)
  if (!row) {
    throw new Error('Usage period initialization failed: no row after conflict')
  }
  return row
}

export type ReserveOutcome =
  | { status: 'not-enforced' }
  | { status: 'reserved'; ledgerId: string; amount: number; periodId: string }
  | { status: 'existing'; ledgerId: string; entryType: UsageLedgerRow['entryType'] }

/**
 * Reserves commercial usage for one logical operation inside the caller's
 * transaction. The operation id is the idempotency identity, and the remaining
 * allowance check is a single conditional UPDATE, so concurrent registrations
 * can never over-reserve.
 *
 * Fails closed when the policy is enabled but no approved allowance exists.
 */
export async function reserveCommercialUsageInTransaction(
  db: BillingExecutor,
  input: {
    accountId: string
    operationId: string
    operationType: string
    policy: CommercialUsagePolicy
    now?: Date
    subscription?: Parameters<typeof ensureUsagePeriod>[1]['subscription']
  },
): Promise<ReserveOutcome> {
  const { policy } = input
  const cost =
    policy.operationCosts[input.operationType] ?? (policy.enabled ? policy.reservationAmount : 0)
  if (!policy.enabled || cost === 0) {
    return { status: 'not-enforced' }
  }

  const now = input.now ?? new Date()
  const [existing] = await db
    .select()
    .from(schema.usageLedger)
    .where(eq(schema.usageLedger.operationId, input.operationId))
    .limit(1)
  if (existing) {
    return { status: 'existing', ledgerId: existing.id, entryType: existing.entryType }
  }

  const period = await ensureUsagePeriod(db, {
    accountId: input.accountId,
    policy,
    now,
    ...(input.subscription ? { subscription: input.subscription } : {}),
  })

  if (period.allowance === null) {
    throw new CommercialUsageLimitError(
      'usage-unconfigured',
      'AI usage allowance is not configured for this account yet.',
    )
  }

  const [ledger] = await db
    .insert(schema.usageLedger)
    .values({
      accountId: input.accountId,
      usagePeriodId: period.id,
      operationId: input.operationId,
      entryType: 'reserved',
      unitAmount: cost,
      policyVersion: policy.version,
    })
    .onConflictDoNothing({ target: schema.usageLedger.operationId })
    .returning()
  if (!ledger) {
    const [raced] = await db
      .select()
      .from(schema.usageLedger)
      .where(eq(schema.usageLedger.operationId, input.operationId))
      .limit(1)
    if (!raced) throw new Error('Reservation conflict could not be resolved')
    return { status: 'existing', ledgerId: raced.id, entryType: raced.entryType }
  }

  const [updatedPeriod] = await db
    .update(schema.usagePeriods)
    .set({
      reserved: sql`${schema.usagePeriods.reserved} + ${cost}`,
      revision: sql`${schema.usagePeriods.revision} + 1`,
      updatedAt: now,
    })
    .where(
      and(
        eq(schema.usagePeriods.id, period.id),
        sql`${schema.usagePeriods.allowance} is not null`,
        sql`${schema.usagePeriods.allowance} - ${schema.usagePeriods.reserved} - ${schema.usagePeriods.consumed} >= ${cost}`,
      ),
    )
    .returning({ id: schema.usagePeriods.id })

  if (!updatedPeriod) {
    throw new CommercialUsageLimitError(
      'usage-limit',
      'AI usage limit reached for the current billing period.',
    )
  }

  return { status: 'reserved', ledgerId: ledger.id, amount: cost, periodId: period.id }
}

export type SettlementOutcome =
  | { status: 'none' }
  | { status: 'settled' | 'released'; ledgerId: string; amount: number; outcome: string }
  | { status: 'policy-unavailable'; ledgerId: string }

/**
 * Idempotent commercial settlement for one terminal logical operation.
 *
 * The ledger row is the durable state: a reservation transitions exactly once
 * to settled or released, so duplicate terminal finalization, duplicate queue
 * delivery, status retries and acceptance retries can never double-charge.
 */
export async function settleCommercialUsageForOperation(
  operationId: string,
  options: { policy?: CommercialUsagePolicy } = {},
): Promise<SettlementOutcome> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    const [ledger] = await tx
      .select()
      .from(schema.usageLedger)
      .where(eq(schema.usageLedger.operationId, operationId))
      .limit(1)
      .for('update')
    if (!ledger || ledger.entryType !== 'reserved') {
      return { status: 'none' }
    }

    const [operation] = await tx
      .select({
        status: schema.executionOperations.status,
        errorCode: schema.executionOperations.errorCode,
        interruptionReason: schema.executionOperations.interruptionReason,
      })
      .from(schema.executionOperations)
      .where(eq(schema.executionOperations.id, operationId))
      .limit(1)
    if (
      !operation ||
      (operation.status !== 'succeeded' &&
        operation.status !== 'failed' &&
        operation.status !== 'cancelled')
    ) {
      return { status: 'none' }
    }

    const policy = options.policy ?? resolveCommercialUsagePolicy(ledger.policyVersion) ?? null
    if (!policy) {
      log.error(
        { operationId, ledgerId: ledger.id, policyVersion: ledger.policyVersion },
        'Commercial settlement requires review: policy version is unavailable',
      )
      return { status: 'policy-unavailable', ledgerId: ledger.id }
    }

    const outcome = resolveOperationOutcome({
      status: operation.status,
      errorCode: operation.errorCode,
      interruptionReason: operation.interruptionReason,
    })
    const action = resolveSettlementAction(policy, outcome)
    const now = new Date()

    const [updatedLedger] = await tx
      .update(schema.usageLedger)
      .set({
        entryType: action === 'settle' ? 'settled' : 'released',
        outcome,
        settledAt: now,
        updatedAt: now,
      })
      .where(
        and(eq(schema.usageLedger.id, ledger.id), eq(schema.usageLedger.entryType, 'reserved')),
      )
      .returning({ id: schema.usageLedger.id })
    if (!updatedLedger) {
      return { status: 'none' }
    }

    const [updatedPeriod] = await tx
      .update(schema.usagePeriods)
      .set({
        reserved: sql`${schema.usagePeriods.reserved} - ${ledger.unitAmount}`,
        consumed:
          action === 'settle'
            ? sql`${schema.usagePeriods.consumed} + ${ledger.unitAmount}`
            : sql`${schema.usagePeriods.consumed}`,
        revision: sql`${schema.usagePeriods.revision} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.usagePeriods.id, ledger.usagePeriodId),
          sql`${schema.usagePeriods.reserved} >= ${ledger.unitAmount}`,
        ),
      )
      .returning({ id: schema.usagePeriods.id })
    if (!updatedPeriod) {
      throw new Error('Usage settlement inconsistent: reserved total is smaller than the entry')
    }

    log.info(
      {
        operationId,
        ledgerId: ledger.id,
        outcome,
        action,
        amount: ledger.unitAmount,
      },
      'Commercial usage settled',
    )
    return {
      status: action === 'settle' ? 'settled' : 'released',
      ledgerId: ledger.id,
      amount: ledger.unitAmount,
      outcome,
    }
  })
}

/**
 * Bounded reconciliation of reservations whose operation already reached a
 * terminal state (worker exit, finalization failure, process restart). Runs in
 * the existing recovery cycle; no separate billing worker is introduced.
 */
export async function reconcileOpenCommercialReservations(
  limit = 20,
  accountIds?: readonly string[],
): Promise<{ scanned: number; settled: number; errors: number; pendingPolicy: number }> {
  const db = getDatabase()
  const rows = await db
    .select({ operationId: schema.usageLedger.operationId })
    .from(schema.usageLedger)
    .innerJoin(
      schema.executionOperations,
      eq(schema.executionOperations.id, schema.usageLedger.operationId),
    )
    .where(
      and(
        eq(schema.usageLedger.entryType, 'reserved'),
        inArray(schema.executionOperations.status, ['succeeded', 'failed', 'cancelled']),
        ...(accountIds && accountIds.length > 0
          ? [inArray(schema.usageLedger.accountId, [...accountIds])]
          : []),
      ),
    )
    .orderBy(schema.usageLedger.createdAt)
    .limit(limit)

  let settled = 0
  let errors = 0
  let pendingPolicy = 0
  for (const row of rows) {
    try {
      const result = await settleCommercialUsageForOperation(row.operationId)
      if (result.status === 'settled' || result.status === 'released') settled += 1
      if (result.status === 'policy-unavailable') pendingPolicy += 1
    } catch (error) {
      errors += 1
      log.error(
        {
          operationId: row.operationId,
          errorType: error instanceof Error ? error.name : 'unknown',
        },
        'Commercial reservation reconciliation failed',
      )
    }
  }
  return { scanned: rows.length, settled, errors, pendingPolicy }
}

/** Canonical usage presentation for the billing dashboard. */
export async function getCommercialUsageSummary(input: {
  accountId: string
  subscription: EffectiveSubscriptionState
  now?: Date
  policy?: CommercialUsagePolicy
}): Promise<CommercialUsageSummary> {
  const now = input.now ?? new Date()
  const policy = input.policy ?? ACTIVE_COMMERCIAL_USAGE_POLICY
  const bounds = resolveUsagePeriodBounds({
    policy,
    now,
    subscription: input.subscription,
  })

  const [period] = await getDatabase()
    .select()
    .from(schema.usagePeriods)
    .where(
      and(
        eq(schema.usagePeriods.accountId, input.accountId),
        eq(schema.usagePeriods.periodStart, bounds.start),
      ),
    )
    .limit(1)

  const inactive = input.subscription.status === 'expired'
  const allowance = period?.allowance ?? null
  const status: CommercialUsageSummary['status'] =
    inactive && !policy.enabled ? 'unconfigured' : allowance === null ? 'unconfigured' : 'available'

  return {
    status,
    periodStart: (period?.periodStart ?? bounds.start).toISOString(),
    periodEnd: (period?.periodEnd ?? bounds.end).toISOString(),
    allowance,
    consumed: period?.consumed ?? 0,
    reserved: period?.reserved ?? 0,
    remaining:
      allowance === null
        ? null
        : Math.max(0, allowance - (period?.consumed ?? 0) - (period?.reserved ?? 0)),
    policyVersion: period?.policyVersion ?? (policy.enabled ? policy.version : null),
  }
}
