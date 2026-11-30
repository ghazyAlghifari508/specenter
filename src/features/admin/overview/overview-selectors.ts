import {
  ADMIN_OVERVIEW_PERIOD_LABELS,
  ADMIN_REPORTING_CURRENCY,
  adminMonthLabel,
  type AdminAttentionSummary,
  type AdminDataset,
  type AdminOverviewPeriod,
  type AdminOverviewSnapshot,
  type AdminRevenueBucket,
  type AdminTransactionRecord,
  type AdminTransactionSummary,
  type AdminUserRecord,
} from '../domain/admin-schema'
import type { Money, TransactionStatus } from '@/features/billing/domain/billing-schema'

/**
 * F21 metric definitions. All figures derive from the synthetic admin dataset
 * at the dataset's fixture clock; none are independently editable.
 */

export interface AdminPeriodRange {
  period: AdminOverviewPeriod
  /** Inclusive ISO boundary. */
  startIso: string
  /** Exclusive ISO boundary. */
  endIso: string
  label: string
}

export const ADMIN_RECENT_TRANSACTION_LIMIT = 3

function utcMonthBoundary(year: number, monthOffset: number): string {
  return new Date(Date.UTC(year, monthOffset, 1, 0, 0, 0)).toISOString()
}

export function resolveAdminPeriodRange(
  period: AdminOverviewPeriod,
  fixtureNowIso: string,
): AdminPeriodRange {
  const now = new Date(fixtureNowIso)
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()
  const offsets: Record<AdminOverviewPeriod, { start: number; end: number }> = {
    'this-month': { start: 0, end: 1 },
    'last-month': { start: -1, end: 0 },
    'last-3-months': { start: -2, end: 1 },
  }
  const offset = offsets[period]

  return {
    period,
    startIso: utcMonthBoundary(year, month + offset.start),
    endIso: utcMonthBoundary(year, month + offset.end),
    label: ADMIN_OVERVIEW_PERIOD_LABELS[period],
  }
}

function isInRange(isoDate: string, range: AdminPeriodRange): boolean {
  const time = Date.parse(isoDate)
  return time >= Date.parse(range.startIso) && time < Date.parse(range.endIso)
}

/** All-time registered users; the synthetic dataset models no removed accounts. */
export function selectTotalUsers(users: readonly AdminUserRecord[]): number {
  return users.length
}

/**
 * Counts distinct currently entitled paid subscriptions at the fixture clock.
 * Mirrors F19 `hasActivePaidEntitlement`: `active` and `ending` paid plans whose
 * paid period has not elapsed. Free, expired, and pending purchases are excluded.
 */
export function selectActivePaidSubscribers(
  users: readonly AdminUserRecord[],
  fixtureNowIso: string,
): number {
  const now = Date.parse(fixtureNowIso)
  return users.filter(
    (user) =>
      (user.planId === 'pro' || user.planId === 'max') &&
      (user.subscriptionStatus === 'active' || user.subscriptionStatus === 'ending') &&
      user.subscriptionEndsAt !== null &&
      Date.parse(user.subscriptionEndsAt) > now,
  ).length
}

/**
 * Confirmed simulated payment amounts only. Pending, failed, and expired
 * attempts carry no `confirmedAt`, and payments in another currency are
 * excluded rather than converted.
 */
export function selectConfirmedRevenue(
  transactions: readonly AdminTransactionRecord[],
  range: AdminPeriodRange,
  currency = ADMIN_REPORTING_CURRENCY,
): Money {
  let amountMinor = 0
  for (const transaction of transactions) {
    if (transaction.status !== 'paid' || transaction.confirmedAt === null) continue
    if (transaction.amount.currency !== currency) continue
    if (!isInRange(transaction.confirmedAt, range)) continue
    amountMinor += transaction.amount.amountMinor
  }
  return { amountMinor, currency }
}

export function selectNewUsers(users: readonly AdminUserRecord[], range: AdminPeriodRange): number {
  return users.filter((user) => isInRange(user.registeredAt, range)).length
}

/**
 * Rolling four-month historical window ending with the month containing the
 * selected period's endpoint. Every bucket is a calendar month, independent of
 * the Revenue metric's selected-period total.
 */
export function selectRevenueSeries(
  transactions: readonly AdminTransactionRecord[],
  range: AdminPeriodRange,
  currency = ADMIN_REPORTING_CURRENCY,
): AdminRevenueBucket[] {
  const end = new Date(Date.parse(range.endIso) - 1)
  const endYear = end.getUTCFullYear()
  const endMonth = end.getUTCMonth()
  const buckets: AdminRevenueBucket[] = []

  for (let offset = 3; offset >= 0; offset -= 1) {
    const startIso = utcMonthBoundary(endYear, endMonth - offset)
    const nextEndIso = utcMonthBoundary(endYear, endMonth - offset + 1)
    const monthKey = startIso.slice(0, 7)
    let amountMinor = 0

    for (const transaction of transactions) {
      if (transaction.status !== 'paid' || transaction.confirmedAt === null) continue
      if (transaction.amount.currency !== currency) continue
      const time = Date.parse(transaction.confirmedAt)
      if (time < Date.parse(startIso) || time >= Date.parse(nextEndIso)) continue
      amountMinor += transaction.amount.amountMinor
    }

    buckets.push({
      monthKey,
      label: adminMonthLabel(monthKey),
      amount: { amountMinor, currency },
    })
  }

  return buckets
}

/**
 * Current actionable operational records. Counts are current-state, not
 * historical totals: resolved failures and resolved CLI issues are excluded.
 */
export function selectAttentionSummary(
  dataset: Pick<AdminDataset, 'users' | 'transactions' | 'aiOperations' | 'cliSyncIssues'>,
  fixtureNowIso: string,
): AdminAttentionSummary {
  const now = Date.parse(fixtureNowIso)
  return {
    pendingPayments: dataset.transactions.filter((transaction) => transaction.status === 'pending')
      .length,
    failedGenerations: dataset.aiOperations.filter(
      (operation) => operation.status === 'failed' && !operation.failureResolved,
    ).length,
    cliSyncFailures: dataset.cliSyncIssues.filter((issue) => issue.state === 'unresolved').length,
    subscriptionsEnding: dataset.users.filter(
      (user) =>
        user.subscriptionStatus === 'ending' &&
        (user.planId === 'pro' || user.planId === 'max') &&
        user.subscriptionEndsAt !== null &&
        Date.parse(user.subscriptionEndsAt) > now,
    ).length,
  }
}

export function selectRecentTransactions(
  transactions: readonly AdminTransactionRecord[],
  limit = ADMIN_RECENT_TRANSACTION_LIMIT,
): AdminTransactionSummary[] {
  return [...transactions]
    .sort(
      (left, right) =>
        Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
        right.id.localeCompare(left.id),
    )
    .slice(0, Math.max(0, limit))
    .map((transaction) => ({
      id: transaction.id,
      displayId: transaction.displayId,
      accountId: transaction.accountId,
      userDisplayName: transaction.userDisplayName,
      description: transaction.description,
      amount: transaction.amount,
      status: transaction.status,
      occurredAt: transaction.occurredAt,
    }))
}

export function buildAdminOverviewSnapshot(input: {
  dataset: AdminDataset
  accountId: string
  period: AdminOverviewPeriod
  recentLimit?: number
}): AdminOverviewSnapshot {
  const { dataset, accountId, period, recentLimit } = input
  const range = resolveAdminPeriodRange(period, dataset.fixtureNow)
  const platformEmpty =
    dataset.users.length === 0 &&
    dataset.transactions.length === 0 &&
    dataset.aiOperations.length === 0

  return {
    accountId,
    period,
    fixtureNow: dataset.fixtureNow,
    totalUsers: selectTotalUsers(dataset.users),
    activePaidSubscribers: selectActivePaidSubscribers(dataset.users, dataset.fixtureNow),
    revenue: selectConfirmedRevenue(dataset.transactions, range),
    newUsers: selectNewUsers(dataset.users, range),
    revenueSeries: selectRevenueSeries(dataset.transactions, range),
    attention: selectAttentionSummary(dataset, dataset.fixtureNow),
    recentTransactions: selectRecentTransactions(dataset.transactions, recentLimit),
    platformEmpty,
    simulated: true,
  }
}

export function adminTransactionStatusLabel(status: TransactionStatus): string {
  if (status === 'paid') return 'Paid'
  if (status === 'pending') return 'Pending'
  if (status === 'failed') return 'Failed'
  if (status === 'expired') return 'Expired'
  return 'Refunded'
}
