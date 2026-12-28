import type {
  AccountBillingRecord,
  BillingSubscription,
} from '@/features/billing/domain/billing-schema'
import { PLAN_CATALOG, type PlanId } from '@/features/pricing/pricing-content'

export interface ProjectLimitState {
  planId: PlanId
  planName: string
  limit: number
  projectCount: number
  reached: boolean
}

/**
 * Mirrors the server's effective-plan rule: only active or ending paid
 * subscriptions grant paid capacity. Free and expired accounts use Free.
 */
export function resolveEffectivePlanId(
  subscription: Pick<BillingSubscription, 'planId' | 'status'>,
): PlanId {
  return subscription.status === 'active' || subscription.status === 'ending'
    ? subscription.planId
    : 'free'
}

/**
 * Resolves the client-side project-creation limit from canonical billing and
 * the non-deleted project library (active and archived projects both count).
 * Returns null for unlimited plans or when either source is unavailable.
 */
export function resolveProjectLimit(
  billing: Pick<AccountBillingRecord, 'subscription'> | null | undefined,
  projectCount: number | null | undefined,
): ProjectLimitState | null {
  if (!billing || projectCount === null || projectCount === undefined) {
    return null
  }

  const planId = resolveEffectivePlanId(billing.subscription)
  const limit = PLAN_CATALOG[planId].projectLimit
  if (limit === null) {
    return null
  }

  return {
    planId,
    planName: PLAN_CATALOG[planId].name,
    limit,
    projectCount: Math.max(0, projectCount),
    reached: projectCount >= limit,
  }
}

export function formatProjectLimitDescription(limit: ProjectLimitState): string {
  const projectLabel = limit.limit === 1 ? 'project' : 'projects'
  return `Your ${limit.planName} plan allows ${limit.limit} ${projectLabel}. Delete a project or upgrade your plan to create another.`
}
