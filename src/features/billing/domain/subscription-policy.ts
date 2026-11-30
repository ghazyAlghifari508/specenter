import type { PlanId } from '@/features/pricing/pricing-content'
import {
  hasActivePaidEntitlement,
  type BillingSubscription,
  type UsageBalance,
} from './billing-schema'

const PLAN_RANK: Record<PlanId, number> = { free: 0, pro: 1, max: 2 }

export type PlanAction = 'current' | 'upgrade' | 'downgrade' | 'renew' | 'unavailable'

export function getPlanAction(subscription: BillingSubscription, targetPlanId: PlanId): PlanAction {
  if (subscription.status === 'expired') {
    if (targetPlanId === subscription.planId) {
      return 'renew'
    }
    return PLAN_RANK[targetPlanId] > PLAN_RANK[subscription.planId] ? 'upgrade' : 'downgrade'
  }
  if (subscription.status === 'ending') {
    return targetPlanId === subscription.planId ? 'current' : 'unavailable'
  }
  if (targetPlanId === subscription.planId) {
    return 'current'
  }
  return PLAN_RANK[targetPlanId] > PLAN_RANK[subscription.planId] ? 'upgrade' : 'downgrade'
}

export function isSubscriptionPeriodOver(subscription: BillingSubscription, now: Date): boolean {
  if (!subscription.periodEnd) {
    return false
  }
  if (subscription.status !== 'active' && subscription.status !== 'ending') {
    return false
  }
  const end = new Date(subscription.periodEnd)
  return !Number.isNaN(end.getTime()) && now >= end
}

export function expireSubscriptionAtBoundary(
  subscription: BillingSubscription,
  usage: UsageBalance,
  now: Date,
): { subscription: BillingSubscription; usage: UsageBalance } {
  if (!isSubscriptionPeriodOver(subscription, now)) {
    return { subscription, usage }
  }
  return {
    subscription: {
      ...subscription,
      status: 'expired',
      cancelAtPeriodEnd: false,
      scheduledPlanId: null,
      revision: subscription.revision + 1,
    },
    usage: {
      ...usage,
      status: 'inactive',
      revision: usage.revision + 1,
    },
  }
}

export function cancelSubscriptionAtPeriodEnd(
  subscription: BillingSubscription,
): BillingSubscription | null {
  if (!hasActivePaidEntitlement(subscription) || subscription.status === 'ending') {
    return null
  }
  return {
    ...subscription,
    status: 'ending',
    cancelAtPeriodEnd: true,
    scheduledPlanId: null,
    revision: subscription.revision + 1,
  }
}

export function resumeSubscription(
  subscription: BillingSubscription,
  now: Date,
): BillingSubscription | null {
  if (subscription.status !== 'ending' || !subscription.periodEnd) {
    return null
  }
  const end = new Date(subscription.periodEnd)
  if (Number.isNaN(end.getTime()) || now >= end) {
    return null
  }
  return {
    ...subscription,
    status: 'active',
    cancelAtPeriodEnd: false,
    scheduledPlanId: null,
    revision: subscription.revision + 1,
  }
}

export function scheduleDowngrade(
  subscription: BillingSubscription,
  targetPlanId: PlanId,
): BillingSubscription | null {
  if (subscription.status !== 'active' || subscription.scheduledPlanId !== null) {
    return null
  }
  if (PLAN_RANK[targetPlanId] >= PLAN_RANK[subscription.planId]) {
    return null
  }
  return {
    ...subscription,
    scheduledPlanId: targetPlanId,
    cancelAtPeriodEnd: false,
    revision: subscription.revision + 1,
  }
}

export function describeSubscription(subscription: BillingSubscription): string {
  if (subscription.status === 'free') {
    return 'Free plan'
  }
  if (subscription.status === 'expired') {
    return `${subscription.planId === 'max' ? 'Max' : 'Pro'} (Expired)`
  }
  if (subscription.status === 'ending') {
    return `${subscription.planId === 'max' ? 'Max' : 'Pro'} — Won't renew`
  }
  return subscription.planId === 'max' ? 'Max' : 'Pro'
}

export function formatBillingDate(isoDate: string | null): string | null {
  if (!isoDate) {
    return null
  }
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return null
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function formatShortBillingDate(isoDate: string | null): string | null {
  if (!isoDate) {
    return null
  }
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return null
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
