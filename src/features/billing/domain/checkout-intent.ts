import { z } from 'zod'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'
import { getExtraUsagePackage } from './billing-catalog'
import type { AccountBillingRecord, BillingInterval } from './billing-schema'
import { hasActivePaidEntitlement, MoneySchema, type BillingPlanId } from './billing-schema'
import { canUseExtraUsage } from './usage-policy'

export const CHECKOUT_INTENT_STORAGE_KEY = 'specenter.checkout-intent.v1'

export const CheckoutPurposeSchema = z.enum(['subscribe', 'upgrade', 'renew', 'extra-usage'])
export type CheckoutPurpose = z.infer<typeof CheckoutPurposeSchema>

export const CheckoutIntentSchema = z
  .object({
    version: z.literal(1),
    id: z.string().min(1),
    accountId: z.string().min(1),
    purpose: CheckoutPurposeSchema,
    subscriptionRevision: z.number().int().min(0),
    targetPlanId: z.enum(['starter', 'pro', 'max']).nullable(),
    billingInterval: z.enum(['monthly', 'yearly']).nullable(),
    extraUsagePackageId: z.string().min(1).nullable(),
    extraUsageQuantity: z.number().int().positive().nullable(),
    demoQuote: MoneySchema.nullable(),
    returnDestination: z.string().min(1),
    createdAt: z.string(),
  })
  .superRefine((intent, context) => {
    if (intent.purpose === 'extra-usage') {
      if (!intent.extraUsagePackageId || !intent.demoQuote) {
        context.addIssue({
          code: 'custom',
          message: 'Extra usage intents require a package and demo quote.',
        })
      }
      if (intent.targetPlanId !== null) {
        context.addIssue({ code: 'custom', message: 'Extra usage cannot target a plan.' })
      }
      return
    }
    if (!intent.targetPlanId) {
      context.addIssue({ code: 'custom', message: 'Plan intents require a target plan.' })
    }
    if (intent.extraUsagePackageId !== null) {
      context.addIssue({ code: 'custom', message: 'Plan intents cannot include extra usage.' })
    }
  })
export type CheckoutIntent = z.infer<typeof CheckoutIntentSchema>

export type CheckoutIntentFailure =
  | 'invalid-purpose'
  | 'ineligible-account'
  | 'invalid-target-plan'
  | 'invalid-package'
  | 'stale-subscription'
  | 'storage'

export class CheckoutIntentError extends Error {
  readonly reason: CheckoutIntentFailure

  constructor(reason: CheckoutIntentFailure) {
    super(`Checkout intent rejected: ${reason}`)
    this.name = 'CheckoutIntentError'
    this.reason = reason
  }
}

function getCheckoutStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

const PLAN_RANK: Record<BillingPlanId, number> = { free: 0, starter: 1, pro: 2, max: 3 }
let checkoutSequence = 0

function resolveReturnDestination(raw: string | undefined): string {
  return sanitizeInternalRedirect(raw) ?? '/settings/billing'
}

export type CreateCheckoutIntentRequest =
  | {
      accountId: string
      purpose: 'extra-usage'
      packageId: string
      expectedSubscriptionRevision: number
      returnDestination?: string
    }
  | {
      accountId: string
      purpose: 'subscribe' | 'upgrade' | 'renew'
      targetPlanId: 'starter' | 'pro' | 'max'
      billingInterval: BillingInterval | null
      expectedSubscriptionRevision: number
      returnDestination?: string
    }

export function createCheckoutIntent(input: {
  billing: AccountBillingRecord
  request: CreateCheckoutIntentRequest
  now?: Date
}): CheckoutIntent {
  const { billing, request } = input
  if (billing.accountId !== request.accountId) {
    throw new CheckoutIntentError('ineligible-account')
  }
  if (billing.subscription.revision !== request.expectedSubscriptionRevision) {
    throw new CheckoutIntentError('stale-subscription')
  }
  const createdAt = (input.now ?? new Date()).toISOString()
  const base = {
    version: 1 as const,
    accountId: request.accountId,
    subscriptionRevision: billing.subscription.revision,
    returnDestination: resolveReturnDestination(request.returnDestination),
    createdAt,
  }

  if (request.purpose === 'extra-usage') {
    if (!canUseExtraUsage(billing)) {
      throw new CheckoutIntentError('ineligible-account')
    }
    const extraPackage = getExtraUsagePackage(request.packageId)
    if (!extraPackage) {
      throw new CheckoutIntentError('invalid-package')
    }
    return {
      ...base,
      id: `checkout-${request.accountId}-extra-usage-${Date.now().toString(36)}-${++checkoutSequence}`,
      purpose: 'extra-usage',
      targetPlanId: null,
      billingInterval: null,
      extraUsagePackageId: extraPackage.id,
      extraUsageQuantity: extraPackage.quantity,
      demoQuote: extraPackage.price,
    }
  }

  const target = request.targetPlanId
  const current = billing.subscription
  const targetIsPaid = target === 'starter' || target === 'pro' || target === 'max'
  if (!targetIsPaid) {
    throw new CheckoutIntentError('invalid-target-plan')
  }

  if (request.purpose === 'renew') {
    if (current.status !== 'expired' || current.planId !== target) {
      throw new CheckoutIntentError('ineligible-account')
    }
  } else if (request.purpose === 'subscribe') {
    if (current.status !== 'free' && current.status !== 'expired') {
      throw new CheckoutIntentError('ineligible-account')
    }
    if (PLAN_RANK[target] <= PLAN_RANK[current.planId] && current.status === 'free') {
      throw new CheckoutIntentError('invalid-target-plan')
    }
  } else {
    const canUpgrade = hasActivePaidEntitlement(current) || current.planId === 'starter'
    if (!canUpgrade || current.status !== 'active' || current.scheduledPlanId !== null) {
      throw new CheckoutIntentError('ineligible-account')
    }
    if (PLAN_RANK[target] <= PLAN_RANK[current.planId]) {
      throw new CheckoutIntentError('invalid-target-plan')
    }
  }

  return {
    ...base,
    id: `checkout-${request.accountId}-${request.purpose}-${Date.now().toString(36)}-${++checkoutSequence}`,
    purpose: request.purpose,
    targetPlanId: target,
    billingInterval: request.billingInterval,
    extraUsagePackageId: null,
    extraUsageQuantity: null,
    demoQuote: null,
  }
}

export function writeCheckoutIntent(intent: CheckoutIntent): void {
  const storage = getCheckoutStorage()
  if (!storage) {
    throw new CheckoutIntentError('storage')
  }
  try {
    storage.setItem(CHECKOUT_INTENT_STORAGE_KEY, JSON.stringify(intent))
  } catch {
    throw new CheckoutIntentError('storage')
  }
}

export function readCheckoutIntent(accountId: string): CheckoutIntent | null {
  const storage = getCheckoutStorage()
  if (!storage) {
    return null
  }
  try {
    const raw = storage.getItem(CHECKOUT_INTENT_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    const intent = CheckoutIntentSchema.safeParse(parsed)
    if (!intent.success || intent.data.accountId !== accountId) {
      return null
    }
    return intent.data
  } catch {
    return null
  }
}

export function clearCheckoutIntent(): void {
  const storage = getCheckoutStorage()
  storage?.removeItem(CHECKOUT_INTENT_STORAGE_KEY)
}

/**
 * A fresh identity for an explicit retry after a terminal payment outcome.
 *
 * Idempotency is preserved within one checkout attempt (double clicks reuse the
 * same intent id), but a deliberate retry after failure/expiry must not revive
 * the same terminal payment order.
 */
export function refreshCheckoutIntent(intent: CheckoutIntent, now = new Date()): CheckoutIntent {
  return {
    ...intent,
    id: `checkout-${intent.accountId}-${intent.purpose}-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now.toISOString(),
  }
}
