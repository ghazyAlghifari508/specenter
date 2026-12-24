import { z } from 'zod'
import type { PlanId } from '@/features/pricing/pricing-content'
import {
  writeBillingRecord,
  readBillingRecord,
  billingRecordFromLegacySubscription,
  BILLING_STORAGE_KEY,
} from '@/services/mock/billing-store'

/**
 * F18 compatibility projection over the canonical F19 account billing record.
 * The account-deletion notice reads the same persisted billing state as Plan &
 * Billing; this module never owns a second subscription database.
 */
export const MOCK_ACCOUNT_SUBSCRIPTIONS_STORAGE_KEY = BILLING_STORAGE_KEY

export const AccountSubscriptionSchema = z.object({
  accountId: z.string().min(1),
  plan: z.enum(['free', 'starter', 'pro', 'max']),
  status: z.enum(['active', 'none', 'canceled', 'past_due', 'free', 'ending', 'expired']),
  billingPeriod: z.enum(['monthly', 'yearly']).nullable(),
  updatedAt: z.string(),
})
export type AccountSubscription = z.infer<typeof AccountSubscriptionSchema>

/** The F18 deletion notice treats ending subscriptions as still entitled. */
export function hasActivePaidSubscription(
  subscription: AccountSubscription | null,
): subscription is AccountSubscription {
  return (
    subscription !== null &&
    (subscription.status === 'active' || subscription.status === 'ending') &&
    (subscription.plan === 'pro' || subscription.plan === 'max')
  )
}

export function readAccountSubscription(accountId: string): AccountSubscription | null {
  const record = readBillingRecord(accountId)
  if (!record) {
    return null
  }
  const status =
    record.subscription.status === 'active'
      ? 'active'
      : record.subscription.status === 'ending'
        ? 'active'
        : record.subscription.status === 'expired'
          ? 'expired'
          : 'none'
  return {
    accountId: record.accountId,
    plan: record.subscription.planId,
    status,
    billingPeriod: record.subscription.billingInterval,
    updatedAt: record.updatedAt,
  }
}

/** Deterministic integration helper used by F18/F19 tests and fixtures. */
export function writeMockAccountSubscription(subscription: AccountSubscription): boolean {
  return writeBillingRecord(
    billingRecordFromLegacySubscription(subscription.accountId, subscription),
  )
}

export function createActiveSubscriptionFixture(
  accountId: string,
  plan: Extract<PlanId, 'pro' | 'max'> = 'pro',
): AccountSubscription {
  return {
    accountId,
    plan,
    status: 'active',
    billingPeriod: 'monthly',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}
