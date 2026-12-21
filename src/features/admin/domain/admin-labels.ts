import type { BillingPlanId, SubscriptionLifecycle } from '@/features/billing/domain/billing-schema'
import type { AdminAccountStatus, AdminSubscriptionSource } from './admin-schema'

export const ADMIN_PLAN_LABELS: Record<BillingPlanId, string> = {
  free: 'Free',
  starter: 'Starter',
  pro: 'Pro',
  max: 'Max',
}

export const ADMIN_ACCOUNT_STATUS_LABELS: Record<AdminAccountStatus, string> = {
  active: 'Active',
  suspended: 'Suspended',
  banned: 'Banned',
}

export const ADMIN_SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionLifecycle, string> = {
  free: 'Free',
  active: 'Active',
  ending: 'Ending',
  expired: 'Expired',
}

export const ADMIN_SUBSCRIPTION_SOURCE_LABELS: Record<AdminSubscriptionSource, string> = {
  paid: 'Paid',
  free: 'Free',
  granted: 'Granted',
}

export const ADMIN_INTERVAL_LABELS: Record<'monthly' | 'yearly', string> = {
  monthly: 'Monthly',
  yearly: 'Yearly',
}

export const ADMIN_RESTRICTION_KIND_LABELS: Record<'suspended' | 'banned', string> = {
  suspended: 'Suspended',
  banned: 'Banned',
}
