import '@tanstack/react-start/server-only'
import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { createServerLogger } from '@/server/logger'
import {
  MidtransProviderError,
  verifyNotificationSignature,
  type ProviderTransactionStatus,
} from '@/server/payment/midtrans'
import { applyProviderEvidence } from './payment-evidence'

const log = createServerLogger({ name: 'billing-notifications' })

/**
 * Midtrans HTTP notification contract (documented provider fields). Strict on
 * the fields the signature and state machine depend on; additional provider
 * fields are accepted but never stored raw.
 */
export const MidtransNotificationSchema = z
  .object({
    order_id: z.string().min(1).max(128),
    status_code: z.string().min(1).max(8),
    gross_amount: z.string().min(1).max(32),
    signature_key: z.string().min(1).max(256),
    transaction_status: z.string().min(1).max(64),
    fraud_status: z.string().max(32).optional(),
    transaction_id: z.string().max(128).optional(),
    payment_type: z.string().max(64).optional(),
    currency: z.string().max(8).optional(),
    status_message: z.string().max(512).optional(),
    transaction_time: z.string().max(64).optional(),
    settlement_time: z.string().max(64).optional(),
  })
  .passthrough()
export type MidtransNotification = z.infer<typeof MidtransNotificationSchema>

export type NotificationProcessOutcome =
  | 'processed'
  | 'duplicate'
  | 'ignored'
  | 'requires-review'
  | 'rejected-mismatch'
  | 'unknown-order'

export interface NotificationProcessResult {
  httpStatus: 200 | 400 | 401 | 503
  outcome:
    | NotificationProcessOutcome
    | 'invalid-payload'
    | 'invalid-signature'
    | 'provider-unavailable'
  orderId?: string
}

export interface NotificationDependencies {
  serverKey: string
  /** Official provider status lookup. Required: notifications are only triggers. */
  statusLookup: (orderId: string) => Promise<ProviderTransactionStatus | null>
  now?: () => Date
}

/** Deterministic provider-event identity (no globally unique event id assumed). */
export function notificationEventKey(input: {
  orderId: string
  transactionId: string | null
  transactionStatus: string
  statusCode: string
  grossAmount: string
  fraudStatus: string | null
}): string {
  return createHash('sha256')
    .update(
      [
        input.orderId,
        input.transactionId ?? '',
        input.transactionStatus,
        input.statusCode,
        input.grossAmount,
        input.fraudStatus ?? '',
      ].join('|'),
    )
    .digest('hex')
}

/**
 * Processes one provider notification.
 *
 * The signature is verified first. The official status API is then the
 * authority on payment state: the notification payload is only a trigger and
 * is never trusted for status, amount or order identity on its own.
 *
 * Duplicate delivery is deduplicated by a deterministic event identity in the
 * database, so concurrent duplicates cannot activate or extend twice.
 */
export async function processMidtransNotification(
  rawPayload: unknown,
  deps: NotificationDependencies,
): Promise<NotificationProcessResult> {
  const parsed = MidtransNotificationSchema.safeParse(rawPayload)
  if (!parsed.success) {
    return { httpStatus: 400, outcome: 'invalid-payload' }
  }
  const payload = parsed.data

  const signatureValid = verifyNotificationSignature({
    orderId: payload.order_id,
    statusCode: payload.status_code,
    grossAmount: payload.gross_amount,
    signatureKey: payload.signature_key,
    serverKey: deps.serverKey,
  })
  if (!signatureValid) {
    log.warn({ providerOrderId: payload.order_id }, 'Rejected Midtrans notification signature')
    return { httpStatus: 401, outcome: 'invalid-signature' }
  }

  let providerStatus: ProviderTransactionStatus | null
  try {
    providerStatus = await deps.statusLookup(payload.order_id)
  } catch (error) {
    if (error instanceof MidtransProviderError) {
      log.warn(
        { providerOrderId: payload.order_id, reason: error.reason },
        'Provider status unavailable during notification processing',
      )
      return { httpStatus: 503, outcome: 'provider-unavailable' }
    }
    throw error
  }

  const db = getDatabase()
  const now = deps.now?.() ?? new Date()
  const [order] = await db
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.providerOrderId, payload.order_id))
    .limit(1)
  if (!order) {
    log.warn({ providerOrderId: payload.order_id }, 'Notification for an unknown payment order')
    return { httpStatus: 200, outcome: 'unknown-order' }
  }

  const evidence: ProviderTransactionStatus = providerStatus ?? {
    order_id: payload.order_id,
    status_code: payload.status_code,
    gross_amount: payload.gross_amount,
    transaction_status: payload.transaction_status,
    ...(payload.fraud_status ? { fraud_status: payload.fraud_status } : {}),
    ...(payload.transaction_id ? { transaction_id: payload.transaction_id } : {}),
    ...(payload.currency ? { currency: payload.currency } : {}),
  }

  const result = await db.transaction(async (tx) => {
    return applyProviderEvidence(tx, {
      order,
      evidence,
      providerVerified: providerStatus !== null,
      eventKey: notificationEventKey({
        orderId: payload.order_id,
        transactionId: payload.transaction_id ?? null,
        transactionStatus: payload.transaction_status,
        statusCode: payload.status_code,
        grossAmount: payload.gross_amount,
        fraudStatus: payload.fraud_status ?? null,
      }),
      source: 'notification',
      now,
    })
  })

  const outcome: NotificationProcessOutcome =
    result.outcome === 'applied'
      ? 'processed'
      : result.outcome === 'rejected'
        ? 'rejected-mismatch'
        : result.outcome
  return { httpStatus: 200, outcome, orderId: result.orderId }
}
