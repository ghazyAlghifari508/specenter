import { PLAN_CATALOG, PLAN_ORDER, type BillingPeriod } from '@/features/pricing/pricing-content'
import type { BillingPlanId, Money } from './billing-schema'

/**
 * Prototype-only quantities. These are demonstration fixtures from the approved
 * user billing artboards, not finalized commercial configuration. F05 remains
 * the owner of public plan identity, descriptions, and prices.
 */
export const BILLING_DEMO_MONTHLY_ALLOWANCE: Record<BillingPlanId, number> = {
  free: 100,
  starter: 100,
  pro: 100,
  max: 250,
}

/** Plan universe of the mock billing prototype; same order as public pricing. */
export const BILLING_PLAN_ORDER: readonly BillingPlanId[] = PLAN_ORDER

/** Subscription amount charged for a plan and interval, from the shared pricing catalog. */
export function getPlanSubscriptionPrice(planId: BillingPlanId, interval: BillingPeriod): Money {
  const amount =
    interval === 'yearly'
      ? PLAN_CATALOG[planId].pricing.annual
      : PLAN_CATALOG[planId].pricing.monthly
  return { amountMinor: Math.round(amount * 100), currency: 'USD' }
}

export interface ExtraUsagePackage {
  id: string
  quantity: number
  price: Money
  demo: true
}

export const EXTRA_USAGE_PACKAGES: readonly ExtraUsagePackage[] = [
  { id: 'extra-usage-50', quantity: 50, price: { amountMinor: 900, currency: 'USD' }, demo: true },
  {
    id: 'extra-usage-100',
    quantity: 100,
    price: { amountMinor: 1600, currency: 'USD' },
    demo: true,
  },
  {
    id: 'extra-usage-250',
    quantity: 250,
    price: { amountMinor: 3500, currency: 'USD' },
    demo: true,
  },
]

export const DEFAULT_EXTRA_USAGE_PACKAGE_ID = 'extra-usage-100'

export function getDemoMonthlyAllowance(planId: BillingPlanId): number {
  return BILLING_DEMO_MONTHLY_ALLOWANCE[planId]
}

export function getExtraUsagePackage(packageId: string): ExtraUsagePackage | null {
  return EXTRA_USAGE_PACKAGES.find((item) => item.id === packageId) ?? null
}

export function isExtraUsagePlanEligible(planId: BillingPlanId): boolean {
  return PLAN_CATALOG[planId].extraUsageEligible
}

export function formatBillingInterval(interval: BillingPeriod | null): string {
  if (interval === 'monthly') {
    return 'Monthly subscription'
  }
  if (interval === 'yearly') {
    return 'Yearly subscription'
  }
  return 'Subscription'
}

export function formatMoney(money: Money | null): string {
  if (!money) {
    return '—'
  }
  const major = Math.floor(money.amountMinor / 100)
  const cents = String(money.amountMinor % 100).padStart(2, '0')
  if (money.currency === 'USD') {
    return `$${major}.${cents}`
  }
  return `${money.currency} ${major}.${cents}`
}
