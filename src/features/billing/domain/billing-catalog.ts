import { PLAN_CATALOG, type BillingPeriod, type PlanId } from '@/features/pricing/pricing-content'
import type { Money } from './billing-schema'

/**
 * Prototype-only quantities and prices. These are demonstration fixtures from
 * the approved user billing artboards, not finalized commercial configuration.
 * F05 remains the owner of public plan identity, descriptions, and unresolved
 * public prices.
 */
export const BILLING_DEMO_MONTHLY_ALLOWANCE: Record<PlanId, number> = {
  free: 100,
  pro: 100,
  max: 250,
}

export const BILLING_DEMO_PRO_PRICE: Money = { amountMinor: 1900, currency: 'USD' }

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

export const PLAN_SELECTION_FEATURES: Record<PlanId, readonly string[]> = {
  free: [
    'Guided project discovery',
    'Tech stack selection',
    'Feature Canvas & PRD',
    'Acceptance criteria & Tasks',
  ],
  pro: [
    'Everything in Free',
    'Multiple active projects',
    'Project-level AI implementation',
    'Priority planning workflow',
  ],
  max: [
    'Everything in Pro',
    'Expanded project library',
    'Optional extra usage purchases',
    'Priority support queue',
  ],
}

export function getDemoMonthlyAllowance(planId: PlanId): number {
  return BILLING_DEMO_MONTHLY_ALLOWANCE[planId]
}

export function getExtraUsagePackage(packageId: string): ExtraUsagePackage | null {
  return EXTRA_USAGE_PACKAGES.find((item) => item.id === packageId) ?? null
}

export function isExtraUsagePlanEligible(planId: PlanId): boolean {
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
