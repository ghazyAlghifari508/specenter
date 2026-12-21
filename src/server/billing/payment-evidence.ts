import '@tanstack/react-start/server-only'
import { eq } from 'drizzle-orm'
import * as schema from '@/db/schema'
import { createServerLogger } from '@/server/logger'
import { parseProviderAmount, type ProviderTransactionStatus } from '@/server/payment/midtrans'
import { activateSubscriptionFromVerifiedPayment } from './activation'
import { ensureSubscriptionRow, type BillingExecutor } from './entitlements'
import { decidePaymentTransition } from './payment-state'

const log = createServerLogger({ name: 'billing-payment-evidence' })

export type PaymentOrderRow = typeof schema.paymentOrders.$inferSelect

export interface EvidenceResult {
  outcome: 'applied' | 'ignored' | 'requires-review' | 'rejected' | 'duplicate'
  status: PaymentOrderRow['status']
  orderId: string
}

/**
 * Applies verified provider evidence to one payment order inside the caller's
 * transaction.
 *
 * Lock order is always subscriptions -> payment_orders. The event row is the
 * durable deduplication identity, inserted after the locks so concurrent
 * duplicates serialize instead of deadlocking. Activation commits in the same
 * transaction as the payment state, so the two can never disagree.
 */
export async function applyProviderEvidence(
  tx: BillingExecutor,
  input: {
    order: PaymentOrderRow
    evidence: ProviderTransactionStatus
    providerVerified: boolean
    eventKey: string
    source: 'notification' | 'status-sync'
    now: Date
  },
): Promise<EvidenceResult> {
  const { order, evidence, now } = input

  await ensureSubscriptionRow(tx, order.accountId)
  await tx
    .select({ id: schema.subscriptions.id })
    .from(schema.subscriptions)
    .where(eq(schema.subscriptions.accountId, order.accountId))
    .limit(1)
    .for('update')

  const [lockedOrder] = await tx
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.id, order.id))
    .limit(1)
    .for('update')
  if (!lockedOrder) {
    return { outcome: 'rejected', status: order.status, orderId: order.id }
  }

  const [insertedEvent] = await tx
    .insert(schema.paymentEvents)
    .values({
      paymentOrderId: lockedOrder.id,
      eventKey: input.eventKey,
      providerStatus: evidence.transaction_status,
      internalStatus: lockedOrder.status,
      outcome: 'ignored',
      metadata: {
        transactionId: evidence.transaction_id ?? null,
        paymentType: evidence.payment_type ?? null,
        fraudStatus: evidence.fraud_status ?? null,
        source: input.source,
      },
      receivedAt: now,
    })
    .onConflictDoNothing({ target: schema.paymentEvents.eventKey })
    .returning({ id: schema.paymentEvents.id })

  if (!insertedEvent) {
    return { outcome: 'duplicate', status: lockedOrder.status, orderId: lockedOrder.id }
  }

  const providerAmount = parseProviderAmount(evidence.gross_amount)
  const currencyMismatch =
    evidence.currency !== undefined &&
    evidence.currency.toUpperCase() !== lockedOrder.currency.toUpperCase()
  if (
    evidence.order_id !== lockedOrder.providerOrderId ||
    providerAmount === null ||
    providerAmount !== lockedOrder.amount ||
    currencyMismatch
  ) {
    await tx
      .update(schema.paymentEvents)
      .set({ outcome: 'rejected', processedAt: now })
      .where(eq(schema.paymentEvents.id, insertedEvent.id))
    log.error(
      {
        orderId: lockedOrder.id,
        providerOrderId: lockedOrder.providerOrderId,
        amountMatches: providerAmount === lockedOrder.amount,
        currencyMismatch,
      },
      'Quarantined mismatched payment evidence',
    )
    return { outcome: 'rejected', status: lockedOrder.status, orderId: lockedOrder.id }
  }

  const transition = decidePaymentTransition({
    current: lockedOrder.status,
    provider: evidence,
    providerVerified: input.providerVerified,
  })

  const paidAt =
    transition.status === 'paid' && lockedOrder.paidAt === null ? now : lockedOrder.paidAt
  const [updatedOrder] = await tx
    .update(schema.paymentOrders)
    .set({
      status: transition.status,
      providerStatus: evidence.transaction_status,
      providerVerifiedAt: input.providerVerified ? now : lockedOrder.providerVerifiedAt,
      paidAt,
      updatedAt: now,
    })
    .where(eq(schema.paymentOrders.id, lockedOrder.id))
    .returning()

  let eventOutcome: 'applied' | 'ignored' | 'requires-review' = transition.outcome
  if (updatedOrder && transition.activationRequired && updatedOrder.status === 'paid') {
    const activation = await activateSubscriptionFromVerifiedPayment(tx, {
      order: updatedOrder,
      now,
    })
    if (activation.status === 'requires-review') {
      eventOutcome = 'requires-review'
    } else if (activation.status === 'applied' || activation.status === 'already-applied') {
      eventOutcome = 'applied'
    }
  }

  await tx
    .update(schema.paymentEvents)
    .set({ outcome: eventOutcome, internalStatus: transition.status, processedAt: now })
    .where(eq(schema.paymentEvents.id, insertedEvent.id))

  log.info(
    {
      orderId: lockedOrder.id,
      providerOrderId: lockedOrder.providerOrderId,
      providerStatus: evidence.transaction_status,
      internalStatus: transition.status,
      outcome: eventOutcome,
    },
    'Processed payment evidence',
  )

  return { outcome: eventOutcome, status: transition.status, orderId: lockedOrder.id }
}
