import '@tanstack/react-start/server-only'
import { and, desc, eq, gte, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  AdminTransactionFilterSchema,
  createDefaultAdminTransactionFilter,
  type AdminAccountStatus,
  type AdminTransactionDetail,
  type AdminTransactionFilter,
  type AdminTransactionPage,
  type AdminTransactionRecord,
  type AdminTransactionSummary,
} from '@/features/admin/domain/admin-schema'
import { PLAN_CATALOG } from '@/features/pricing/pricing-content'
import { AdminMutationError, AdminReadError } from '@/services/admin'
import { syncPaymentOrderFromProvider } from '@/server/billing/payment-status'
import { createServerLogger } from '@/server/logger'
import { requireAdminActor } from './authorization'
import { recordAdminAudit } from './audit-store'
import {
  likePattern,
  loadAccountDirectory,
  loadEffectiveRestrictions,
  normalizePage,
  normalizePageSize,
  normalizeSearch,
} from './accounts'

const log = createServerLogger({ name: 'admin-transactions' })

/**
 * Canonical payment monitoring over `payment_orders` / `payment_events`.
 *
 * Provider reconciliation reuses the P12 status-sync boundary; an administrator
 * can request it but can never supply the resulting payment status. Snap
 * tokens, server keys, signatures and raw provider payloads are never projected.
 */

type PaymentOrderRow = typeof schema.paymentOrders.$inferSelect

function planIdOf(value: string): AdminTransactionRecord['planId'] {
  return value === 'starter' || value === 'pro' || value === 'max' || value === 'free'
    ? value
    : null
}

function planName(value: string): string {
  const planId = planIdOf(value)
  return planId ? PLAN_CATALOG[planId].name : 'Unknown'
}

function transactionStatusOf(status: PaymentOrderRow['status']): AdminTransactionRecord['status'] {
  switch (status) {
    case 'paid':
      return 'paid'
    case 'refunded':
    case 'partially_refunded':
      return 'refunded'
    case 'failed':
    case 'disputed':
      return 'failed'
    case 'expired':
      return 'expired'
    default:
      return 'pending'
  }
}

function fulfillmentOf(
  status: PaymentOrderRow['activationStatus'],
): AdminTransactionRecord['fulfillmentStatus'] {
  switch (status) {
    case 'applied':
      return 'applied'
    case 'requires-review':
      return 'requires-review'
    case 'pending':
      return 'pending'
    default:
      return 'not-started'
  }
}

function kindOf(purpose: string): AdminTransactionRecord['kind'] {
  if (purpose === 'renew') return 'subscription-renewal'
  if (purpose === 'upgrade') return 'upgrade'
  return 'subscription-purchase'
}

function toRecord(order: PaymentOrderRow, userDisplayName: string): AdminTransactionRecord {
  return {
    id: order.id,
    displayId: `TRX-${order.id.slice(0, 8).toUpperCase()}`,
    providerReference: order.providerOrderId,
    packageId: null,
    accountId: order.accountId,
    userDisplayName,
    description: `${planName(order.planId)} plan (${order.purpose})`,
    planId: planIdOf(order.planId),
    amount: { amountMinor: order.amount, currency: order.currency },
    status: transactionStatusOf(order.status),
    fulfillmentStatus: fulfillmentOf(order.activationStatus),
    kind: kindOf(order.purpose),
    occurredAt: order.createdAt.toISOString(),
    confirmedAt: order.paidAt ? order.paidAt.toISOString() : null,
  }
}

function toSummary(record: AdminTransactionRecord): AdminTransactionSummary {
  return {
    id: record.id,
    displayId: record.displayId,
    accountId: record.accountId,
    userDisplayName: record.userDisplayName,
    description: record.description,
    amount: record.amount,
    status: record.status,
    occurredAt: record.occurredAt,
  }
}

async function accountStatusOf(accountId: string): Promise<AdminAccountStatus> {
  const restrictions = await loadEffectiveRestrictions([accountId])
  const restriction = restrictions.get(accountId)
  if (!restriction) return 'active'
  return restriction.kind === 'banned' ? 'banned' : 'suspended'
}

async function loadOrder(orderId: string): Promise<PaymentOrderRow | null> {
  if (orderId.length === 0) return null
  const [order] = await getDatabase()
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.id, orderId))
    .limit(1)
  return order ?? null
}

async function detailFor(order: PaymentOrderRow): Promise<AdminTransactionDetail> {
  const [directory, accountStatus, events] = await Promise.all([
    loadAccountDirectory([order.accountId]),
    accountStatusOf(order.accountId),
    getDatabase()
      .select({
        id: schema.paymentEvents.id,
        providerStatus: schema.paymentEvents.providerStatus,
        internalStatus: schema.paymentEvents.internalStatus,
        outcome: schema.paymentEvents.outcome,
        receivedAt: schema.paymentEvents.receivedAt,
      })
      .from(schema.paymentEvents)
      .where(eq(schema.paymentEvents.paymentOrderId, order.id))
      .orderBy(desc(schema.paymentEvents.receivedAt), desc(schema.paymentEvents.id))
      .limit(20),
  ])
  const userDisplayName = directory.get(order.accountId)?.fullName ?? 'Unknown account'
  const record = toRecord(order, userDisplayName)
  const snapshot = order.purchaseSnapshot
  const snapshotAmount = typeof snapshot.amount === 'number' ? snapshot.amount : null
  const snapshotCurrency = typeof snapshot.currency === 'string' ? snapshot.currency : null
  return {
    transaction: record,
    accountStatus,
    mismatch:
      (snapshotAmount !== null && snapshotAmount !== order.amount) ||
      (snapshotCurrency !== null && snapshotCurrency !== order.currency),
    events: events.map((event) => ({
      id: event.id,
      providerStatus: event.providerStatus,
      internalStatus: event.internalStatus,
      outcome: event.outcome,
      receivedAt: event.receivedAt.toISOString(),
    })),
  }
}

function conditionsFor(filter: AdminTransactionFilter): SQL[] {
  const search = normalizeSearch(filter.search)
  const conditions: SQL[] = []
  if (search.length > 0) {
    const pattern = likePattern(search)
    const condition = or(
      ilike(schema.paymentOrders.providerOrderId, pattern),
      ilike(schema.accounts.fullName, pattern),
      ilike(schema.user.email, pattern),
      sql`${schema.paymentOrders.id}::text ilike ${pattern}`,
    )
    if (condition) conditions.push(condition)
  }
  if (filter.status) {
    const statuses =
      filter.status === 'pending'
        ? (['created', 'pending'] as const)
        : filter.status === 'paid'
          ? (['paid'] as const)
          : filter.status === 'failed'
            ? (['failed', 'disputed'] as const)
            : (['expired'] as const)
    conditions.push(inArray(schema.paymentOrders.status, [...statuses]))
  }
  if (filter.kind) {
    const purpose =
      filter.kind === 'subscription-renewal'
        ? 'renew'
        : filter.kind === 'upgrade'
          ? 'upgrade'
          : 'subscribe'
    conditions.push(eq(schema.paymentOrders.purpose, purpose))
  }
  if (filter.dateRange !== 'any') {
    const days = filter.dateRange === 'last-7-days' ? 7 : 30
    conditions.push(
      gte(schema.paymentOrders.createdAt, new Date(Date.now() - days * 24 * 60 * 60 * 1000)),
    )
  }
  return conditions
}

function orderByFor(sort: AdminTransactionFilter['sort']) {
  if (sort === 'oldest') return [schema.paymentOrders.createdAt, schema.paymentOrders.id]
  if (sort === 'amount-desc') {
    return [sql`${schema.paymentOrders.amount} desc`, sql`${schema.paymentOrders.createdAt} desc`]
  }
  return [sql`${schema.paymentOrders.createdAt} desc`, sql`${schema.paymentOrders.id} desc`]
}

export async function listAdminTransactionsOperation(
  input: { filter: unknown; page: unknown; pageSize: unknown },
  request?: Request,
): Promise<AdminTransactionPage> {
  await requireAdminActor(request)
  const parsedFilter = AdminTransactionFilterSchema.safeParse(input.filter)
  const filter = parsedFilter.success ? parsedFilter.data : createDefaultAdminTransactionFilter()
  const pageSize = normalizePageSize(input.pageSize)
  const requestedPage = normalizePage(input.page)
  const conditions = conditionsFor(filter)
  const db = getDatabase()

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.paymentOrders)
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.paymentOrders.accountId))
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
  const total = totalRow?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, requestedPage), totalPages)
  const offset = (page - 1) * pageSize

  const rows = await db
    .select({
      order: schema.paymentOrders,
      fullName: schema.accounts.fullName,
    })
    .from(schema.paymentOrders)
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.paymentOrders.accountId))
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(...orderByFor(filter.sort))
    .limit(pageSize)
    .offset(offset)

  return {
    rows: rows.map((row) => toSummary(toRecord(row.order, row.fullName || 'Unknown account'))),
    total,
    page,
    pageSize,
    totalPages,
    firstIndex: total === 0 ? 0 : offset + 1,
    lastIndex: offset + rows.length,
  }
}

export async function getAdminTransactionOperation(
  input: { transactionId: unknown },
  request?: Request,
): Promise<AdminTransactionDetail> {
  await requireAdminActor(request)
  const transactionId = typeof input.transactionId === 'string' ? input.transactionId : ''
  const order = await loadOrder(transactionId)
  if (!order) throw new AdminReadError('not-found', 'Payment not found.')
  return detailFor(order)
}

/**
 * Administrator-triggered provider reconciliation.
 *
 * Reuses the P12 status-sync boundary: rate-limited per order, no-op for
 * terminal orders, provider failures keep canonical state. The administrator
 * never supplies the resulting status.
 */
export async function verifyPaymentStatusOperation(
  input: { transactionId: unknown },
  request?: Request,
): Promise<AdminTransactionDetail> {
  const admin = await requireAdminActor(request)
  const transactionId = typeof input.transactionId === 'string' ? input.transactionId : ''
  const order = await loadOrder(transactionId)
  if (!order) throw new AdminReadError('not-found', 'Payment not found.')

  const before = {
    status: order.status,
    activationStatus: order.activationStatus,
    providerVerifiedAt: order.providerVerifiedAt?.toISOString() ?? null,
  }
  const result = await syncPaymentOrderFromProvider(order.accountId, order.id)
  const refreshed = (await loadOrder(order.id)) ?? order
  const after = {
    status: refreshed.status,
    activationStatus: refreshed.activationStatus,
    providerVerifiedAt: refreshed.providerVerifiedAt?.toISOString() ?? null,
  }

  await getDatabase().transaction(async (tx) => {
    await recordAdminAudit(tx, {
      actorAccountId: admin.accountId,
      actorType: 'administrator',
      actionType: 'payment.reconcile',
      targetType: 'payment-order',
      targetId: order.id,
      reason: 'Administrative payment verification',
      previousState: before,
      resultingState: {
        ...after,
        outcome: result.ok ? 'queried' : result.reason,
      },
      outcome: result.ok ? 'succeeded' : 'requires-review',
    })
  })
  log.info(
    { orderId: order.id, adminAccountId: admin.accountId },
    'Administrative payment verification',
  )
  return detailFor(refreshed)
}

/** Activation retry for a verified paid order whose activation is still pending. */
export async function retryActivationOperation(
  input: { transactionId: unknown },
  request?: Request,
): Promise<AdminTransactionDetail> {
  const admin = await requireAdminActor(request)
  const transactionId = typeof input.transactionId === 'string' ? input.transactionId : ''
  const order = await loadOrder(transactionId)
  if (!order) throw new AdminReadError('not-found', 'Payment not found.')

  if (order.activationStatus === 'applied') {
    return detailFor(order)
  }
  if (order.activationStatus === 'requires-review') {
    throw new AdminMutationError(
      'conflict',
      'This activation requires review of an unresolved commercial transition. Retrying cannot bypass it.',
    )
  }
  if (order.status !== 'paid' || order.activationStatus !== 'pending') {
    throw new AdminMutationError(
      'conflict',
      'Only a verified paid order with a pending activation can be retried.',
    )
  }

  const { reconcilePaymentActivationForOrder } = await import('@/server/billing/activation')
  const outcome = await reconcilePaymentActivationForOrder(order.id)
  const refreshed = (await loadOrder(order.id)) ?? order

  await getDatabase().transaction(async (tx) => {
    await recordAdminAudit(tx, {
      actorAccountId: admin.accountId,
      actorType: 'administrator',
      actionType: 'payment.activation.retry',
      targetType: 'payment-order',
      targetId: order.id,
      reason: 'Administrative activation retry',
      previousState: { activationStatus: order.activationStatus },
      resultingState: { activationStatus: refreshed.activationStatus, outcome },
      outcome: outcome === 'applied' ? 'succeeded' : 'requires-review',
    })
  })
  return detailFor(refreshed)
}
