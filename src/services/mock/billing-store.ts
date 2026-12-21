import {
  AccountBillingRecordSchema,
  LegacyAccountSubscriptionSchema,
  type AccountBillingRecord,
  type BillingPlanId,
} from '@/features/billing/domain/billing-schema'
import { getDemoMonthlyAllowance } from '@/features/billing/domain/billing-catalog'
import { createFreeBillingRecord } from '@/features/billing/domain/billing-fixtures'
import { addUtcMonths } from '@/features/billing/domain/usage-policy'

/**
 * F19 reuses the F18 account-subscription storage key as the single canonical
 * account-scoped billing database. Records are normalized on read so earlier
 * minimal subscription fixtures keep working.
 */
export const BILLING_STORAGE_KEY = 'specenter.mock-account-subscriptions.v1'

interface BillingEnvelope {
  version: 1
  accounts: Record<string, unknown>
}

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function parseEnvelope(raw: string | null): BillingEnvelope | null {
  if (!raw) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    const envelope = parsed as { version?: unknown; accounts?: unknown }
    if (
      envelope.version !== 1 ||
      typeof envelope.accounts !== 'object' ||
      envelope.accounts === null ||
      Array.isArray(envelope.accounts)
    ) {
      return null
    }
    return { version: 1, accounts: envelope.accounts as Record<string, unknown> }
  } catch {
    return null
  }
}

function planForLegacyStatus(
  planId: BillingPlanId,
  status: 'active' | 'none' | 'canceled' | 'past_due' | 'free' | 'ending' | 'expired',
): BillingPlanId {
  if (status === 'none' || status === 'free') {
    return 'free'
  }
  return planId
}

export function billingRecordFromLegacySubscription(
  accountId: string,
  legacy: ReturnType<typeof LegacyAccountSubscriptionSchema.parse>,
): AccountBillingRecord {
  const status =
    legacy.status === 'active'
      ? 'active'
      : legacy.status === 'ending'
        ? 'ending'
        : legacy.status === 'expired'
          ? 'expired'
          : legacy.status === 'canceled'
            ? 'ending'
            : legacy.status === 'past_due'
              ? 'expired'
              : 'free'
  const planId = planForLegacyStatus(legacy.plan, legacy.status)
  const periodStart =
    status === 'active' || status === 'ending' ? addUtcMonths(legacy.updatedAt, 0) : null
  const periodEnd =
    status === 'active' || status === 'ending' ? addUtcMonths(legacy.updatedAt, 1) : null
  const entitlementActive = status === 'active' || status === 'ending'

  return {
    version: 1,
    accountId,
    subscription: {
      planId,
      status,
      billingInterval: legacy.billingPeriod,
      periodStart,
      periodEnd,
      cancelAtPeriodEnd: status === 'ending',
      scheduledPlanId: null,
      revision: 0,
    },
    usage: {
      status: status === 'expired' ? 'inactive' : 'available',
      monthlyGranted: getDemoMonthlyAllowance(planId),
      monthlyUsed: 0,
      monthlyResetAt:
        entitlementActive || planId === 'free' ? addUtcMonths(legacy.updatedAt, 1) : null,
      extraGranted: 0,
      extraUsed: 0,
      periodId: 'legacy-period',
      revision: 0,
      consumedOperationIds: [],
    },
    paymentMethod: null,
    extraUsagePurchasing: 'available',
    transactions: [],
    quotes: [],
    payments: [],
    invoices: [],
    updatedAt: legacy.updatedAt,
  }
}

function normalizeEntry(accountId: string, raw: unknown): AccountBillingRecord | null {
  const billing = AccountBillingRecordSchema.safeParse(raw)
  if (billing.success && billing.data.accountId === accountId) {
    return billing.data
  }
  const legacy = LegacyAccountSubscriptionSchema.safeParse(raw)
  if (legacy.success && legacy.data.accountId === accountId) {
    return billingRecordFromLegacySubscription(accountId, legacy.data)
  }
  return null
}

export function readBillingRecord(accountId: string): AccountBillingRecord | null {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return null
  }
  let raw: string | null
  try {
    raw = storage.getItem(BILLING_STORAGE_KEY)
  } catch {
    return null
  }
  const envelope = parseEnvelope(raw)
  if (!envelope) {
    return null
  }
  const entry = envelope.accounts[accountId]
  return entry === undefined ? null : normalizeEntry(accountId, entry)
}

/** Read the canonical record, falling back to a non-persisted Free record. */
export function readBillingRecordWithDefault(
  accountId: string,
  updatedAt = new Date().toISOString(),
): AccountBillingRecord {
  return readBillingRecord(accountId) ?? createFreeBillingRecord(accountId, updatedAt)
}

export function writeBillingRecord(record: AccountBillingRecord): boolean {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return false
  }
  let raw: string | null = null
  try {
    raw = storage.getItem(BILLING_STORAGE_KEY)
  } catch {
    return false
  }
  const envelope = parseEnvelope(raw) ?? { version: 1 as const, accounts: {} }
  try {
    storage.setItem(
      BILLING_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        accounts: { ...envelope.accounts, [record.accountId]: record },
      }),
    )
    return true
  } catch {
    return false
  }
}

export interface BillingDeletionSnapshot {
  previousRaw: string | null
  removed: boolean
}

export function deleteBillingRecordForAccount(accountId: string): BillingDeletionSnapshot {
  const storage = getSafeLocalStorage()
  if (!storage) {
    throw new Error('billing-storage-unavailable')
  }
  const previousRaw = storage.getItem(BILLING_STORAGE_KEY)
  if (previousRaw === null) {
    return { previousRaw: null, removed: false }
  }
  const envelope = parseEnvelope(previousRaw)
  if (!envelope) {
    throw new Error('billing-storage-unreadable')
  }
  if (envelope.accounts[accountId] === undefined) {
    return { previousRaw, removed: false }
  }
  const remainingAccounts = Object.fromEntries(
    Object.entries(envelope.accounts).filter(([key]) => key !== accountId),
  )
  storage.setItem(BILLING_STORAGE_KEY, JSON.stringify({ version: 1, accounts: remainingAccounts }))
  return { previousRaw, removed: true }
}

export function restoreBillingRaw(raw: string | null): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    throw new Error('billing-storage-unavailable')
  }
  if (raw === null) {
    storage.removeItem(BILLING_STORAGE_KEY)
    return
  }
  storage.setItem(BILLING_STORAGE_KEY, raw)
}

export function clearBillingStoreForTests(): void {
  const storage = getSafeLocalStorage()
  storage?.removeItem(BILLING_STORAGE_KEY)
}
