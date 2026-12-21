import '@tanstack/react-start/server-only'
import { createHash } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { PaymentStatusResult } from '@/schemas/billing'
import { createServerLogger } from '@/server/logger'
import {
  MidtransProviderError,
  fetchProviderTransactionStatus,
  loadMidtransSettings,
  type MidtransSettings,
  type ProviderTransactionStatus,
} from '@/server/payment/midtrans'
import { toCheckoutOrderView } from './checkout'
import { resolveEffectiveSubscriptionFromDb, toEffectiveSubscriptionDto } from './entitlements'
import { applyProviderEvidence } from './payment-evidence'

const log = createServerLogger({ name: 'billing-payment-status' })

/** Minimum interval between provider status lookups for one order. */
export const PAYMENT_STATUS_SYNC_INTERVAL_MS = 15_000

const TERMINAL_STATUSES: ReadonlyArray<(typeof schema.paymentOrders.$inferSelect)['status']> = [
  'paid',
  'refunded',
  'partially_refunded',
  'disputed',
  'failed',
  'expired',
]

export interface PaymentStatusDependencies {
  midtrans?: MidtransSettings | null
  statusLookup?: (
    orderId: string,
    settings: MidtransSettings,
  ) => Promise<ProviderTransactionStatus | null>
  now?: () => Date
}

/** Owner-scoped canonical payment order + subscription view (no provider call). */
export async function getPaymentStatusForAccount(
  accountId: string,
  orderId: string,
): Promise<PaymentStatusResult> {
  const db = getDatabase()
  const [order] = await db
    .select()
    .from(schema.paymentOrders)
    .where(and(eq(schema.paymentOrders.id, orderId), eq(schema.paymentOrders.accountId, accountId)))
    .limit(1)
  if (!order) {
    return { ok: false, reason: 'not-found' }
  }
  const subscription = await resolveEffectiveSubscriptionFromDb(db, accountId)
  return {
    ok: true,
    order: toCheckoutOrderView(order),
    subscription: toEffectiveSubscriptionDto(subscription),
  }
}

/**
 * Bounded provider reconciliation for one owned order.
 *
 * Rate limited per order, never polls in a render loop, and a provider outage
 * keeps the last known canonical state instead of turning it into a failure.
 */
export async function syncPaymentOrderFromProvider(
  accountId: string,
  orderId: string,
  deps: PaymentStatusDependencies = {},
): Promise<PaymentStatusResult> {
  const now = deps.now?.() ?? new Date()
  const db = getDatabase()
  const [order] = await db
    .select()
    .from(schema.paymentOrders)
    .where(and(eq(schema.paymentOrders.id, orderId), eq(schema.paymentOrders.accountId, accountId)))
    .limit(1)
  if (!order) {
    return { ok: false, reason: 'not-found' }
  }

  const canonical = async (): Promise<PaymentStatusResult> => {
    const [current] = await db
      .select()
      .from(schema.paymentOrders)
      .where(eq(schema.paymentOrders.id, order.id))
      .limit(1)
    const subscription = await resolveEffectiveSubscriptionFromDb(db, accountId, now)
    return {
      ok: true,
      order: toCheckoutOrderView(current ?? order),
      subscription: toEffectiveSubscriptionDto(subscription),
    }
  }

  if (TERMINAL_STATUSES.includes(order.status)) {
    return canonical()
  }
  if (
    order.providerVerifiedAt &&
    now.getTime() - order.providerVerifiedAt.getTime() < PAYMENT_STATUS_SYNC_INTERVAL_MS
  ) {
    return canonical()
  }

  const settings = deps.midtrans !== undefined ? deps.midtrans : loadMidtransSettings()
  if (!settings) {
    return canonical()
  }

  let providerStatus: ProviderTransactionStatus | null
  try {
    providerStatus = await (deps.statusLookup ?? fetchProviderTransactionStatus)(
      order.providerOrderId,
      settings,
    )
  } catch (error) {
    if (error instanceof MidtransProviderError) {
      log.warn(
        { orderId: order.id, reason: error.reason },
        'Provider status temporarily unavailable; keeping canonical state',
      )
      return canonical()
    }
    throw error
  }
  if (!providerStatus) {
    return canonical()
  }

  const eventKey = createHash('sha256')
    .update(
      [
        'status-sync',
        providerStatus.order_id,
        providerStatus.transaction_id ?? '',
        providerStatus.transaction_status,
        providerStatus.status_code,
        providerStatus.gross_amount,
        providerStatus.fraud_status ?? '',
      ].join('|'),
    )
    .digest('hex')

  await db.transaction(async (tx) => {
    await applyProviderEvidence(tx, {
      order,
      evidence: providerStatus,
      providerVerified: true,
      eventKey,
      source: 'status-sync',
      now,
    })
  })

  return canonical()
}
