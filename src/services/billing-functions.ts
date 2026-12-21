// Server-only implementations are imported dynamically inside handlers, matching
// `ai-functions.ts`. A static import would pull `src/server/**` into the
// client bundle, which `vite.config.ts` importProtection rejects.
import { createServerFn } from '@tanstack/react-start'
import type {
  BillingRecordResult,
  BillingSummaryResult,
  CheckoutOrderResult,
  PaymentStatusResult,
} from '@/schemas/billing'

/**
 * Client-callable billing transport. Identity is always re-derived on the
 * server from the validated session; the browser never supplies account ids,
 * prices, payment status or entitlements.
 */

export const getBillingSummaryFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<BillingSummaryResult> => {
    const [{ getBillingSummaryOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return getBillingSummaryOperation(getRequest())
  },
)

export const createCheckoutOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<CheckoutOrderResult> => {
    const [{ createCheckoutOrderOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return createCheckoutOrderOperation(data, getRequest())
  })

export const resumeCheckoutOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<CheckoutOrderResult> => {
    const [{ resumeCheckoutOrderOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return resumeCheckoutOrderOperation(data, getRequest())
  })

export const getPaymentStatusFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<PaymentStatusResult> => {
    const [{ getPaymentStatusOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return getPaymentStatusOperation(data, getRequest())
  })

export const syncPaymentStatusFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<PaymentStatusResult> => {
    const [{ syncPaymentStatusOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return syncPaymentStatusOperation(data, getRequest())
  })

export const cancelSubscriptionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<BillingRecordResult> => {
    const [{ cancelSubscriptionOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return cancelSubscriptionOperation(data, getRequest())
  })

export const resumeSubscriptionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<BillingRecordResult> => {
    const [{ resumeSubscriptionOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return resumeSubscriptionOperation(data, getRequest())
  })

export const schedulePlanChangeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<BillingRecordResult> => {
    const [{ schedulePlanChangeOperation }, { getRequest }] = await Promise.all([
      import('@/server/billing/operations'),
      import('@tanstack/react-start/server'),
    ])
    return schedulePlanChangeOperation(data, getRequest())
  })
