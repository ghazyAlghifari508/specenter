import { getDemoMonthlyAllowance } from './billing-catalog'
import type {
  AccountBillingRecord,
  BillingPlanId,
  BillingSubscription,
  PaymentMethod,
  UsageBalance,
} from './billing-schema'

export const BILLING_DEMO_NOW = '2026-11-30T12:00:00.000Z'
const PRO_START = '2026-11-15T00:00:00.000Z'
const PRO_END = '2026-12-15T00:00:00.000Z'
const PRO_RESET = '2026-12-15T00:00:00.000Z'
const EXPIRED_END = '2026-11-15T00:00:00.000Z'

const DEMO_PAYMENT_METHOD: PaymentMethod = {
  id: 'pm-demo-visa-4242',
  type: 'card',
  brand: 'visa',
  maskedDigits: '4242',
  expiryMonth: 8,
  expiryYear: 2028,
  isDefault: true,
}

export type BillingFixtureScenario =
  | 'free'
  | 'pro-active'
  | 'max-active'
  | 'pro-ending'
  | 'pro-expired'
  | 'pro-empty-extra'
  | 'pro-monthly-exhausted'
  | 'pro-all-exhausted'
  | 'pro-usage-unavailable'
  | 'pro-scheduled-max'

function baseSubscription(
  planId: BillingPlanId,
  status: BillingSubscription['status'],
  options: {
    periodStart: string | null
    periodEnd: string | null
    cancelAtPeriodEnd: boolean
    scheduledPlanId: BillingPlanId | null
  },
): BillingSubscription {
  return {
    planId,
    status,
    billingInterval: status === 'free' ? null : 'monthly',
    periodStart: options.periodStart,
    periodEnd: options.periodEnd,
    cancelAtPeriodEnd: options.cancelAtPeriodEnd,
    scheduledPlanId: options.scheduledPlanId,
    revision: 0,
  }
}

function baseUsage(
  planId: BillingPlanId,
  options: {
    monthlyUsed: number
    extraGranted: number
    extraUsed: number
    monthlyResetAt: string | null
    status?: UsageBalance['status']
    periodId: string
  },
): UsageBalance {
  return {
    status: options.status ?? 'available',
    monthlyGranted: getDemoMonthlyAllowance(planId),
    monthlyUsed: options.monthlyUsed,
    monthlyResetAt: options.monthlyResetAt,
    extraGranted: options.extraGranted,
    extraUsed: options.extraUsed,
    periodId: options.periodId,
    revision: 0,
    consumedOperationIds: [],
  }
}

export function createFreeBillingRecord(
  accountId: string,
  updatedAt = BILLING_DEMO_NOW,
): AccountBillingRecord {
  return {
    version: 1,
    accountId,
    subscription: baseSubscription('free', 'free', {
      periodStart: null,
      periodEnd: null,
      cancelAtPeriodEnd: false,
      scheduledPlanId: null,
    }),
    usage: baseUsage('free', {
      monthlyUsed: 68,
      extraGranted: 0,
      extraUsed: 0,
      monthlyResetAt: '2026-12-01T00:00:00.000Z',
      periodId: '2026-11',
    }),
    paymentMethod: null,
    extraUsagePurchasing: 'available',
    transactions: [],
    quotes: [],
    payments: [],
    invoices: [],
    updatedAt,
  }
}

function proTransactions() {
  return [
    {
      id: 'tx-pro-nov',
      occurredAt: '2026-11-15T09:00:00.000Z',
      description: 'Pro — Monthly',
      kind: 'subscription-renewal' as const,
      amount: null,
      status: 'paid' as const,
      invoiceId: 'inv-pro-nov',
      invoiceAvailable: true,
    },
    {
      id: 'tx-extra-oct',
      occurredAt: '2026-10-15T09:00:00.000Z',
      description: '50 AI usage — One-time extra usage',
      kind: 'extra-usage' as const,
      amount: { amountMinor: 900, currency: 'USD' },
      status: 'paid' as const,
      invoiceId: 'inv-extra-oct',
      invoiceAvailable: true,
    },
    {
      id: 'tx-pro-sep',
      occurredAt: '2026-09-15T09:00:00.000Z',
      description: 'Pro — Monthly',
      kind: 'subscription-renewal' as const,
      amount: null,
      status: 'paid' as const,
      invoiceId: 'inv-pro-sep',
      invoiceAvailable: true,
    },
  ]
}

export function createBillingFixture(
  accountId: string,
  scenario: BillingFixtureScenario,
  updatedAt = BILLING_DEMO_NOW,
): AccountBillingRecord {
  if (scenario === 'free') {
    return createFreeBillingRecord(accountId, updatedAt)
  }

  if (scenario === 'pro-expired') {
    return {
      version: 1,
      accountId,
      subscription: baseSubscription('pro', 'expired', {
        periodStart: '2026-10-15T00:00:00.000Z',
        periodEnd: EXPIRED_END,
        cancelAtPeriodEnd: false,
        scheduledPlanId: null,
      }),
      usage: baseUsage('pro', {
        monthlyUsed: 80,
        extraGranted: 50,
        extraUsed: 0,
        monthlyResetAt: null,
        status: 'inactive',
        periodId: '2026-10',
      }),
      paymentMethod: null,
      extraUsagePurchasing: 'available',
      quotes: [],
      payments: [],
      invoices: [],
      transactions: [
        {
          id: 'tx-pro-expired',
          occurredAt: '2026-11-15T09:00:00.000Z',
          description: 'Pro — Monthly',
          kind: 'subscription-renewal',
          amount: null,
          status: 'expired',
          invoiceId: null,
          invoiceAvailable: false,
        },
        {
          id: 'tx-extra-expired-oct',
          occurredAt: '2026-10-15T09:00:00.000Z',
          description: '50 AI usage — One-time extra usage',
          kind: 'extra-usage',
          amount: { amountMinor: 900, currency: 'USD' },
          status: 'paid',
          invoiceId: 'inv-extra-expired-oct',
          invoiceAvailable: true,
        },
      ],
      updatedAt,
    }
  }

  const planId: BillingPlanId = scenario === 'max-active' ? 'max' : 'pro'
  const status = scenario === 'pro-ending' ? 'ending' : 'active'
  const cancelAtPeriodEnd = status === 'ending'
  const monthlyUsed = scenario === 'max-active' ? 120 : 80
  const extraGranted = scenario === 'pro-empty-extra' ? 0 : scenario === 'max-active' ? 100 : 50
  const extraUsed =
    scenario === 'pro-all-exhausted' ? 50 : scenario === 'pro-monthly-exhausted' ? 0 : 0
  const monthlyUsedForScenario =
    scenario === 'pro-monthly-exhausted' || scenario === 'pro-all-exhausted'
      ? getDemoMonthlyAllowance(planId)
      : monthlyUsed

  return {
    version: 1,
    accountId,
    subscription: baseSubscription(planId, status, {
      periodStart: PRO_START,
      periodEnd: PRO_END,
      cancelAtPeriodEnd,
      scheduledPlanId: scenario === 'pro-scheduled-max' ? 'max' : null,
    }),
    usage: baseUsage(planId, {
      monthlyUsed: monthlyUsedForScenario,
      extraGranted,
      extraUsed,
      monthlyResetAt: PRO_RESET,
      status: scenario === 'pro-usage-unavailable' ? 'unavailable' : 'available',
      periodId: '2026-11-15',
    }),
    paymentMethod: DEMO_PAYMENT_METHOD,
    extraUsagePurchasing: 'available',
    transactions: proTransactions(),
    quotes: [],
    payments: [],
    invoices: [],
    updatedAt,
  }
}

export function createProBillingRecord(accountId: string): AccountBillingRecord {
  return createBillingFixture(accountId, 'pro-active')
}

export function createMaxBillingRecord(accountId: string): AccountBillingRecord {
  return createBillingFixture(accountId, 'max-active')
}
