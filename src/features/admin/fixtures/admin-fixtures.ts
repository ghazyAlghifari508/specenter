import { getDemoMonthlyAllowance } from '@/features/billing/domain/billing-catalog'
import {
  ADMIN_FIXTURE_NOW,
  ADMIN_REPORTING_CURRENCY,
  type AdminAiOperationRecord,
  type AdminCliSyncIssue,
  type AdminAuditEntry,
  type AdminDataset,
  type AdminIncidentRecord,
  type AdminPackageEntry,
  type AdminPlanEntry,
  type AdminRestriction,
  type AdminSubscriptionRecord,
  type AdminTransactionRecord,
  type AdminUserRecord,
} from '../domain/admin-schema'

export { ADMIN_FIXTURE_NOW }

/**
 * Deterministic synthetic platform fixtures for the F21-F24 administrative
 * prototype. They are generated in-memory from a fixed fixture clock and never
 * read real accounts, projects, billing records, or provider data.
 */

export const ADMIN_TOTAL_USERS = 1_248

const FIRST_NAMES = [
  'Jamie',
  'Morgan',
  'Jordan',
  'Alex',
  'Taylor',
  'Casey',
  'Riley',
  'Avery',
  'Quinn',
  'Rowan',
  'Skyler',
  'Parker',
  'Drew',
  'Hayden',
  'Emerson',
  'Finley',
  'Reese',
  'Sage',
  'Blake',
  'Cameron',
  'Dakota',
  'Elliot',
  'Harper',
  'Jesse',
] as const

const LAST_NAMES = [
  'Wilson',
  'Chen',
  'Lee',
  'Morgan',
  'Rivera',
  'Patel',
  'Nguyen',
  'Kim',
  'Garcia',
  'Silva',
  'Bennett',
  'Carter',
  'Diaz',
  'Evans',
  'Foster',
  'Gray',
  'Hughes',
  'Ito',
  'Jensen',
  'Khan',
  'Lopez',
  'Miller',
  'Novak',
  'Okafor',
] as const

const MONTH_KEYS = [
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
] as const

const MONTH_COUNTS = [90, 96, 102, 108, 110, 112, 104, 132, 136, 110, 110, 38] as const

const PAID_SUBSCRIBER_COUNT = 64
const PAID_START_MONTH_INDEX = 4

const EXTRA_USAGE_PACKAGES = [
  { quantity: 50, amountMinor: 900 },
  { quantity: 100, amountMinor: 1_600 },
  { quantity: 250, amountMinor: 3_500 },
] as const

/** Deterministic monthly usage percentages for the paid subscriber positions. */
const PAID_USAGE_PERCENTS = [42, 92, 64, 78, 15, 55, 30, 88] as const
/** Deterministic monthly usage percentages for free accounts, by user index. */
const FREE_USAGE_PERCENTS = [33, 78, 15, 64, 51, 20, 70, 45] as const

type AdminTransactionDraft = Omit<
  AdminTransactionRecord,
  'displayId' | 'providerReference' | 'packageId'
>

const ADMIN_PLAN_SEEDS: readonly AdminPlanEntry[] = [
  {
    id: 'free',
    name: 'Free',
    monthlyPrice: { amountMinor: 0, currency: ADMIN_REPORTING_CURRENCY },
    monthlyAllowance: 20,
    extraUsageEnabled: false,
    availability: 'published',
    displayOrder: 1,
    updatedAt: ADMIN_FIXTURE_NOW,
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPrice: { amountMinor: 1_900, currency: ADMIN_REPORTING_CURRENCY },
    monthlyAllowance: 100,
    extraUsageEnabled: true,
    availability: 'published',
    displayOrder: 2,
    updatedAt: ADMIN_FIXTURE_NOW,
  },
  {
    id: 'max',
    name: 'Max',
    monthlyPrice: { amountMinor: 4_900, currency: ADMIN_REPORTING_CURRENCY },
    monthlyAllowance: 350,
    extraUsageEnabled: true,
    availability: 'published',
    displayOrder: 3,
    updatedAt: ADMIN_FIXTURE_NOW,
  },
]

const ADMIN_PACKAGE_SEEDS: readonly AdminPackageEntry[] = [
  {
    id: 'extra-usage-50',
    name: '50 AI usage',
    quantity: 50,
    price: { amountMinor: 900, currency: ADMIN_REPORTING_CURRENCY },
    eligiblePlanIds: ['pro', 'max'],
    availability: 'published',
    displayOrder: 1,
    updatedAt: ADMIN_FIXTURE_NOW,
  },
  {
    id: 'extra-usage-100',
    name: '100 AI usage',
    quantity: 100,
    price: { amountMinor: 1_600, currency: ADMIN_REPORTING_CURRENCY },
    eligiblePlanIds: ['pro', 'max'],
    availability: 'published',
    displayOrder: 2,
    updatedAt: ADMIN_FIXTURE_NOW,
  },
  {
    id: 'extra-usage-250',
    name: '250 AI usage',
    quantity: 250,
    price: { amountMinor: 3_500, currency: ADMIN_REPORTING_CURRENCY },
    eligiblePlanIds: ['pro', 'max'],
    availability: 'published',
    displayOrder: 3,
    updatedAt: ADMIN_FIXTURE_NOW,
  },
]

function pick<T>(items: readonly T[], index: number): T {
  const item = items[index % items.length]
  if (item === undefined) {
    throw new Error('Administrative fixture pool is empty.')
  }
  return item
}

function percentOf(granted: number, percent: number): number {
  return Math.round((granted * percent) / 100)
}

function utcIso(year: number, monthIndex: number, day: number, hour = 9, minute = 0): string {
  return new Date(Date.UTC(year, monthIndex, day, hour, minute)).toISOString()
}

function monthKeyParts(monthKey: string): { year: number; monthIndex: number } {
  const [yearPart, monthPart] = monthKey.split('-')
  return { year: Number(yearPart), monthIndex: Number(monthPart) - 1 }
}

function addMinutes(isoDate: string, minutes: number): string {
  return new Date(Date.parse(isoDate) + minutes * 60_000).toISOString()
}

function buildUsers(): AdminUserRecord[] {
  const users: AdminUserRecord[] = []
  let cursor = 0

  for (const [monthIndex, count] of MONTH_COUNTS.entries()) {
    const monthKey = pick(MONTH_KEYS, monthIndex)
    const { year, monthIndex: calendarMonth } = monthKeyParts(monthKey)

    for (let dayOffset = 0; dayOffset < count; dayOffset += 1) {
      const first = pick(FIRST_NAMES, cursor)
      const last = pick(LAST_NAMES, Math.floor(cursor / FIRST_NAMES.length))
      const serial = String(cursor + 1).padStart(4, '0')
      users.push({
        id: `admin-user-${serial}`,
        userId: `usr_${1042 + cursor}`,
        displayName: `${first} ${last}`,
        email: `${first.toLowerCase()}.${last.toLowerCase()}.${serial}@example.com`,
        signInProvider: cursor % 2 === 0 ? 'google' : 'github',
        registeredAt: utcIso(year, calendarMonth, 1 + (dayOffset % 27), 8 + (cursor % 10)),
        planId: 'free',
        subscriptionStatus: 'free',
        subscriptionInterval: null,
        subscriptionStartedAt: null,
        subscriptionEndsAt: null,
        monthlyUsagePercent: null,
        restriction: null,
      })
      cursor += 1
    }
  }

  return users
}

interface SourceIdentity {
  displayName: string
  email: string
  id?: string
  signInProvider?: 'google' | 'github'
}

const SOURCE_IDENTITIES: Readonly<Record<number, SourceIdentity>> = {
  0: { displayName: 'Jamie Wilson', email: 'jamie.wilson@example.com' },
  1: { displayName: 'Morgan Chen', email: 'morgan.chen@example.com' },
  2: { displayName: 'Jordan Lee', email: 'jordan.lee@example.com' },
  3: { displayName: 'Alex Morgan', email: 'alex.morgan@example.com' },
  4: { displayName: 'Taylor Brooks', email: 'taylor.brooks@example.com' },
  5: {
    displayName: 'Alex Rivera',
    email: 'alex.rivera@example.com',
    id: 'mock-user-github-01',
    signInProvider: 'github',
  },
  11: { displayName: 'Casey Smith', email: 'casey.smith@example.com' },
}

function applySourceIdentities(users: AdminUserRecord[]): void {
  for (const [rawIndex, identity] of Object.entries(SOURCE_IDENTITIES)) {
    const index = Number(rawIndex)
    const user = users[index]
    if (!user) {
      continue
    }
    users[index] = {
      ...user,
      id: identity.id ?? user.id,
      displayName: identity.displayName,
      email: identity.email,
      signInProvider: identity.signInProvider ?? user.signInProvider,
    }
  }
}

function paidUserIndexes(): number[] {
  const indexes = [0]
  for (let index = 4; indexes.length < PAID_SUBSCRIBER_COUNT; index += 7) {
    indexes.push(index)
  }
  return indexes
}

function assignSubscriptions(users: AdminUserRecord[]): void {
  const paidIndexes = paidUserIndexes()

  for (const [position, userIndex] of paidIndexes.entries()) {
    const user = users[userIndex]
    if (!user) {
      continue
    }
    const planId = position % 6 === 3 ? 'max' : 'pro'
    const interval = position % 8 === 6 ? 'yearly' : 'monthly'
    const ending = position % 8 === 5
    const startMonthKey = pick(MONTH_KEYS, PAID_START_MONTH_INDEX + (position % 8))
    const endsAt = ending
      ? utcIso(2026, 11, 10 + (position % 12), 0, 0)
      : interval === 'yearly'
        ? utcIso(2027, 5, 15, 0, 0)
        : utcIso(2026, 11, 20 + (position % 9), 0, 0)

    users[userIndex] = {
      ...user,
      planId,
      subscriptionStatus: ending ? 'ending' : 'active',
      subscriptionInterval: interval,
      subscriptionStartedAt: (() => {
        const { year, monthIndex } = monthKeyParts(startMonthKey)
        return utcIso(year, monthIndex, 1, 0, 0)
      })(),
      subscriptionEndsAt: endsAt,
    }
  }

  for (const userIndex of [900, 950, 1000]) {
    const user = users[userIndex]
    if (!user) {
      continue
    }
    users[userIndex] = {
      ...user,
      planId: 'pro',
      subscriptionStatus: 'expired',
      subscriptionInterval: 'monthly',
      subscriptionStartedAt: utcIso(2026, 7, 15, 0, 0),
      subscriptionEndsAt: utcIso(2026, 9, 15, 0, 0),
    }
  }
}

/** Seeded restrictions matching the approved restriction frames. */
function seedRestrictions(users: AdminUserRecord[]): void {
  const suspended = users[4]
  if (suspended) {
    users[4] = {
      ...suspended,
      restriction: {
        accountId: suspended.id,
        kind: 'suspended',
        reason: 'Violation of platform usage policy',
        endsAt: '2026-12-06T12:00:00.000Z',
        createdAt: '2026-11-30T09:00:00.000Z',
        createdBy: 'mock-user-google-01',
      },
    }
  }

  const banned = users[2]
  if (banned) {
    users[2] = {
      ...banned,
      restriction: {
        accountId: banned.id,
        kind: 'banned',
        reason: 'Repeated abuse',
        endsAt: null,
        createdAt: '2026-11-28T10:00:00.000Z',
        createdBy: 'mock-user-google-01',
      },
    }
  }
}

function buildSubscriptionTransactions(users: AdminUserRecord[]): AdminTransactionDraft[] {
  const transactions: AdminTransactionDraft[] = []
  const paidIndexes = paidUserIndexes()
  const recentUserId = users[0]?.id

  for (const [position, userIndex] of paidIndexes.entries()) {
    const user = users[userIndex]
    if (!user) {
      continue
    }
    const startMonthIndex = PAID_START_MONTH_INDEX + (position % 8)
    const monthlyAmountMinor = user.planId === 'max' ? 3_900 : 1_900
    const yearly = user.subscriptionInterval === 'yearly'

    for (let monthIndex = Math.max(7, startMonthIndex); monthIndex <= 11; monthIndex += 1) {
      if (yearly && monthIndex !== startMonthIndex) {
        continue
      }
      // Jamie's November subscription payment is the explicit source-aligned
      // recent transaction below; generating it twice would double-count it.
      if (user.id === recentUserId && monthIndex === 11) {
        continue
      }
      const monthKey = pick(MONTH_KEYS, monthIndex)
      const { year, monthIndex: calendarMonth } = monthKeyParts(monthKey)
      const occurredAt = utcIso(year, calendarMonth, 3 + (position % 20), 7 + (position % 12), 15)
      const firstPayment = monthIndex === Math.max(7, startMonthIndex)

      transactions.push({
        id: `admin-tx-${user.id}-${monthKey}`,
        accountId: user.id,
        userDisplayName: user.displayName,
        description: user.planId === 'max' ? 'Max subscription' : 'Pro subscription',
        planId: user.planId,
        amount: {
          amountMinor: yearly ? monthlyAmountMinor * 12 : monthlyAmountMinor,
          currency: ADMIN_REPORTING_CURRENCY,
        },
        status: 'paid',
        fulfillmentStatus: position === 10 && monthIndex === 11 ? 'pending' : 'applied',
        kind: firstPayment ? 'subscription-purchase' : 'subscription-renewal',
        occurredAt,
        confirmedAt: addMinutes(occurredAt, 5),
      })
    }
  }

  return transactions
}

function buildExtraUsageTransactions(users: AdminUserRecord[]): AdminTransactionDraft[] {
  const transactions: AdminTransactionDraft[] = []
  const paidIndexes = paidUserIndexes()

  for (let index = 0; index < 8; index += 1) {
    const user = users[pick(paidIndexes, index)]
    const packageOption = pick(EXTRA_USAGE_PACKAGES, index)
    if (!user) {
      continue
    }
    const occurredAt = utcIso(2026, 10, 5 + index, 10, 30)
    transactions.push({
      id: `admin-tx-extra-${index + 1}`,
      accountId: user.id,
      userDisplayName: user.displayName,
      description: `Extra usage (${packageOption.quantity} operations)`,
      planId: null,
      amount: { amountMinor: packageOption.amountMinor, currency: ADMIN_REPORTING_CURRENCY },
      status: 'paid',
      fulfillmentStatus: 'applied',
      kind: 'extra-usage',
      occurredAt,
      confirmedAt: addMinutes(occurredAt, 3),
    })
  }

  return transactions
}

function buildUpgradeTransactions(users: AdminUserRecord[]): AdminTransactionDraft[] {
  const paidIndexes = paidUserIndexes()
  const upgrades = [
    { position: 1, amountMinor: 2_000, day: 14 },
    { position: 9, amountMinor: 4_000, day: 16 },
  ] as const

  return upgrades.flatMap((upgrade, index) => {
    const user = users[pick(paidIndexes, upgrade.position)]
    if (!user) {
      return []
    }
    const occurredAt = utcIso(2026, 10, upgrade.day, 12, 0)
    return [
      {
        id: `admin-tx-upgrade-${index + 1}`,
        accountId: user.id,
        userDisplayName: user.displayName,
        description: 'Upgrade to Max',
        planId: 'max' as const,
        amount: { amountMinor: upgrade.amountMinor, currency: ADMIN_REPORTING_CURRENCY },
        status: 'paid' as const,
        fulfillmentStatus: 'applied' as const,
        kind: 'upgrade' as const,
        occurredAt,
        confirmedAt: addMinutes(occurredAt, 4),
      },
    ]
  })
}

function buildRecentSourceTransactions(users: AdminUserRecord[]): AdminTransactionDraft[] {
  const jamie = users[0]
  const morgan = users[1]
  const jordan = users[2]
  if (!jamie || !morgan || !jordan) {
    return []
  }

  const description = 'Pro subscription'
  const amount = { amountMinor: 1_900, currency: ADMIN_REPORTING_CURRENCY }
  const jamieOccurredAt = '2026-11-29T15:00:00.000Z'
  const morganOccurredAt = '2026-11-29T12:00:00.000Z'
  const jordanOccurredAt = '2026-11-28T18:00:00.000Z'

  return [
    {
      id: 'admin-tx-recent-jamie',
      accountId: jamie.id,
      userDisplayName: 'Jamie Wilson',
      description,
      planId: 'pro',
      amount,
      status: 'paid',
      fulfillmentStatus: 'applied',
      kind: 'subscription-renewal',
      occurredAt: jamieOccurredAt,
      confirmedAt: addMinutes(jamieOccurredAt, 2),
    },
    {
      id: 'admin-tx-recent-morgan',
      accountId: morgan.id,
      userDisplayName: 'Morgan Chen',
      description,
      planId: 'pro',
      amount,
      status: 'pending',
      fulfillmentStatus: 'not-started',
      kind: 'subscription-purchase',
      occurredAt: morganOccurredAt,
      confirmedAt: null,
    },
    {
      id: 'admin-tx-recent-jordan',
      accountId: jordan.id,
      userDisplayName: 'Jordan Lee',
      description,
      planId: 'pro',
      amount,
      status: 'failed',
      fulfillmentStatus: 'not-started',
      kind: 'subscription-purchase',
      occurredAt: jordanOccurredAt,
      confirmedAt: null,
    },
  ]
}

function buildUnsettledTransactions(users: AdminUserRecord[]): AdminTransactionDraft[] {
  const pendingAttempts = [
    { userIndex: 3, amountMinor: 1_900, occurredAt: '2026-11-26T10:00:00.000Z' },
    { userIndex: 8, amountMinor: 3_900, occurredAt: '2026-11-25T14:00:00.000Z' },
  ] as const

  const failedAttempts = [
    { userIndex: 9, amountMinor: 1_900, occurredAt: '2026-11-20T09:00:00.000Z' },
    { userIndex: 10, amountMinor: 3_900, occurredAt: '2026-11-19T11:00:00.000Z' },
    { userIndex: 14, amountMinor: 1_900, occurredAt: '2026-11-17T13:00:00.000Z' },
  ] as const

  const expiredAttempts = [
    { userIndex: 12, amountMinor: 1_900, occurredAt: '2026-11-18T08:00:00.000Z' },
  ] as const

  const transactions: AdminTransactionDraft[] = []

  for (const [index, attempt] of pendingAttempts.entries()) {
    const user = users[attempt.userIndex]
    if (!user) {
      continue
    }
    transactions.push({
      id: `admin-tx-pending-${index + 1}`,
      accountId: user.id,
      userDisplayName: user.displayName,
      description: 'Pro subscription',
      planId: 'pro',
      amount: { amountMinor: attempt.amountMinor, currency: ADMIN_REPORTING_CURRENCY },
      status: 'pending',
      fulfillmentStatus: 'not-started',
      kind: 'subscription-purchase',
      occurredAt: attempt.occurredAt,
      confirmedAt: null,
    })
  }

  for (const [index, attempt] of failedAttempts.entries()) {
    const user = users[attempt.userIndex]
    if (!user) {
      continue
    }
    transactions.push({
      id: `admin-tx-failed-${index + 1}`,
      accountId: user.id,
      userDisplayName: user.displayName,
      description: 'Pro subscription',
      planId: 'pro',
      amount: { amountMinor: attempt.amountMinor, currency: ADMIN_REPORTING_CURRENCY },
      status: 'failed',
      fulfillmentStatus: 'not-started',
      kind: 'subscription-purchase',
      occurredAt: attempt.occurredAt,
      confirmedAt: null,
    })
  }

  for (const [index, attempt] of expiredAttempts.entries()) {
    const user = users[attempt.userIndex]
    if (!user) {
      continue
    }
    transactions.push({
      id: `admin-tx-expired-${index + 1}`,
      accountId: user.id,
      userDisplayName: user.displayName,
      description: 'Pro subscription',
      planId: 'pro',
      amount: { amountMinor: attempt.amountMinor, currency: ADMIN_REPORTING_CURRENCY },
      status: 'expired',
      fulfillmentStatus: 'not-started',
      kind: 'subscription-purchase',
      occurredAt: attempt.occurredAt,
      confirmedAt: null,
    })
  }

  return transactions
}

type AdminOperationDraft = Omit<AdminAiOperationRecord, 'displayId'>

function buildAiOperations(users: AdminUserRecord[]): AdminAiOperationRecord[] {
  const drafts: AdminOperationDraft[] = []
  const names = [
    'Discovery analysis',
    'Tech stack recommendation',
    'Spec generation',
    'Acceptance criteria generation',
    'Task decomposition',
  ] as const
  const errors = [
    'Provider timeout (sanitized)',
    'Rate limit (sanitized)',
    'Invalid response (sanitized)',
  ] as const
  const durations = [24, 18, 12, 31, 45, 9, 72, 28] as const

  for (let index = 0; index < 5; index += 1) {
    const user = users[20 + index]
    const occurredAt =
      index < 3
        ? utcIso(2026, 10, 29, 13 + index, 5)
        : index === 3
          ? utcIso(2026, 10, 28, 15, 10)
          : utcIso(2026, 10, 27, 12, 30)
    drafts.push({
      id: `admin-ai-failed-${index + 1}`,
      accountId: user?.id ?? 'admin-user-unknown',
      operation: pick(names, index),
      provider: 'Configured provider',
      status: 'failed',
      durationSeconds: 60 + index * 3,
      errorCategory: pick(errors, index),
      usageAccounting: 'requires-review',
      failureResolved: false,
      retriedAt: null,
      occurredAt,
    })
  }

  for (let index = 0; index < 2; index += 1) {
    const user = users[40 + index]
    drafts.push({
      id: `admin-ai-resolved-${index + 1}`,
      accountId: user?.id ?? 'admin-user-unknown',
      operation: pick(names, index + 1),
      provider: 'Configured provider',
      status: 'failed',
      durationSeconds: 42 + index * 11,
      errorCategory: pick(errors, index + 1),
      usageAccounting: 'applied',
      failureResolved: true,
      retriedAt: utcIso(2026, 10, 27, 9, 0),
      occurredAt: utcIso(2026, 10, 26 - index, 10 + index * 4, 10),
    })
  }

  for (let index = 0; index < 20; index += 1) {
    const user = users[60 + index]
    drafts.push({
      id: `admin-ai-succeeded-${index + 1}`,
      accountId: user?.id ?? 'admin-user-unknown',
      operation: pick(names, index),
      provider: 'Configured provider',
      status: 'succeeded',
      durationSeconds: pick(durations, index),
      errorCategory: null,
      usageAccounting: 'applied',
      failureResolved: false,
      retriedAt: null,
      occurredAt: utcIso(2026, 10, 20 + (index % 10), 13 + (index % 5), 5),
    })
  }

  return drafts.map((draft, index) => ({ ...draft, displayId: `OP-${1001 + index}` }))
}

function buildIncidents(): AdminIncidentRecord[] {
  return [
    {
      id: 'inc-2001',
      service: 'AI provider',
      title: 'Elevated generation failures',
      summary:
        'Simulated generation failures exceeded the alert threshold. Investigation is ongoing; no customer data was exposed.',
      startedAt: '2026-11-29T10:12:00.000Z',
      status: 'investigating',
    },
    {
      id: 'inc-2002',
      service: 'CLI synchronization',
      title: 'Delayed CLI sync acknowledgements',
      summary:
        'Simulated sync acknowledgements were delayed for some workspaces and have recovered.',
      startedAt: '2026-11-21T16:40:00.000Z',
      status: 'resolved',
    },
    {
      id: 'inc-2003',
      service: 'Application API',
      title: 'Intermittent request latency',
      summary: 'Simulated latency spike observed and resolved without data loss.',
      startedAt: '2026-11-15T08:05:00.000Z',
      status: 'resolved',
    },
    {
      id: 'inc-2004',
      service: 'Background workers',
      title: 'Queue backlog',
      summary: 'Simulated worker backlog drained after automatic retries.',
      startedAt: '2026-11-09T13:20:00.000Z',
      status: 'resolved',
    },
  ]
}

function buildAuditEntries(users: AdminUserRecord[]): AdminAuditEntry[] {
  const actions = [
    'Account banned',
    'Subscription extended',
    'Plan updated',
    'Sessions revoked',
    'Account access restored',
    'Usage corrected',
    'Payment verified',
    'Account suspended',
    'Subscription revoked',
  ] as const
  const administrators = ['Alex Morgan', 'Jordan Lee'] as const

  return Array.from({ length: 30 }, (_, index) => {
    const user = users[40 + index * 7] ?? users[0]
    const action = pick(actions, index)
    const target =
      action === 'Plan updated'
        ? pick(['Pro', 'Max', 'Free'], index)
        : `User #${(user?.userId ?? 'usr_1042').replace('usr_', '')}`
    const result = index % 9 === 0 ? ('failure' as const) : ('success' as const)
    return {
      id: `audit-${3001 + index}`,
      action,
      target,
      performedBy: pick(administrators, index),
      occurredAt: utcIso(2026, 10, 29 - (index % 10), 9 + (index % 8), 15),
      result,
      detail:
        result === 'failure'
          ? `Simulated ${action.toLowerCase()} attempt failed the permission check; no changes were made.`
          : `Simulated ${action.toLowerCase()} recorded for ${target}.`,
    }
  })
}

function buildCliSyncIssues(users: AdminUserRecord[]): AdminCliSyncIssue[] {
  return [
    {
      id: 'admin-cli-sync-1',
      accountId: users[30]?.id ?? 'admin-user-unknown',
      state: 'unresolved',
      occurredAt: '2026-11-10T11:20:00.000Z',
    },
    {
      id: 'admin-cli-sync-2',
      accountId: users[31]?.id ?? 'admin-user-unknown',
      state: 'unresolved',
      occurredAt: '2026-11-21T16:40:00.000Z',
    },
    {
      id: 'admin-cli-sync-3',
      accountId: users[32]?.id ?? 'admin-user-unknown',
      state: 'resolved',
      occurredAt: '2026-11-08T09:15:00.000Z',
    },
  ]
}

function buildUsage(
  user: AdminUserRecord,
  percent: number,
  status: 'available' | 'inactive',
): AdminSubscriptionRecord['usage'] {
  const allowance = getDemoMonthlyAllowance(user.planId)
  return {
    status,
    allowance,
    consumed: percentOf(allowance, percent),
    reserved: 0,
    periodStart: user.subscriptionStartedAt,
    periodEnd: user.subscriptionEndsAt,
    policyVersion: `fixture-policy-${user.planId}`,
  }
}

function buildSubscriptions(
  users: AdminUserRecord[],
  transactions: readonly AdminTransactionRecord[],
): AdminSubscriptionRecord[] {
  const subscriptions: AdminSubscriptionRecord[] = []
  const paidIndexes = paidUserIndexes()

  for (const [position, userIndex] of paidIndexes.entries()) {
    const user = users[userIndex]
    if (!user || user.subscriptionStatus === 'free') {
      continue
    }
    const percent = pick(PAID_USAGE_PERCENTS, position)
    const latestTransaction = transactions
      .filter((transaction) => transaction.accountId === user.id)
      .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))[0]

    subscriptions.push({
      id: `sub_${2041 + position}`,
      accountId: user.id,
      userDisplayName: user.displayName,
      source: position % 11 === 5 ? 'granted' : 'paid',
      subscription: {
        planId: user.planId,
        effectivePlanId: user.subscriptionStatus === 'expired' ? 'free' : user.planId,
        status: user.subscriptionStatus,
        billingInterval: user.subscriptionInterval,
        periodStart: user.subscriptionStartedAt,
        periodEnd: user.subscriptionEndsAt,
        cancelAtPeriodEnd: user.subscriptionStatus === 'ending',
        scheduledPlanId: null,
        revision: 1,
        paidEntitlementActive:
          user.subscriptionStatus === 'active' || user.subscriptionStatus === 'ending',
      },
      usage: buildUsage(user, percent, 'available'),
      linkedTransactionId: latestTransaction?.id ?? null,
      updatedAt: latestTransaction?.occurredAt ?? user.subscriptionEndsAt ?? ADMIN_FIXTURE_NOW,
    })
  }

  for (const [index, userIndex] of [900, 950, 1000].entries()) {
    const user = users[userIndex]
    if (!user) {
      continue
    }
    subscriptions.push({
      id: `sub_${3001 + index}`,
      accountId: user.id,
      userDisplayName: user.displayName,
      source: 'paid',
      subscription: {
        planId: user.planId,
        effectivePlanId: user.subscriptionStatus === 'expired' ? 'free' : user.planId,
        status: user.subscriptionStatus,
        billingInterval: user.subscriptionInterval,
        periodStart: user.subscriptionStartedAt,
        periodEnd: user.subscriptionEndsAt,
        cancelAtPeriodEnd: false,
        scheduledPlanId: null,
        revision: 1,
        paidEntitlementActive:
          user.subscriptionStatus === 'active' || user.subscriptionStatus === 'ending',
      },
      usage: buildUsage(user, pick(PAID_USAGE_PERCENTS, index + 3), 'inactive'),
      linkedTransactionId: null,
      updatedAt: user.subscriptionEndsAt ?? ADMIN_FIXTURE_NOW,
    })
  }

  return subscriptions
}

function patchUsagePercents(
  users: AdminUserRecord[],
  subscriptions: readonly AdminSubscriptionRecord[],
): void {
  const percentByAccount = new Map<string, number>()
  for (const subscription of subscriptions) {
    const allowance = subscription.usage.allowance
    const percent =
      allowance === null || allowance === 0
        ? 0
        : Math.round((subscription.usage.consumed / allowance) * 100)
    percentByAccount.set(subscription.accountId, percent)
  }

  for (const [index, user] of users.entries()) {
    const subscriptionPercent = percentByAccount.get(user.id)
    users[index] = {
      ...user,
      monthlyUsagePercent: subscriptionPercent ?? pick(FREE_USAGE_PERCENTS, index),
    }
  }
}

export function createAdminDataset(): AdminDataset {
  const users = buildUsers()
  applySourceIdentities(users)
  assignSubscriptions(users)
  seedRestrictions(users)

  const transactionDrafts = [
    ...buildSubscriptionTransactions(users),
    ...buildExtraUsageTransactions(users),
    ...buildUpgradeTransactions(users),
    ...buildRecentSourceTransactions(users),
    ...buildUnsettledTransactions(users),
  ]
  const transactions: AdminTransactionRecord[] = transactionDrafts.map((transaction, index) => {
    const packageQuantity = /^Extra usage \((\d+) operations\)$/.exec(transaction.description)?.[1]
    return {
      ...transaction,
      displayId: `TX-${1001 + index}`,
      providerReference: `pay_ref_${900001 + index}`,
      packageId: packageQuantity ? `extra-usage-${packageQuantity}` : null,
    }
  })

  const subscriptions = buildSubscriptions(users, transactions)
  patchUsagePercents(users, subscriptions)

  return {
    fixtureNow: ADMIN_FIXTURE_NOW,
    users,
    subscriptions,
    transactions,
    aiOperations: buildAiOperations(users),
    cliSyncIssues: buildCliSyncIssues(users),
    plans: ADMIN_PLAN_SEEDS.map((plan) => ({ ...plan })),
    packages: ADMIN_PACKAGE_SEEDS.map((entry) => ({ ...entry })),
    incidents: buildIncidents(),
    auditEntries: buildAuditEntries(users),
  }
}

export function createEmptyAdminDataset(fixtureNow = ADMIN_FIXTURE_NOW): AdminDataset {
  return {
    fixtureNow,
    users: [],
    subscriptions: [],
    transactions: [],
    aiOperations: [],
    cliSyncIssues: [],
    plans: [],
    packages: [],
    incidents: [],
    auditEntries: [],
  }
}

export function createSeededRestriction(
  accountId: string,
  kind: AdminRestriction['kind'],
  now = ADMIN_FIXTURE_NOW,
): AdminRestriction {
  return {
    accountId,
    kind,
    reason: kind === 'banned' ? 'Repeated abuse' : 'Violation of platform usage policy',
    endsAt:
      kind === 'suspended'
        ? new Date(Date.parse(now) + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null,
    createdAt: now,
    createdBy: 'mock-user-google-01',
  }
}

let cachedDataset: AdminDataset | null = null

/** Generated once per module load; never on every render. */
export function getAdminDataset(): AdminDataset {
  if (!cachedDataset) {
    cachedDataset = createAdminDataset()
  }
  return cachedDataset
}

export { MONTH_KEYS }
