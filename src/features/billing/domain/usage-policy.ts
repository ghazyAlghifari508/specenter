import { isExtraUsagePlanEligible } from './billing-catalog'
import {
  hasActivePaidEntitlement,
  type AccountBillingRecord,
  type BillingPlanId,
  type UsageBalance,
} from './billing-schema'

export interface UsageNumbers {
  monthlyGranted: number
  monthlyUsed: number
  monthlyRemaining: number
  monthlyPercent: number | null
  extraGranted: number
  extraUsed: number
  extraRemaining: number
  extraPercent: number | null
}

export type UsageDecision =
  | { allowed: true }
  | { allowed: false; reason: 'insufficient-usage' | 'usage-unavailable' | 'inactive-entitlement' }

export type UsageAllocation =
  | {
      allowed: true
      monthlyAllocation: number
      extraAllocation: number
      monthlyRemainingAfter: number
      extraRemainingAfter: number
    }
  | { allowed: false; reason: 'invalid-amount' | 'insufficient-usage' | 'inactive-entitlement' }

function isNonNegativeInteger(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value >= 0
}

/**
 * Percentages represent consumed allowance, never remaining allowance. A zero
 * grant has no meaningful percentage and returns null rather than dividing.
 */
export function computeUsageNumbers(usage: UsageBalance): UsageNumbers | null {
  if (usage.status !== 'available') {
    return null
  }
  if (
    !isNonNegativeInteger(usage.monthlyGranted) ||
    !isNonNegativeInteger(usage.monthlyUsed) ||
    !isNonNegativeInteger(usage.extraGranted) ||
    !isNonNegativeInteger(usage.extraUsed) ||
    usage.monthlyUsed > usage.monthlyGranted ||
    usage.extraUsed > usage.extraGranted
  ) {
    return null
  }

  const monthlyPercent =
    usage.monthlyGranted === 0
      ? null
      : Math.min(100, Math.max(0, Math.round((usage.monthlyUsed / usage.monthlyGranted) * 100)))
  const extraPercent =
    usage.extraGranted === 0
      ? null
      : Math.min(100, Math.max(0, Math.round((usage.extraUsed / usage.extraGranted) * 100)))

  return {
    monthlyGranted: usage.monthlyGranted,
    monthlyUsed: usage.monthlyUsed,
    monthlyRemaining: usage.monthlyGranted - usage.monthlyUsed,
    monthlyPercent,
    extraGranted: usage.extraGranted,
    extraUsed: usage.extraUsed,
    extraRemaining: usage.extraGranted - usage.extraUsed,
    extraPercent,
  }
}

export function canUseExtraUsage(billing: AccountBillingRecord): boolean {
  return (
    // Legacy records predate the explicit flag; only an explicit
    // `unavailable` (canonical backend while top-ups are unapproved) disables it.
    billing.extraUsagePurchasing !== 'unavailable' &&
    billing.usage.status === 'available' &&
    hasActivePaidEntitlement(billing.subscription) &&
    isExtraUsagePlanEligible(billing.subscription.planId)
  )
}

export function resolveUsageDecision(
  billing: AccountBillingRecord,
  requestedAmount = 0,
): UsageDecision {
  if (billing.usage.status === 'unavailable') {
    return { allowed: false, reason: 'usage-unavailable' }
  }
  if (
    billing.usage.status === 'inactive' ||
    (billing.subscription.planId !== 'free' && !hasActivePaidEntitlement(billing.subscription))
  ) {
    return { allowed: false, reason: 'inactive-entitlement' }
  }
  if (requestedAmount <= 0) {
    return { allowed: true }
  }
  const numbers = computeUsageNumbers(billing.usage)
  if (!numbers) {
    return { allowed: false, reason: 'usage-unavailable' }
  }
  const allocation = allocateUsage({
    requested: requestedAmount,
    monthlyRemaining: numbers.monthlyRemaining,
    extraRemaining: numbers.extraRemaining,
    extraEligible: canUseExtraUsage(billing),
  })
  return allocation.allowed
    ? { allowed: true }
    : {
        allowed: false,
        reason:
          allocation.reason === 'insufficient-usage' ? 'insufficient-usage' : 'usage-unavailable',
      }
}

/**
 * Monthly-first allocation. A request larger than all eligible remaining usage
 * is rejected completely; no partial deduction is returned.
 */
export function allocateUsage(input: {
  requested: number
  monthlyRemaining: number
  extraRemaining: number
  extraEligible: boolean
}): UsageAllocation {
  const { requested, monthlyRemaining, extraRemaining, extraEligible } = input
  if (
    !isNonNegativeInteger(requested) ||
    requested <= 0 ||
    !isNonNegativeInteger(monthlyRemaining) ||
    !isNonNegativeInteger(extraRemaining)
  ) {
    return { allowed: false, reason: 'invalid-amount' }
  }

  const eligibleExtra = extraEligible ? extraRemaining : 0
  if (requested > monthlyRemaining + eligibleExtra) {
    return { allowed: false, reason: 'insufficient-usage' }
  }

  const monthlyAllocation = Math.min(monthlyRemaining, requested)
  const extraAllocation = requested - monthlyAllocation
  return {
    allowed: true,
    monthlyAllocation,
    extraAllocation,
    monthlyRemainingAfter: monthlyRemaining - monthlyAllocation,
    extraRemainingAfter: eligibleExtra - extraAllocation,
  }
}

export function addUtcMonths(isoDate: string, months: number): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return isoDate
  }
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(day, lastDay))
  return date.toISOString()
}

export function monthPeriodId(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return 'unknown-period'
  }
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

/**
 * Idempotent prototype monthly reset. The unused monthly amount is discarded;
 * extra usage is never increased or reduced by the reset. Moving the reset
 * boundary forward prevents the same period from granting twice on reload.
 */
export function applyMonthlyReset(
  usage: UsageBalance,
  options: {
    now: Date
    planId: BillingPlanId
    allowance: number
    entitlementActive: boolean
  },
): UsageBalance {
  const { now, planId, allowance, entitlementActive } = options
  if (usage.status !== 'available' || !usage.monthlyResetAt) {
    return usage
  }
  const resetAt = new Date(usage.monthlyResetAt)
  if (Number.isNaN(resetAt.getTime()) || now < resetAt) {
    return usage
  }

  let nextReset = resetAt
  while (nextReset <= now) {
    nextReset = new Date(addUtcMonths(nextReset.toISOString(), 1))
  }

  return {
    ...usage,
    monthlyGranted: entitlementActive || planId === 'free' ? allowance : 0,
    monthlyUsed: 0,
    monthlyResetAt: nextReset.toISOString(),
    periodId: monthPeriodId(resetAt.toISOString()),
    revision: usage.revision + 1,
  }
}

export type AiOperationClass = 'ai-assisted' | 'manual' | 'local-deterministic'

export interface AiOperationClassification {
  id: string
  classification: AiOperationClass
  /** No production per-operation cost is configured in F19. */
  configuredDemoAmount: null
}

export const AI_OPERATION_CLASSIFICATION: readonly AiOperationClassification[] = [
  { id: 'discovery-analysis', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'discovery-revision', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'tech-stack-recommendation', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'tech-stack-revision', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'feature-canvas-generation', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'feature-canvas-revision', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'prd-generation', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'prd-assistant-revision', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'ac-generation', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'ac-missing-generation', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'ac-assistant-revision', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'task-generation', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'task-assistant-revision', classification: 'ai-assisted', configuredDemoAmount: null },
  { id: 'proposal-review', classification: 'local-deterministic', configuredDemoAmount: null },
  { id: 'artifact-export', classification: 'local-deterministic', configuredDemoAmount: null },
]

export function findAiOperationClassification(
  operationId: string,
): AiOperationClassification | null {
  return AI_OPERATION_CLASSIFICATION.find((item) => item.id === operationId) ?? null
}

export type UsageLimitRecovery =
  | { kind: 'paid'; monthlyResetAt: string | null }
  | { kind: 'free' }
  | { kind: 'expired' }
  | { kind: 'unconfigured' }
  | { kind: 'unavailable' }

export function resolveUsageLimitRecovery(billing: AccountBillingRecord): UsageLimitRecovery {
  if (billing.usage.status === 'unavailable') {
    return { kind: 'unavailable' }
  }
  if (billing.usage.status === 'unconfigured') {
    return { kind: 'unconfigured' }
  }
  if (billing.subscription.status === 'expired') {
    return { kind: 'expired' }
  }
  if (canUseExtraUsage(billing)) {
    return {
      kind: 'paid',
      monthlyResetAt: billing.usage.monthlyResetAt,
    }
  }
  return { kind: 'free' }
}
