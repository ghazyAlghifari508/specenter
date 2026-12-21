import { eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { CommercialUsagePolicy } from '@/server/billing/commercial-policy'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

/** Shared fixtures for P12 billing integration suites (real PostgreSQL). */

export async function createP12Actor(label: string): Promise<ProjectIntegrationActor> {
  // Billing suites start from the canonical Free default unless they seed a plan.
  return createProjectIntegrationActor(`p12-${label}`, { planId: 'free' })
}

/**
 * Deletes billing rows for test-owned accounts before the shared project
 * cleanup (usage ledger references execution operations).
 */
export async function cleanupP12Actors(actors: readonly ProjectIntegrationActor[]): Promise<void> {
  await cleanupProjectIntegrationActors([...actors])
}

export async function seedSubscription(input: {
  accountId: string
  planId: 'free' | 'starter' | 'pro' | 'max'
  status: 'free' | 'active' | 'ending' | 'expired'
  periodStart?: Date | null
  periodEnd?: Date | null
  cancelAtPeriodEnd?: boolean
  scheduledPlanId?: 'free' | 'starter' | 'pro' | 'max' | null
  revision?: number
  billingInterval?: 'monthly' | 'yearly' | null
}): Promise<void> {
  const db = getDatabase()
  const values = {
    accountId: input.accountId,
    planId: input.planId,
    status: input.status,
    billingInterval: input.billingInterval ?? (input.planId === 'free' ? null : 'monthly'),
    periodStart: input.periodStart ?? null,
    periodEnd: input.periodEnd ?? null,
    cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
    scheduledPlanId: input.scheduledPlanId ?? null,
    revision: input.revision ?? 0,
    updatedAt: new Date(),
  }
  await db
    .insert(schema.subscriptions)
    .values(values)
    .onConflictDoUpdate({ target: schema.subscriptions.accountId, set: values })
}

export function activePeriod(now = new Date(), days = 30): { start: Date; end: Date } {
  const start = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
  return { start, end }
}

/**
 * Explicit test-only commercial policy. It is never the shipped policy and its
 * values do not represent approved production pricing.
 */
export function testCommercialPolicy(
  overrides: Partial<CommercialUsagePolicy> = {},
): CommercialUsagePolicy {
  return {
    version: `test-policy-${globalThis.crypto.randomUUID()}`,
    enabled: true,
    unit: 'operation',
    reservationAmount: 1,
    operationCosts: {},
    planAllowances: { free: 2, starter: 5, pro: 10, max: 20 },
    outcomes: {
      success: 'settle',
      failure: 'release',
      cancelled: 'release',
      interrupted: 'release',
      unknownUsage: 'release',
    },
    periodMode: 'calendar-month',
    timezone: 'UTC',
    ...overrides,
  }
}

export async function readSubscription(accountId: string) {
  const db = getDatabase()
  const [row] = await db
    .select()
    .from(schema.subscriptions)
    .where(eq(schema.subscriptions.accountId, accountId))
    .limit(1)
  return row ?? null
}
