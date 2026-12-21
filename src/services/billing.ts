import type {
  BillingPlanId,
  AccountBillingRecord,
  BillingTransaction,
  CheckoutQuote,
  MockPayment,
} from '@/features/billing/domain/billing-schema'
import type { CheckoutIntent } from '@/features/billing/domain/checkout-intent'
import type { UsageAllocation } from '@/features/billing/domain/usage-policy'

export interface GetBillingRequest {
  accountId: string
  delayMs?: number
}

export interface ListBillingTransactionsRequest {
  accountId: string
  delayMs?: number
}

export interface CancelSubscriptionRequest {
  accountId: string
  expectedRevision: number
  delayMs?: number
}

export interface ResumeSubscriptionRequest {
  accountId: string
  expectedRevision: number
  delayMs?: number
}

export interface SchedulePlanChangeRequest {
  accountId: string
  targetPlanId: BillingPlanId
  expectedRevision: number
  delayMs?: number
}

export interface CommitUsageRequest {
  accountId: string
  operationId: string
  amount: number
  expectedUsageRevision: number
  delayMs?: number
}

export interface CreateCheckoutPaymentRequest {
  accountId: string
  intent: CheckoutIntent
  delayMs?: number
}

export interface CreateCheckoutPaymentResult {
  billing: AccountBillingRecord
  payment: MockPayment
  quote: CheckoutQuote
  /**
   * Real Snap checkout configuration when the canonical backend created the
   * transaction; null/absent for the isolated prototype provider.
   */
  snap?: SnapCheckoutConfig | null
}

export interface SnapCheckoutConfig {
  token: string
  redirectUrl: string | null
  clientKey: string
  isProduction: boolean
}

export interface CheckPaymentStatusRequest {
  accountId: string
  paymentId: string
  delayMs?: number
}

export interface FulfillPaymentRequest {
  accountId: string
  paymentId: string
  delayMs?: number
}

export interface UpdatePaymentMethodRequest {
  accountId: string
  delayMs?: number
}

export interface CommitUsageResult {
  billing: AccountBillingRecord
  allocation: Extract<UsageAllocation, { allowed: true }>
  duplicate: boolean
}

export type BillingReadFailure = 'unavailable' | 'storage'

export class BillingReadError extends Error {
  readonly reason: BillingReadFailure

  constructor(reason: BillingReadFailure) {
    super(`Billing read failed: ${reason}`)
    this.name = 'BillingReadError'
    this.reason = reason
  }
}

export class BillingHistoryError extends Error {
  constructor() {
    super('Billing history read failed')
    this.name = 'BillingHistoryError'
  }
}

export type BillingMutationFailure = 'stale-subscription' | 'invalid-state' | 'storage'

export class BillingMutationError extends Error {
  readonly reason: BillingMutationFailure

  constructor(reason: BillingMutationFailure) {
    super(`Billing mutation failed: ${reason}`)
    this.name = 'BillingMutationError'
    this.reason = reason
  }
}

export type BillingUsageFailure =
  | 'insufficient-usage'
  | 'usage-unavailable'
  | 'inactive-entitlement'
  | 'invalid-amount'
  | 'stale-usage'
  | 'storage'

export class BillingUsageError extends Error {
  readonly reason: BillingUsageFailure

  constructor(reason: BillingUsageFailure) {
    super(`Billing usage operation failed: ${reason}`)
    this.name = 'BillingUsageError'
    this.reason = reason
  }
}

export type BillingPaymentFailure =
  | 'not-found'
  | 'not-confirmed'
  | 'status-unavailable'
  | 'ineligible'
  | 'fulfillment-failed'
  | 'method-update-failed'
  | 'conflict'
  | 'storage'
  | 'unconfigured-pricing'
  | 'provider-unavailable'
  | 'ambiguous'

export class BillingPaymentError extends Error {
  readonly reason: BillingPaymentFailure

  constructor(reason: BillingPaymentFailure) {
    super(`Billing payment operation failed: ${reason}`)
    this.name = 'BillingPaymentError'
    this.reason = reason
  }
}

export interface BillingService {
  getBilling: (request: GetBillingRequest) => Promise<AccountBillingRecord>
  listTransactions: (request: ListBillingTransactionsRequest) => Promise<BillingTransaction[]>
  cancelSubscription: (request: CancelSubscriptionRequest) => Promise<AccountBillingRecord>
  resumeSubscription: (request: ResumeSubscriptionRequest) => Promise<AccountBillingRecord>
  schedulePlanChange: (request: SchedulePlanChangeRequest) => Promise<AccountBillingRecord>
  commitUsage: (request: CommitUsageRequest) => Promise<CommitUsageResult>
  createCheckoutPayment: (
    request: CreateCheckoutPaymentRequest,
  ) => Promise<CreateCheckoutPaymentResult>
  checkPaymentStatus: (request: CheckPaymentStatusRequest) => Promise<AccountBillingRecord>
  fulfillPayment: (request: FulfillPaymentRequest) => Promise<AccountBillingRecord>
  updatePaymentMethod: (request: UpdatePaymentMethodRequest) => Promise<AccountBillingRecord>
}
