import '@tanstack/react-start/server-only'
import { z } from 'zod'
import {
  BillingPlanIdSchema,
  CreateCheckoutInputSchema,
  type BillingFailureReason,
  type BillingRecordResult,
  type BillingSummaryResult,
  type CheckoutOrderResult,
  type PaymentStatusResult,
} from '@/schemas/billing'
import {
  AuthenticatedAccountError,
  requireAuthenticatedAccount,
} from '@/server/auth/request-account'
import { createServerLogger } from '@/server/logger'
import {
  cancelSubscriptionForAccount,
  getBillingSummaryForAccount,
  resumeSubscriptionForAccount,
  schedulePlanChangeForAccount,
} from './billing-service'
import { createCheckoutOrderForAccount, resumeCheckoutOrder } from './checkout'
import { getPaymentStatusForAccount, syncPaymentOrderFromProvider } from './payment-status'

const log = createServerLogger({ name: 'billing-operations' })

function failureFromError(error: unknown): { ok: false; reason: BillingFailureReason } {
  if (error instanceof AuthenticatedAccountError) {
    return { ok: false, reason: error.reason === 'restricted' ? 'restricted' : 'session' }
  }
  log.error({ err: error }, 'Billing operation failed')
  return { ok: false, reason: 'unavailable' }
}

/** Canonical billing dashboard data for the authenticated account. */
export async function getBillingSummaryOperation(request?: Request): Promise<BillingSummaryResult> {
  try {
    const account = await requireAuthenticatedAccount(request)
    return { ok: true, summary: await getBillingSummaryForAccount(account.accountId) }
  } catch (error) {
    return failureFromError(error)
  }
}

export async function createCheckoutOrderOperation(
  input: unknown,
  request?: Request,
): Promise<CheckoutOrderResult> {
  const parsed = CreateCheckoutInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  try {
    const account = await requireAuthenticatedAccount(request)
    return await createCheckoutOrderForAccount(account.accountId, parsed.data)
  } catch (error) {
    return failureFromError(error)
  }
}

const OrderIdInputSchema = z.object({ orderId: z.string().uuid() }).strict()

export async function resumeCheckoutOrderOperation(
  input: unknown,
  request?: Request,
): Promise<CheckoutOrderResult> {
  const parsed = OrderIdInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  try {
    const account = await requireAuthenticatedAccount(request)
    return await resumeCheckoutOrder(account.accountId, parsed.data.orderId)
  } catch (error) {
    return failureFromError(error)
  }
}

export async function getPaymentStatusOperation(
  input: unknown,
  request?: Request,
): Promise<PaymentStatusResult> {
  const parsed = OrderIdInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  try {
    const account = await requireAuthenticatedAccount(request)
    return await getPaymentStatusForAccount(account.accountId, parsed.data.orderId)
  } catch (error) {
    return failureFromError(error)
  }
}

export async function syncPaymentStatusOperation(
  input: unknown,
  request?: Request,
): Promise<PaymentStatusResult> {
  const parsed = OrderIdInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  try {
    const account = await requireAuthenticatedAccount(request)
    return await syncPaymentOrderFromProvider(account.accountId, parsed.data.orderId)
  } catch (error) {
    return failureFromError(error)
  }
}

const RevisionInputSchema = z.object({ expectedRevision: z.number().int().min(0) }).strict()

export async function cancelSubscriptionOperation(
  input: unknown,
  request?: Request,
): Promise<BillingRecordResult> {
  const parsed = RevisionInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  try {
    const account = await requireAuthenticatedAccount(request)
    return await cancelSubscriptionForAccount(account.accountId, parsed.data.expectedRevision)
  } catch (error) {
    return failureFromError(error)
  }
}

export async function resumeSubscriptionOperation(
  input: unknown,
  request?: Request,
): Promise<BillingRecordResult> {
  const parsed = RevisionInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  try {
    const account = await requireAuthenticatedAccount(request)
    return await resumeSubscriptionForAccount(account.accountId, parsed.data.expectedRevision)
  } catch (error) {
    return failureFromError(error)
  }
}

const SchedulePlanChangeInputSchema = z
  .object({
    targetPlanId: BillingPlanIdSchema,
    expectedRevision: z.number().int().min(0),
  })
  .strict()

export async function schedulePlanChangeOperation(
  input: unknown,
  request?: Request,
): Promise<BillingRecordResult> {
  const parsed = SchedulePlanChangeInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  try {
    const account = await requireAuthenticatedAccount(request)
    return await schedulePlanChangeForAccount(
      account.accountId,
      parsed.data.targetPlanId,
      parsed.data.expectedRevision,
    )
  } catch (error) {
    return failureFromError(error)
  }
}
