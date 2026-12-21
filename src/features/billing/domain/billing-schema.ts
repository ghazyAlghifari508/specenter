import { z } from 'zod'

export const BillingPlanIdSchema = z.enum(['free', 'starter', 'pro', 'max'])
export type BillingPlanId = z.infer<typeof BillingPlanIdSchema>

export const BillingIntervalSchema = z.enum(['monthly', 'yearly'])
export type BillingInterval = z.infer<typeof BillingIntervalSchema>

export const SubscriptionLifecycleSchema = z.enum(['free', 'active', 'ending', 'expired'])
export type SubscriptionLifecycle = z.infer<typeof SubscriptionLifecycleSchema>

export const MoneySchema = z.object({
  amountMinor: z.number().int().min(0),
  currency: z.string().min(1).max(8),
})
export type Money = z.infer<typeof MoneySchema>

export const BillingSubscriptionSchema = z.object({
  planId: BillingPlanIdSchema,
  status: SubscriptionLifecycleSchema,
  billingInterval: BillingIntervalSchema.nullable(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  cancelAtPeriodEnd: z.boolean(),
  scheduledPlanId: BillingPlanIdSchema.nullable(),
  revision: z.number().int().min(0),
})
export type BillingSubscription = z.infer<typeof BillingSubscriptionSchema>

export const UsageStatusSchema = z.enum(['available', 'unavailable', 'inactive', 'unconfigured'])
export type UsageStatus = z.infer<typeof UsageStatusSchema>

export const UsageBalanceSchema = z
  .object({
    status: UsageStatusSchema,
    monthlyGranted: z.number().int().min(0),
    monthlyUsed: z.number().int().min(0),
    monthlyResetAt: z.string().nullable(),
    extraGranted: z.number().int().min(0),
    extraUsed: z.number().int().min(0),
    periodId: z.string().min(1),
    revision: z.number().int().min(0),
    consumedOperationIds: z.array(z.string().min(1)).max(200).default([]),
  })
  .superRefine((usage, context) => {
    if (usage.monthlyUsed > usage.monthlyGranted) {
      context.addIssue({
        code: 'custom',
        path: ['monthlyUsed'],
        message: 'Monthly used amount cannot exceed the granted amount.',
      })
    }
    if (usage.extraUsed > usage.extraGranted) {
      context.addIssue({
        code: 'custom',
        path: ['extraUsed'],
        message: 'Extra used amount cannot exceed the granted amount.',
      })
    }
  })
export type UsageBalance = z.infer<typeof UsageBalanceSchema>

export const PaymentBrandSchema = z.enum(['visa', 'mastercard', 'amex', 'other'])
export type PaymentBrand = z.infer<typeof PaymentBrandSchema>

export const PaymentMethodSchema = z.object({
  id: z.string().min(1),
  type: z.literal('card'),
  brand: PaymentBrandSchema,
  maskedDigits: z.string().regex(/^\d{4}$/),
  expiryMonth: z.number().int().min(1).max(12),
  expiryYear: z.number().int().min(2024).max(2100),
  isDefault: z.boolean(),
})
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>

export const PaymentStatusSchema = z.enum(['pending', 'confirmed', 'failed', 'expired'])
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>

export const FulfillmentStatusSchema = z.enum([
  'not-started',
  'pending',
  'applied',
  'requires-review',
])
export type FulfillmentStatus = z.infer<typeof FulfillmentStatusSchema>

export const TransactionStatusSchema = z.enum(['paid', 'pending', 'failed', 'expired', 'refunded'])
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>

export const TransactionKindSchema = z.enum([
  'subscription-purchase',
  'subscription-renewal',
  'extra-usage',
  'payment-failure',
])
export type TransactionKind = z.infer<typeof TransactionKindSchema>

export const BillingTransactionSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string(),
  description: z.string().min(1),
  kind: TransactionKindSchema,
  amount: MoneySchema.nullable(),
  status: TransactionStatusSchema,
  invoiceId: z.string().min(1).nullable(),
  invoiceAvailable: z.boolean(),
  paymentId: z.string().min(1).nullable().optional(),
  purpose: z.enum(['subscribe', 'upgrade', 'renew', 'extra-usage']).optional(),
  fulfillmentStatus: FulfillmentStatusSchema.optional(),
})
export type BillingTransaction = z.infer<typeof BillingTransactionSchema>

export const CheckoutQuoteSchema = z
  .object({
    id: z.string().min(1),
    intentId: z.string().min(1),
    accountId: z.string().min(1),
    purpose: z.enum(['subscribe', 'upgrade', 'renew', 'extra-usage']),
    description: z.string().min(1),
    subtotal: MoneySchema,
    tax: MoneySchema,
    total: MoneySchema,
    targetPlanId: z.enum(['starter', 'pro', 'max']).nullable(),
    billingInterval: z.enum(['monthly', 'yearly']).nullable(),
    extraUsageQuantity: z.number().int().positive().nullable(),
    createdAt: z.string(),
    /** True only for the isolated local prototype provider. */
    simulated: z.boolean(),
  })
  .superRefine((quote, context) => {
    const currency = quote.subtotal.currency
    if (quote.tax.currency !== currency || quote.total.currency !== currency) {
      context.addIssue({
        code: 'custom',
        path: ['currency'],
        message: 'Quote monetary fields must share one currency.',
      })
    }
    if (quote.total.amountMinor !== quote.subtotal.amountMinor + quote.tax.amountMinor) {
      context.addIssue({
        code: 'custom',
        path: ['total'],
        message: 'Quote total must equal subtotal plus tax.',
      })
    }
    if (quote.purpose === 'extra-usage') {
      if (
        quote.extraUsageQuantity === null ||
        quote.targetPlanId !== null ||
        quote.billingInterval !== null
      ) {
        context.addIssue({
          code: 'custom',
          path: ['purpose'],
          message: 'Extra usage quotes must carry a package quantity and no subscription identity.',
        })
      }
    } else if (
      quote.targetPlanId === null ||
      quote.billingInterval === null ||
      quote.extraUsageQuantity !== null
    ) {
      context.addIssue({
        code: 'custom',
        path: ['purpose'],
        message: 'Subscription quotes must carry a plan and interval and no package quantity.',
      })
    }
  })
export type CheckoutQuote = z.infer<typeof CheckoutQuoteSchema>

export const MockPaymentSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  intentId: z.string().min(1),
  quoteId: z.string().min(1),
  purpose: z.enum(['subscribe', 'upgrade', 'renew', 'extra-usage']),
  intentSubscriptionRevision: z.number().int().min(0),
  status: PaymentStatusSchema,
  fulfillmentStatus: FulfillmentStatusSchema,
  createdAt: z.string(),
  expiresAt: z.string().nullable(),
  confirmedAt: z.string().nullable(),
  fulfilledAt: z.string().nullable(),
  transactionId: z.string().min(1),
  invoiceId: z.string().min(1).nullable(),
  revision: z.number().int().min(0),
  /** True only for the isolated local prototype provider. */
  simulated: z.boolean(),
})
export type MockPayment = z.infer<typeof MockPaymentSchema>

export const DemoInvoiceSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  transactionId: z.string().min(1),
  paymentDate: z.string(),
  billedToName: z.string().min(1),
  billedToEmail: z.string().min(1),
  description: z.string().min(1),
  amount: MoneySchema.nullable(),
  createdAt: z.string(),
  /** True only for the isolated local prototype provider. */
  simulated: z.boolean(),
})
export type DemoInvoice = z.infer<typeof DemoInvoiceSchema>

export const BillingCheckoutAvailabilitySchema = z.object({
  available: z.boolean(),
  plans: z.record(BillingPlanIdSchema, z.object({ monthly: z.boolean(), yearly: z.boolean() })),
})
export type BillingCheckoutAvailability = z.infer<typeof BillingCheckoutAvailabilitySchema>

export const AccountBillingRecordSchema = z.object({
  version: z.literal(1),
  accountId: z.string().min(1),
  subscription: BillingSubscriptionSchema,
  usage: UsageBalanceSchema,
  paymentMethod: PaymentMethodSchema.nullable(),
  /**
   * Whether extra-usage purchases are currently offered. The canonical
   * backend reports `unavailable` while top-up purchasing is unapproved.
   */
  extraUsagePurchasing: z.enum(['available', 'unavailable']).default('available'),
  /**
   * Canonical checkout availability. Absent for the isolated prototype
   * provider (which remains fully interactive in its own tests).
   */
  checkoutAvailability: BillingCheckoutAvailabilitySchema.optional(),
  transactions: z.array(BillingTransactionSchema).default([]),
  quotes: z.array(CheckoutQuoteSchema).default([]),
  payments: z.array(MockPaymentSchema).default([]),
  invoices: z.array(DemoInvoiceSchema).default([]),
  updatedAt: z.string(),
})
export type AccountBillingRecord = z.infer<typeof AccountBillingRecordSchema>

export const BillingStoreSchema = z.object({
  version: z.literal(1),
  accounts: z.record(z.string(), z.unknown()),
})

export const LegacyAccountSubscriptionSchema = z.object({
  accountId: z.string().min(1),
  plan: BillingPlanIdSchema,
  status: z.enum(['active', 'none', 'canceled', 'past_due', 'free', 'ending', 'expired']),
  billingPeriod: BillingIntervalSchema.nullable(),
  updatedAt: z.string(),
})
export type LegacyAccountSubscription = z.infer<typeof LegacyAccountSubscriptionSchema>

export function isPaidPlanId(planId: BillingPlanId): planId is 'pro' | 'max' {
  return planId === 'pro' || planId === 'max'
}

export function hasActivePaidEntitlement(subscription: BillingSubscription): boolean {
  return (
    isPaidPlanId(subscription.planId) &&
    (subscription.status === 'active' || subscription.status === 'ending')
  )
}
