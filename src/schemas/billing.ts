import { z } from 'zod'
import { PLAN_IDS } from '@/features/pricing/pricing-content'

/**
 * Shared P12 billing contracts.
 *
 * Client-safe: consumed by the browser adapter and by server-only billing
 * modules. Never contains credentials, provider payloads or internal policy
 * implementation details.
 */

export const BillingPlanIdSchema = z.enum(PLAN_IDS)
export type BillingPlanId = z.infer<typeof BillingPlanIdSchema>

export const BillingIntervalSchema = z.enum(['monthly', 'yearly'])
export type BillingInterval = z.infer<typeof BillingIntervalSchema>

/** Effective subscription state resolved from canonical server data. */
export const EffectiveSubscriptionSchema = z.object({
  /** Plan identity of the current subscription (kept for expired display). */
  planId: BillingPlanIdSchema,
  /** Plan actually governing entitlements right now. */
  effectivePlanId: BillingPlanIdSchema,
  status: z.enum(['free', 'active', 'ending', 'expired']),
  billingInterval: BillingIntervalSchema.nullable(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  cancelAtPeriodEnd: z.boolean(),
  scheduledPlanId: BillingPlanIdSchema.nullable(),
  revision: z.number().int().min(0),
  paidEntitlementActive: z.boolean(),
})
export type EffectiveSubscription = z.infer<typeof EffectiveSubscriptionSchema>

/**
 * Commercial usage presentation. `unconfigured` is honest: no approved
 * allowance exists, which is never rendered as unlimited or as zero.
 */
export const CommercialUsageSummarySchema = z.object({
  status: z.enum(['available', 'unconfigured', 'inactive']),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  allowance: z.number().int().min(0).nullable(),
  consumed: z.number().int().min(0),
  reserved: z.number().int().min(0),
  remaining: z.number().int().min(0).nullable(),
  policyVersion: z.string().nullable(),
})
export type CommercialUsageSummary = z.infer<typeof CommercialUsageSummarySchema>

/** Factual provider measurement aggregate (tokens), separate from commercial usage. */
export const ProviderUsageSummarySchema = z.object({
  recordCount: z.number().int().min(0),
  inputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  totalTokens: z.number().int().min(0),
  reportedRecords: z.number().int().min(0),
  missingRecords: z.number().int().min(0),
  unknownRecords: z.number().int().min(0),
})
export type ProviderUsageSummary = z.infer<typeof ProviderUsageSummarySchema>

export const PaymentOrderStatusSchema = z.enum([
  'created',
  'pending',
  'paid',
  'failed',
  'expired',
  'refunded',
  'partially_refunded',
  'disputed',
])
export type PaymentOrderStatus = z.infer<typeof PaymentOrderStatusSchema>

export const PaymentActivationStatusSchema = z.enum([
  'not-required',
  'pending',
  'applied',
  'requires-review',
])
export type PaymentActivationStatus = z.infer<typeof PaymentActivationStatusSchema>

export const PaymentHistoryItemSchema = z.object({
  id: z.string().min(1),
  planId: BillingPlanIdSchema,
  billingInterval: BillingIntervalSchema,
  purpose: z.enum(['subscribe', 'upgrade', 'renew']),
  amount: z.number().int().positive(),
  currency: z.string().min(3).max(8),
  status: PaymentOrderStatusSchema,
  activationStatus: PaymentActivationStatusSchema,
  providerOrderId: z.string().min(1),
  createdAt: z.string(),
  paidAt: z.string().nullable(),
})
export type PaymentHistoryItem = z.infer<typeof PaymentHistoryItemSchema>

export const CheckoutAvailabilitySchema = z.object({
  available: z.boolean(),
  currency: z.string().min(3).max(8),
  /** Public Snap client key only; null when checkout is unconfigured. */
  clientKey: z.string().nullable(),
  isProduction: z.boolean(),
  plans: z.record(
    BillingPlanIdSchema,
    z.object({
      monthly: z.boolean(),
      yearly: z.boolean(),
    }),
  ),
})
export type CheckoutAvailability = z.infer<typeof CheckoutAvailabilitySchema>

export const BillingSummarySchema = z.object({
  subscription: EffectiveSubscriptionSchema,
  usage: CommercialUsageSummarySchema,
  providerUsage: ProviderUsageSummarySchema,
  paymentHistory: z.array(PaymentHistoryItemSchema),
  checkout: CheckoutAvailabilitySchema,
  commercialPolicy: z.enum(['configured', 'unconfigured']),
  renewalPolicy: z.enum(['manual', 'unavailable']),
  generatedAt: z.string(),
})
export type BillingSummary = z.infer<typeof BillingSummarySchema>

export const CreateCheckoutInputSchema = z
  .object({
    planId: BillingPlanIdSchema,
    billingInterval: BillingIntervalSchema,
    idempotencyKey: z.string().min(8).max(128),
  })
  .strict()
export type CreateCheckoutInput = z.infer<typeof CreateCheckoutInputSchema>

export const CheckoutOrderViewSchema = z.object({
  orderId: z.string().min(1),
  providerOrderId: z.string().min(1),
  planId: BillingPlanIdSchema,
  billingInterval: BillingIntervalSchema,
  amount: z.number().int().positive(),
  currency: z.string().min(3).max(8),
  status: PaymentOrderStatusSchema,
  snapToken: z.string().nullable(),
  redirectUrl: z.string().nullable(),
  expiresAt: z.string().nullable(),
})
export type CheckoutOrderView = z.infer<typeof CheckoutOrderViewSchema>

export type BillingFailureReason =
  | 'session'
  | 'restricted'
  | 'invalid'
  | 'not-found'
  | 'unavailable'
  | 'unconfigured-pricing'
  | 'unsupported-currency'
  | 'free-plan'
  | 'ineligible'
  | 'invalid-transition'
  | 'conflict'
  | 'provider-unavailable'
  | 'ambiguous-provider-outcome'
  | 'stale'

export type BillingSummaryResult =
  | { ok: true; summary: BillingSummary }
  | { ok: false; reason: BillingFailureReason }

export type CheckoutOrderResult =
  | {
      ok: true
      order: CheckoutOrderView
      /** Public Snap configuration for opening the hosted checkout. */
      snap: { clientKey: string; isProduction: boolean } | null
    }
  | { ok: false; reason: BillingFailureReason }

export type PaymentStatusResult =
  | { ok: true; order: CheckoutOrderView; subscription: EffectiveSubscription }
  | { ok: false; reason: BillingFailureReason }

export type BillingRecordResult =
  | { ok: true; summary: BillingSummary }
  | { ok: false; reason: BillingFailureReason }

/** Stable failure code for a disallowed project creation. */
export const PROJECT_LIMIT_FAILURE_MESSAGE =
  'You have reached the project limit of your current plan. Delete a project or upgrade your plan to create another.'
