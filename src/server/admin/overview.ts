import '@tanstack/react-start/server-only'
import { and, count, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  AdminOverviewPeriodSchema,
  adminMonthLabel,
  type AdminAttentionSummary,
  type AdminOverviewSnapshot,
  type AdminRevenueBucket,
  type AdminTransactionSummary,
} from '@/features/admin/domain/admin-schema'
import { PLAN_CATALOG } from '@/features/pricing/pricing-content'
import { CHECKOUT_CURRENCY } from '@/server/billing/pricing-catalog'
import { createServerLogger } from '@/server/logger'
import { requireAdminActor } from './authorization'
import { countAccounts, countActivePaidSubscriptions, loadAccountDirectory } from './accounts'

const log = createServerLogger({ name: 'admin-overview' })

/**
 * Canonical dashboard metrics.
 *
 * - totalUsers: non-deleted application accounts (all time).
 * - activePaidSubscribers: subscriptions with paid time still effective now.
 * - revenue: sum of verified paid payment-order amounts whose payment occurred
 *   in the selected period. Pending, failed, expired, refunded, partially
 *   refunded and disputed orders are excluded. Mixed currencies yield an
 *   unavailable value instead of an invented exchange rate.
 * - newUsers: accounts registered within the selected period.
 * - revenueSeries: monthly buckets of the same paid amounts.
 * - attention.pendingPayments: payment orders not settled yet.
 * - attention.failedGenerations: failed AI operations completed in the period.
 * - attention.cliSyncFailures: unavailable; real CLI integration is deferred.
 * - attention.subscriptionsEnding: paid subscriptions ending in the next 7 days.
 * - recentTransactions: latest payment orders, newest first.
 */
export interface AdminOverviewInput {
  period: unknown
}

function periodRange(period: 'this-month' | 'last-month' | 'last-3-months', now: Date) {
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()
  if (period === 'this-month') {
    return {
      start: new Date(Date.UTC(year, month, 1)),
      end: new Date(Date.UTC(year, month + 1, 1)),
    }
  }
  if (period === 'last-month') {
    return {
      start: new Date(Date.UTC(year, month - 1, 1)),
      end: new Date(Date.UTC(year, month, 1)),
    }
  }
  return {
    start: new Date(Date.UTC(year, month - 2, 1)),
    end: new Date(Date.UTC(year, month + 1, 1)),
  }
}

interface PaidTotals {
  totals: Map<string, number>
  count: number
}

async function paidTotalsInRange(start: Date, end: Date): Promise<PaidTotals> {
  const rows = await getDatabase()
    .select({
      currency: schema.paymentOrders.currency,
      amount: sql<number>`coalesce(sum(${schema.paymentOrders.amount}), 0)::bigint`,
      entries: count(),
    })
    .from(schema.paymentOrders)
    .where(
      and(
        eq(schema.paymentOrders.status, 'paid'),
        gte(schema.paymentOrders.paidAt, start),
        lt(schema.paymentOrders.paidAt, end),
      ),
    )
    .groupBy(schema.paymentOrders.currency)
  const totals = new Map<string, number>()
  let entries = 0
  for (const row of rows) {
    totals.set(row.currency, Number(row.amount))
    entries += Number(row.entries)
  }
  return { totals, count: entries }
}

function resolveMoney(
  totals: Map<string, number>,
): { amountMinor: number; currency: string } | null {
  if (totals.size > 1) return null
  const entry = totals.entries().next()
  if (entry.done) {
    return { amountMinor: 0, currency: CHECKOUT_CURRENCY }
  }
  const [currency, amountMinor] = entry.value
  return { amountMinor, currency }
}

async function revenueSeriesFor(
  start: Date,
  end: Date,
  currency: string,
): Promise<AdminRevenueBucket[]> {
  const rows = await getDatabase()
    .select({
      month: sql<string>`to_char(date_trunc('month', ${schema.paymentOrders.paidAt}), 'YYYY-MM')`,
      amount: sql<number>`coalesce(sum(${schema.paymentOrders.amount}), 0)::bigint`,
    })
    .from(schema.paymentOrders)
    .where(
      and(
        eq(schema.paymentOrders.status, 'paid'),
        eq(schema.paymentOrders.currency, currency),
        gte(schema.paymentOrders.paidAt, start),
        lt(schema.paymentOrders.paidAt, end),
      ),
    )
    .groupBy(sql`date_trunc('month', ${schema.paymentOrders.paidAt})`)
    .orderBy(sql`date_trunc('month', ${schema.paymentOrders.paidAt})`)
  const byMonth = new Map(rows.map((row) => [row.month, Number(row.amount)]))

  const buckets: AdminRevenueBucket[] = []
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1))
  while (cursor < end && buckets.length < 6) {
    const monthKey = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`
    buckets.push({
      monthKey,
      label: adminMonthLabel(monthKey),
      amount: { amountMinor: byMonth.get(monthKey) ?? 0, currency },
    })
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return buckets
}

function transactionStatusOf(
  status: (typeof schema.PAYMENT_ORDER_STATUSES)[number],
): AdminTransactionSummary['status'] {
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

async function recentTransactionSummaries(limit = 5): Promise<AdminTransactionSummary[]> {
  const db = getDatabase()
  const rows = await db
    .select({
      id: schema.paymentOrders.id,
      accountId: schema.paymentOrders.accountId,
      planId: schema.paymentOrders.planId,
      amount: schema.paymentOrders.amount,
      currency: schema.paymentOrders.currency,
      status: schema.paymentOrders.status,
      createdAt: schema.paymentOrders.createdAt,
    })
    .from(schema.paymentOrders)
    .orderBy(desc(schema.paymentOrders.createdAt), desc(schema.paymentOrders.id))
    .limit(limit)
  const directory = await loadAccountDirectory(rows.map((row) => row.accountId))
  return rows.map((row) => {
    const planId =
      row.planId === 'starter' || row.planId === 'pro' || row.planId === 'max' ? row.planId : 'free'
    return {
      id: row.id,
      displayId: `TRX-${row.id.slice(0, 8).toUpperCase()}`,
      accountId: row.accountId,
      userDisplayName: directory.get(row.accountId)?.fullName ?? 'Unknown account',
      description: `${PLAN_CATALOG[planId].name} plan`,
      amount: { amountMinor: row.amount, currency: row.currency },
      status: transactionStatusOf(row.status),
      occurredAt: row.createdAt.toISOString(),
    }
  })
}

async function attentionSummary(periodStart: Date, now: Date): Promise<AdminAttentionSummary> {
  const db = getDatabase()
  const [pending] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.paymentOrders)
    .where(inArray(schema.paymentOrders.status, ['created', 'pending']))
  const [failed] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.executionOperations)
    .where(
      and(
        eq(schema.executionOperations.status, 'failed'),
        gte(schema.executionOperations.completedAt, periodStart),
      ),
    )
  const [ending] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.subscriptions)
    .where(
      and(
        inArray(schema.subscriptions.status, ['active', 'ending']),
        gte(schema.subscriptions.periodEnd, now),
        lt(schema.subscriptions.periodEnd, new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)),
      ),
    )
  return {
    pendingPayments: pending?.count ?? 0,
    failedGenerations: failed?.count ?? 0,
    // Real CLI integration (M22) is deferred; no sync failures can be observed.
    cliSyncFailures: null,
    subscriptionsEnding: ending?.count ?? 0,
  }
}

export async function getAdminOverviewOperation(
  input: AdminOverviewInput,
  request?: Request,
): Promise<AdminOverviewSnapshot> {
  const admin = await requireAdminActor(request)
  const parsedPeriod = AdminOverviewPeriodSchema.safeParse(input.period)
  const period = parsedPeriod.success ? parsedPeriod.data : 'this-month'
  const now = new Date()
  const { start, end } = periodRange(period, now)

  const [totalUsers, activePaidSubscribers, paid, newUsers, attention, recentTransactions] =
    await Promise.all([
      countAccounts(),
      countActivePaidSubscriptions(now),
      paidTotalsInRange(start, end),
      getDatabase()
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.accounts)
        .where(
          and(
            gte(schema.accounts.createdAt, start),
            lt(schema.accounts.createdAt, end),
            sql`${schema.accounts.deletedAt} is null`,
          ),
        )
        .then((rows) => rows[0]?.count ?? 0),
      attentionSummary(start, now),
      recentTransactionSummaries(),
    ])

  const revenue = resolveMoney(paid.totals)
  const revenueSeries =
    revenue && paid.count > 0 ? await revenueSeriesFor(start, end, revenue.currency) : []

  log.debug({ period, totalUsers, paidOrders: paid.count }, 'Administrative overview queried')
  return {
    accountId: admin.accountId,
    period,
    fixtureNow: now.toISOString(),
    totalUsers,
    activePaidSubscribers,
    revenue,
    newUsers,
    revenueSeries,
    attention,
    recentTransactions,
    platformEmpty: totalUsers === 0,
    simulated: false,
  }
}
