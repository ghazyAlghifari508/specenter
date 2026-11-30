import { describe, expect, it } from 'vitest'
import {
  ADMIN_OVERVIEW_PERIOD_LABELS,
  AdminAiOperationsSearchSchema,
  AdminSubscriptionsSearchSchema,
  AdminSystemHealthSearchSchema,
  AdminTransactionsSearchSchema,
  adminMonthLabel,
  parseAdminSearch,
} from '@/features/admin/domain/admin-schema'
import {
  ADMIN_FIXTURE_NOW,
  ADMIN_TOTAL_USERS,
  createAdminDataset,
  createEmptyAdminDataset,
} from '@/features/admin/fixtures/admin-fixtures'
import {
  ADMIN_RECENT_TRANSACTION_LIMIT,
  buildAdminOverviewSnapshot,
  resolveAdminPeriodRange,
  selectActivePaidSubscribers,
  selectAttentionSummary,
  selectConfirmedRevenue,
  selectNewUsers,
  selectRecentTransactions,
  selectRevenueSeries,
  selectTotalUsers,
} from '@/features/admin/overview/overview-selectors'
import {
  CONFIGURED_MOCK_ADMIN_ACCOUNT_IDS,
  DEFAULT_MOCK_ADMIN_ACCOUNT_IDS,
  resolveMockAdminAccess,
} from '@/features/admin/access/admin-access-policy'
import { adminQueryKeys } from '@/features/admin/hooks/use-admin-overview'
import {
  buildAdminPageWindow,
  describeAdminPageRange,
  reconcileAdminPage,
} from '@/features/admin/shared/numbered-pagination'
import {
  decodeAdminCursor,
  encodeAdminCursor,
  paginateAdminCursor,
} from '@/features/admin/shared/cursor-model'
import {
  addVisibleSelection,
  areAllVisibleSelected,
  isVisibleSelectionIndeterminate,
  reconcileSelection,
  removeVisibleSelection,
  toggleSelectedId,
} from '@/features/admin/shared/selection'
import { AdminReadError } from '@/services/admin'
import { createMockAdminService } from '@/services/mock/admin'

const dataset = createAdminDataset()

const NOVEMBER_RANGE = resolveAdminPeriodRange('this-month', ADMIN_FIXTURE_NOW)
const OCTOBER_RANGE = resolveAdminPeriodRange('last-month', ADMIN_FIXTURE_NOW)
const QUARTER_RANGE = resolveAdminPeriodRange('last-3-months', ADMIN_FIXTURE_NOW)

function confirmedTotal(
  transactions: ReadonlyArray<{
    status: string
    confirmedAt: string | null
    amount: { amountMinor: number; currency: string }
  }>,
  startIso: string,
  endIso: string,
): number {
  return transactions
    .filter(
      (transaction) =>
        transaction.status === 'paid' &&
        transaction.confirmedAt !== null &&
        transaction.amount.currency === 'USD' &&
        Date.parse(transaction.confirmedAt) >= Date.parse(startIso) &&
        Date.parse(transaction.confirmedAt) < Date.parse(endIso),
    )
    .reduce((total, transaction) => total + transaction.amount.amountMinor, 0)
}

describe('F21 administrative access policy', () => {
  it('distinguishes every access state without deriving privilege from profile fields', () => {
    expect(resolveMockAdminAccess({ sessionStatus: 'initializing', user: null })).toEqual({
      state: 'loading',
    })
    expect(resolveMockAdminAccess({ sessionStatus: 'unauthenticated', user: null })).toEqual({
      state: 'unauthenticated',
    })
    expect(
      resolveMockAdminAccess({
        sessionStatus: 'authenticated',
        user: { id: 'ordinary-user' },
        configuredAccountIds: ['configured-admin'],
      }),
    ).toEqual({ state: 'denied' })
    expect(
      resolveMockAdminAccess({
        sessionStatus: 'authenticated',
        user: { id: 'ordinary-user' },
        configuredAccountIds: ['ordinary-user'],
      }),
    ).toEqual({ state: 'allowed', accountId: 'ordinary-user', simulated: true })
  })

  it('defaults to the explicit prototype fixture and is not driven by editable account data', () => {
    expect(DEFAULT_MOCK_ADMIN_ACCOUNT_IDS).toEqual(['mock-user-google-01'])
    expect(CONFIGURED_MOCK_ADMIN_ACCOUNT_IDS.length).toBeGreaterThan(0)

    const configured = resolveMockAdminAccess({
      sessionStatus: 'authenticated',
      user: { id: 'mock-user-google-01' },
      configuredAccountIds: ['mock-user-google-01'],
    })
    // The resolver only reads the stable account id; a display name, email,
    // plan, or profile update cannot change the decision.
    expect(configured.state).toBe('allowed')
    expect(
      resolveMockAdminAccess({
        sessionStatus: 'authenticated',
        user: { id: 'mock-user-github-01' },
        configuredAccountIds: ['mock-user-google-01'],
      }).state,
    ).toBe('denied')
  })
})

describe('F21 synthetic administrative dataset', () => {
  it('derives all-time users from the documented synthetic collection', () => {
    expect(dataset.users).toHaveLength(ADMIN_TOTAL_USERS)
    expect(selectTotalUsers(dataset.users)).toBe(1_248)
    expect(
      buildAdminOverviewSnapshot({ dataset, accountId: 'admin', period: 'this-month' }).totalUsers,
    ).toBe(1_248)
  })

  it('counts current paid entitlement and excludes free, expired, and pending purchases', () => {
    expect(selectActivePaidSubscribers(dataset.users, ADMIN_FIXTURE_NOW)).toBe(64)

    const expired = dataset.users.filter((user) => user.subscriptionStatus === 'expired')
    expect(expired).toHaveLength(3)
    expect(expired.every((user) => user.planId === 'pro')).toBe(true)
    expect(selectActivePaidSubscribers(expired, ADMIN_FIXTURE_NOW)).toBe(0)

    const morgan = dataset.users[1]
    expect(morgan?.displayName).toBe('Morgan Chen')
    expect(morgan?.subscriptionStatus).toBe('free')
    expect(
      dataset.transactions.some(
        (transaction) => transaction.accountId === morgan?.id && transaction.status === 'pending',
      ),
    ).toBe(true)
  })

  it('uses deterministic period boundaries and registration timestamps', () => {
    expect(NOVEMBER_RANGE).toEqual({
      period: 'this-month',
      startIso: '2026-11-01T00:00:00.000Z',
      endIso: '2026-12-01T00:00:00.000Z',
      label: ADMIN_OVERVIEW_PERIOD_LABELS['this-month'],
    })
    expect(OCTOBER_RANGE.startIso).toBe('2026-10-01T00:00:00.000Z')
    expect(QUARTER_RANGE.startIso).toBe('2026-09-01T00:00:00.000Z')

    expect(selectNewUsers(dataset.users, NOVEMBER_RANGE)).toBe(38)
    expect(selectNewUsers(dataset.users, OCTOBER_RANGE)).toBe(110)
    expect(selectNewUsers(dataset.users, QUARTER_RANGE)).toBe(258)
  })

  it('keeps all-time and currently active metrics independent of the selected period', () => {
    const thisMonth = buildAdminOverviewSnapshot({
      dataset,
      accountId: 'admin',
      period: 'this-month',
    })
    const lastMonth = buildAdminOverviewSnapshot({
      dataset,
      accountId: 'admin',
      period: 'last-month',
    })
    const quarter = buildAdminOverviewSnapshot({
      dataset,
      accountId: 'admin',
      period: 'last-3-months',
    })

    expect(thisMonth.totalUsers).toBe(lastMonth.totalUsers)
    expect(thisMonth.totalUsers).toBe(quarter.totalUsers)
    expect(thisMonth.activePaidSubscribers).toBe(lastMonth.activePaidSubscribers)
    expect(thisMonth.activePaidSubscribers).toBe(quarter.activePaidSubscribers)
    expect(thisMonth.newUsers).not.toBe(lastMonth.newUsers)
  })

  it('counts confirmed payments only, at confirmation time, in the reporting currency', () => {
    const unconfirmedTotal = dataset.transactions
      .filter(
        (transaction) =>
          transaction.status !== 'paid' &&
          transaction.confirmedAt === null &&
          Date.parse(transaction.occurredAt) >= Date.parse(NOVEMBER_RANGE.startIso) &&
          Date.parse(transaction.occurredAt) < Date.parse(NOVEMBER_RANGE.endIso),
      )
      .reduce((total, transaction) => total + transaction.amount.amountMinor, 0)
    expect(unconfirmedTotal).toBeGreaterThan(0)

    const revenue = selectConfirmedRevenue(dataset.transactions, NOVEMBER_RANGE)
    expect(revenue).toEqual({
      amountMinor: confirmedTotal(
        dataset.transactions,
        NOVEMBER_RANGE.startIso,
        NOVEMBER_RANGE.endIso,
      ),
      currency: 'USD',
    })
    expect(revenue.amountMinor).toBeGreaterThan(0)
  })

  it('excludes a paid attempt whose confirmation happened before the period', () => {
    const base = createEmptyAdminDataset(ADMIN_FIXTURE_NOW)
    const revenue = selectConfirmedRevenue(
      [
        {
          id: 'late-confirmation',
          displayId: 'TX-9901',
          providerReference: 'pay_ref_9901',
          packageId: null,
          accountId: 'admin-user-0001',
          userDisplayName: 'Jamie Wilson',
          description: 'Pro subscription',
          planId: 'pro',
          amount: { amountMinor: 1_900, currency: 'USD' },
          status: 'paid',
          fulfillmentStatus: 'applied',
          kind: 'subscription-renewal',
          occurredAt: '2026-11-29T10:00:00.000Z',
          confirmedAt: '2026-10-31T23:59:00.000Z',
        },
      ],
      NOVEMBER_RANGE,
    )
    expect(revenue.amountMinor).toBe(0)
    expect(base.transactions).toHaveLength(0)
  })

  it('does not add another currency into the USD total', () => {
    const usd = selectConfirmedRevenue(dataset.transactions, NOVEMBER_RANGE)
    const withEuro = selectConfirmedRevenue(
      [
        ...dataset.transactions,
        {
          id: 'eur-payment',
          displayId: 'TX-9902',
          providerReference: 'pay_ref_9902',
          packageId: null,
          accountId: 'admin-user-0001',
          userDisplayName: 'Jamie Wilson',
          description: 'Pro subscription',
          planId: 'pro',
          amount: { amountMinor: 100_000, currency: 'EUR' },
          status: 'paid',
          fulfillmentStatus: 'applied',
          kind: 'subscription-renewal',
          occurredAt: '2026-11-29T09:00:00.000Z',
          confirmedAt: '2026-11-29T09:05:00.000Z',
        },
      ],
      NOVEMBER_RANGE,
    )
    expect(withEuro).toEqual(usd)
  })

  it('keeps historical amounts immutable across dataset generations', () => {
    const again = createAdminDataset()
    const original = dataset.transactions.filter(
      (transaction) => transaction.kind === 'extra-usage',
    )
    const regenerated = again.transactions.filter(
      (transaction) => transaction.kind === 'extra-usage',
    )
    expect(regenerated.map((transaction) => transaction.amount)).toEqual(
      original.map((transaction) => transaction.amount),
    )
    expect(original.map((transaction) => transaction.description)).toEqual([
      'Extra usage (50 operations)',
      'Extra usage (100 operations)',
      'Extra usage (250 operations)',
      'Extra usage (50 operations)',
      'Extra usage (100 operations)',
      'Extra usage (250 operations)',
      'Extra usage (50 operations)',
      'Extra usage (100 operations)',
    ])
    expect(original.every((transaction) => transaction.planId === null)).toBe(true)
  })

  it('builds four zero-based revenue buckets ending at the selected period endpoint', () => {
    const series = selectRevenueSeries(dataset.transactions, NOVEMBER_RANGE)
    expect(series.map((bucket) => bucket.label)).toEqual(['Aug', 'Sep', 'Oct', 'Nov'])
    expect(series.map((bucket) => bucket.monthKey)).toEqual([
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
    ])
    expect(series[3]?.amount).toEqual(selectConfirmedRevenue(dataset.transactions, NOVEMBER_RANGE))

    const emptySeries = selectRevenueSeries([], NOVEMBER_RANGE)
    expect(emptySeries).toHaveLength(4)
    expect(emptySeries.every((bucket) => bucket.amount.amountMinor === 0)).toBe(true)
    expect(emptySeries.map((bucket) => bucket.label)).toEqual(['Aug', 'Sep', 'Oct', 'Nov'])
  })

  it('derives current attention counts from operational records', () => {
    const attention = selectAttentionSummary(dataset, ADMIN_FIXTURE_NOW)
    expect(attention).toEqual({
      pendingPayments: 3,
      failedGenerations: 5,
      cliSyncFailures: 2,
      subscriptionsEnding: 8,
    })
    expect(
      dataset.aiOperations.filter(
        (operation) => operation.status === 'failed' && operation.failureResolved,
      ),
    ).toHaveLength(2)
    expect(dataset.cliSyncIssues.filter((issue) => issue.state === 'resolved')).toHaveLength(1)
  })

  it('orders recent transactions newest-first with canonical identities and a three-row limit', () => {
    const recent = selectRecentTransactions(dataset.transactions)
    expect(recent).toHaveLength(ADMIN_RECENT_TRANSACTION_LIMIT)
    expect(recent.map((transaction) => transaction.userDisplayName)).toEqual([
      'Jamie Wilson',
      'Morgan Chen',
      'Jordan Lee',
    ])
    expect(recent.map((transaction) => transaction.status)).toEqual(['paid', 'pending', 'failed'])
    expect(new Set(recent.map((transaction) => transaction.id)).size).toBe(3)
    expect(recent[0]?.id).toBe('admin-tx-recent-jamie')
    expect(selectRecentTransactions(dataset.transactions, 1)).toHaveLength(1)
  })

  it('keeps empty platform distinct from genuine zero-period and unavailable data', () => {
    const empty = buildAdminOverviewSnapshot({
      dataset: createEmptyAdminDataset(),
      accountId: 'admin',
      period: 'this-month',
    })
    expect(empty.platformEmpty).toBe(true)
    expect(empty.totalUsers).toBe(0)
    expect(empty.revenue?.amountMinor).toBe(0)
    expect(empty.recentTransactions).toHaveLength(0)

    const populated = buildAdminOverviewSnapshot({
      dataset,
      accountId: 'admin',
      period: 'this-month',
    })
    expect(populated.platformEmpty).toBe(false)
  })

  it('echoes the identity and period for stale-result protection', () => {
    const first = buildAdminOverviewSnapshot({
      dataset,
      accountId: 'mock-user-google-01',
      period: 'this-month',
    })
    const second = buildAdminOverviewSnapshot({
      dataset,
      accountId: 'mock-user-google-01',
      period: 'last-month',
    })
    expect(first.accountId).toBe('mock-user-google-01')
    expect(first.period).toBe('this-month')
    expect(second.period).toBe('last-month')
    expect(adminQueryKeys.overview('mock-user-google-01', 'this-month')).not.toEqual(
      adminQueryKeys.overview('mock-user-google-01', 'last-month'),
    )
    expect(adminQueryKeys.overview('mock-user-google-01', 'this-month')).not.toEqual(
      adminQueryKeys.overview('mock-user-github-01', 'this-month'),
    )
  })

  it('validates drill-down filter intents and drops malformed values', () => {
    expect(parseAdminSearch(AdminTransactionsSearchSchema, { status: 'pending' })).toEqual({
      status: 'pending',
    })
    expect(parseAdminSearch(AdminTransactionsSearchSchema, { status: 'bogus' })).toEqual({})
    expect(parseAdminSearch(AdminSubscriptionsSearchSchema, { filter: 'ending' })).toEqual({
      filter: 'ending',
    })
    expect(parseAdminSearch(AdminAiOperationsSearchSchema, { status: 'failed' })).toEqual({
      status: 'failed',
    })
    expect(parseAdminSearch(AdminSystemHealthSearchSchema, { issue: 'cli-sync' })).toEqual({
      issue: 'cli-sync',
    })
    expect(adminMonthLabel('2026-11')).toBe('Nov')
  })
})

describe('F21 administrative mock service', () => {
  it('returns a deterministic snapshot for the requested identity and period', async () => {
    const service = createMockAdminService({ dataset, delayMs: 0 })
    const snapshot = await service.getOverview({
      accountId: 'mock-user-google-01',
      period: 'this-month',
    })
    expect(snapshot.accountId).toBe('mock-user-google-01')
    expect(snapshot.period).toBe('this-month')
    expect(snapshot.simulated).toBe(true)
    expect(snapshot.totalUsers).toBe(1_248)
  })

  it('reports retrieval failure separately from empty data', async () => {
    const failing = createMockAdminService({ dataset, delayMs: 0, readOutcome: 'unavailable' })
    await expect(
      failing.getOverview({ accountId: 'mock-user-google-01', period: 'this-month' }),
    ).rejects.toBeInstanceOf(AdminReadError)

    const empty = createMockAdminService({ dataset, delayMs: 0 })
    const snapshot = await empty.getOverview({
      accountId: 'mock-user-google-01',
      period: 'this-month',
      outcomeOverride: 'empty',
    })
    expect(snapshot.platformEmpty).toBe(true)
    expect(snapshot.revenue?.amountMinor).toBe(0)
  })

  it('rejects an empty administrative identity', async () => {
    const service = createMockAdminService({ dataset, delayMs: 0 })
    await expect(
      service.getOverview({ accountId: '  ', period: 'this-month' }),
    ).rejects.toBeInstanceOf(AdminReadError)
  })
})

describe('F21 pagination primitives', () => {
  it('reconciles invalid pages and describes accurate ranges', () => {
    expect(reconcileAdminPage(0, 1_248, 25)).toBe(1)
    expect(reconcileAdminPage(99, 1_248, 25)).toBe(50)
    expect(reconcileAdminPage(2, 1_248, 25)).toBe(2)
    expect(describeAdminPageRange(1, 25, 1_248).text).toBe('Showing 1–25 of 1,248')
    expect(describeAdminPageRange(50, 25, 1_248).text).toBe('Showing 1,226–1,248 of 1,248')
    expect(describeAdminPageRange(1, 25, 0).text).toBe('Showing 0 of 0')
    expect(describeAdminPageRange(99, 25, 30).text).toBe('Showing 26–30 of 30')
    // A larger page size can leave a previously valid page out of range.
    expect(reconcileAdminPage(3, 10, 100)).toBe(1)
  })

  it('renders every page for small sets and an em-dash gap for large sets', () => {
    expect(buildAdminPageWindow(1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(buildAdminPageWindow(2, 50)).toEqual([1, 2, 3, 'gap', 50])
    expect(buildAdminPageWindow(50, 50)).toEqual([1, 'gap', 49, 50])
    expect(buildAdminPageWindow(3, 50)).toEqual([1, 2, 3, 4, 'gap', 50])
  })

  it('uses opaque cursor tokens without fabricating totals or last pages', () => {
    const rows = Array.from({ length: 7 }, (_, index) => `record-${index + 1}`)
    const first = paginateAdminCursor(rows, null, 3)
    expect(first.rows).toEqual(['record-1', 'record-2', 'record-3'])
    expect(first.previousCursor).toBeNull()
    expect(first.nextCursor).not.toBeNull()
    expect(first.nextCursor).not.toContain('record')

    const second = paginateAdminCursor(rows, first.nextCursor, 3)
    expect(second.rows).toEqual(['record-4', 'record-5', 'record-6'])
    expect(second.previousCursor).not.toBeNull()
    expect(second.nextCursor).not.toBeNull()

    const last = paginateAdminCursor(rows, second.nextCursor, 3)
    expect(last.rows).toEqual(['record-7'])
    expect(last.nextCursor).toBeNull()

    expect(decodeAdminCursor(encodeAdminCursor(6))).toBe(6)
    expect(decodeAdminCursor('not-a-cursor')).toBe(0)
    expect(paginateAdminCursor(rows, 'not-a-cursor', 3).rows[0]).toBe('record-1')
  })
})

describe('F21 current-page selection primitives', () => {
  const visible = ['a', 'b', 'c']

  it('toggles actual visible IDs and supports select-all/indeterminate/clear', () => {
    const empty = new Set<string>()
    expect(areAllVisibleSelected(empty, visible)).toBe(false)
    expect(isVisibleSelectionIndeterminate(empty, visible)).toBe(false)

    const selected = addVisibleSelection(empty, visible)
    expect(selected.size).toBe(3)
    expect(areAllVisibleSelected(selected, visible)).toBe(true)

    const partial = toggleSelectedId(selected, 'b')
    expect(partial.size).toBe(2)
    expect(isVisibleSelectionIndeterminate(partial, visible)).toBe(true)
    expect(areAllVisibleSelected(partial, visible)).toBe(false)

    expect(removeVisibleSelection(selected, visible).size).toBe(0)
  })

  it('clears selections that no longer belong to the current page', () => {
    const selected = new Set(['a', 'b'])
    expect(reconcileSelection(selected, ['b', 'c'])).toEqual(new Set(['b']))
    expect(reconcileSelection(selected, [])).toEqual(new Set())
  })
})
