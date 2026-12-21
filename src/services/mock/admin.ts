import { z } from 'zod'
import { getDemoMonthlyAllowance } from '@/features/billing/domain/billing-catalog'
import {
  ADMIN_REPORTING_CURRENCY,
  AdminPackageInputSchema,
  AdminPlanInputSchema,
  BanAccountInputSchema,
  ChangeSubscriptionPlanInputSchema,
  CorrectUsageInputSchema,
  ExtendSubscriptionInputSchema,
  GrantSubscriptionInputSchema,
  RestoreAccountInputSchema,
  RevokeSubscriptionInputSchema,
  SuspendAccountInputSchema,
  type AdminAccountEvent,
  type AdminAccountEventType,
  type AdminAccountStatus,
  type AdminAiOperationRecord,
  type AdminAuditEntry,
  type AdminAuditFilter,
  type AdminAuditPage,
  type AdminDataset,
  type AdminOperationDetail,
  type AdminOperationFilter,
  type AdminOperationsPage,
  type AdminOperationSummary,
  type AdminSystemHealthService,
  type AdminSystemHealthSnapshot,
  type AdminPackageEntry,
  type AdminPackageSummary,
  type AdminPlanEntry,
  type AdminPlanSummary,
  type AdminRestriction,
  type AdminSubscriptionDetail,
  type AdminSubscriptionFilter,
  type AdminSubscriptionPage,
  type AdminSubscriptionRecord,
  type AdminSubscriptionSummary,
  type AdminTransactionDetail,
  type AdminTransactionFilter,
  type AdminTransactionPage,
  type AdminTransactionRecord,
  type AdminTransactionSummary,
  type AdminUserDetail,
  type AdminUserFilter,
  type AdminUserRecord,
  type AdminUserSummary,
} from '@/features/admin/domain/admin-schema'
import { paginateAdminRows } from '@/features/admin/domain/admin-paging'
import { paginateAdminCursor } from '@/features/admin/shared/cursor-model'
import { createEmptyAdminDataset, getAdminDataset } from '@/features/admin/fixtures/admin-fixtures'
import { buildAdminOverviewSnapshot } from '@/features/admin/overview/overview-selectors'
import {
  AdminMutationError,
  AdminReadError,
  type AdminService,
  type BanAccountRequest,
  type ChangeSubscriptionPlanRequest,
  type CorrectUsageRequest,
  type ExtendSubscriptionRequest,
  type ArchiveAdminPackageRequest,
  type ArchiveAdminPlanRequest,
  type GetAdminOperationRequest,
  type GetSystemHealthRequest,
  type ListAdminAuditRequest,
  type ListAdminOperationsRequest,
  type RetryAdminOperationRequest,
  type ReviewOperationUsageRequest,
  type GetAccountRestrictionRequest,
  type GetAdminOverviewRequest,
  type GetAdminSubscriptionRequest,
  type GetAdminTransactionRequest,
  type GetAdminUserRequest,
  type GrantSubscriptionRequest,
  type ListAdminCatalogRequest,
  type ListAdminSubscriptionsRequest,
  type ListAdminTransactionsRequest,
  type ListAdminUsersRequest,
  type RestoreAccountRequest,
  type RetryActivationRequest,
  type RevokeSubscriptionRequest,
  type SaveAdminPackageRequest,
  type SaveAdminPlanRequest,
  type SuspendAccountRequest,
  type VerifyPaymentStatusRequest,
} from '@/services/admin'
import {
  createInMemoryAdminStorage,
  readAdminState,
  writeAdminState,
  type AdminStateStorage,
  type PersistedAdminState,
} from './admin-store'
import { getSafeLocalStorage } from '@/lib/browser-storage'

export interface MockAdminServiceOptions {
  delayMs?: number
  dataset?: AdminDataset
  readOutcome?: 'success' | 'unavailable'
  /**
   * Persistence target. Omitted uses browser localStorage; `null` uses an
   * isolated in-memory store so tests and automation stay deterministic.
   */
  storage?: AdminStateStorage
}

const DEFAULT_DELAY_MS = 180
const DAY_MS = 24 * 60 * 60 * 1000
const NEXT_30_DAYS_MS = 30 * DAY_MS

/** Canonical mapping from administrative account events to Audit Log actions. */
const AUDIT_ACTION_BY_EVENT_TYPE: Partial<Record<AdminAccountEventType, string>> = {
  suspended: 'Account suspended',
  banned: 'Account banned',
  restored: 'Account access restored',
  granted: 'Subscription granted',
  extended: 'Subscription extended',
  'plan-changed': 'Plan updated',
  'usage-corrected': 'Usage corrected',
  revoked: 'Subscription revoked',
  'payment-verified': 'Payment verified',
  'activation-recovered': 'Activation recovered',
  'operation-retried': 'Operation retried',
  'usage-reviewed': 'Usage reviewed',
  'plan-configured': 'Plan updated',
  'package-configured': 'Package updated',
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function percentOf(granted: number, percent: number): number {
  return Math.round((granted * percent) / 100)
}

function usagePercent(usage: AdminSubscriptionRecord['usage']): number | null {
  if (usage.allowance === null || usage.allowance <= 0) {
    return null
  }
  return Math.min(100, Math.max(0, Math.round((usage.consumed / usage.allowance) * 100)))
}

function validateInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const field = issue?.path[0]
    throw new AdminMutationError('invalid', issue?.message ?? 'The request was rejected.', {
      field: field === undefined ? undefined : String(field),
    })
  }
  return parsed.data
}

const SYSTEM_SERVICES: AdminSystemHealthService[] = [
  {
    id: 'application-api',
    name: 'Application API',
    status: 'operational',
    detail: 'Prototype fixture',
    observedAt: '2026-11-30T12:00:00.000Z',
  },
  {
    id: 'database',
    name: 'Database',
    status: 'operational',
    detail: 'Prototype fixture',
    observedAt: '2026-11-30T12:00:00.000Z',
  },
  {
    id: 'background-workers',
    name: 'Background workers',
    status: 'operational',
    detail: 'Prototype fixture',
    observedAt: '2026-11-30T12:00:00.000Z',
  },
  {
    id: 'ai-provider',
    name: 'AI provider',
    status: 'degraded',
    detail: 'Prototype fixture',
    observedAt: '2026-11-30T12:00:00.000Z',
  },
  {
    id: 'payment-integration',
    name: 'Payment integration',
    status: 'operational',
    detail: 'Prototype fixture',
    observedAt: '2026-11-30T12:00:00.000Z',
  },
  {
    id: 'cli-synchronization',
    name: 'CLI synchronization',
    status: 'operational',
    detail: 'Prototype fixture',
    observedAt: '2026-11-30T12:00:00.000Z',
  },
]

const BACKGROUND_JOBS = { queued: 4, running: 2, failed: 5 } as const

export function createMockAdminService(options: MockAdminServiceOptions = {}): AdminService {
  const dataset = options.dataset ?? getAdminDataset()
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS
  const storage =
    options.storage === null
      ? createInMemoryAdminStorage()
      : (options.storage ?? getSafeLocalStorage())
  const nowIso = dataset.fixtureNow
  const nowMs = Date.parse(nowIso)

  function loadState(): PersistedAdminState {
    return readAdminState(storage)
  }

  function persist(state: PersistedAdminState): void {
    if (!writeAdminState(state, storage)) {
      throw new AdminMutationError('storage', "Couldn't save the administrative change.")
    }
  }

  function assertAdminIdentity(adminAccountId: string): void {
    if (adminAccountId.trim().length === 0) {
      throw new AdminReadError('forbidden', 'An administrative identity is required.')
    }
  }

  function assertMutationIdentity(adminAccountId: string): void {
    if (adminAccountId.trim().length === 0) {
      throw new AdminMutationError('forbidden', 'An administrative identity is required.')
    }
  }

  function resolveUser(state: PersistedAdminState, accountId: string): AdminUserRecord | null {
    return state.users[accountId] ?? dataset.users.find((user) => user.id === accountId) ?? null
  }

  function resolveRestriction(
    state: PersistedAdminState,
    accountId: string,
  ): AdminRestriction | null {
    if (Object.prototype.hasOwnProperty.call(state.restrictions, accountId)) {
      return state.restrictions[accountId] ?? null
    }
    return dataset.users.find((user) => user.id === accountId)?.restriction ?? null
  }

  function resolveAccountStatus(restriction: AdminRestriction | null): AdminAccountStatus {
    if (!restriction) {
      return 'active'
    }
    if (restriction.kind === 'banned') {
      return 'banned'
    }
    if (restriction.endsAt && Date.parse(restriction.endsAt) > nowMs) {
      return 'suspended'
    }
    return 'active'
  }

  function resolveSubscription(
    state: PersistedAdminState,
    subscriptionId: string,
  ): AdminSubscriptionRecord | null {
    return (
      state.subscriptions[subscriptionId] ??
      dataset.subscriptions.find((subscription) => subscription.id === subscriptionId) ??
      null
    )
  }

  function allSubscriptions(state: PersistedAdminState): AdminSubscriptionRecord[] {
    const overridden = new Set(Object.keys(state.subscriptions))
    const base = dataset.subscriptions.filter((subscription) => !overridden.has(subscription.id))
    return [...base, ...Object.values(state.subscriptions)]
  }

  function toUserSummary(state: PersistedAdminState, user: AdminUserRecord): AdminUserSummary {
    return {
      id: user.id,
      userId: user.userId,
      displayName: user.displayName,
      email: user.email,
      signInProvider: user.signInProvider,
      planId: user.planId,
      subscriptionStatus: user.subscriptionStatus,
      registeredAt: user.registeredAt,
      monthlyUsagePercent: user.monthlyUsagePercent,
      projectCount: 0,
      accountStatus: resolveAccountStatus(resolveRestriction(state, user.id)),
    }
  }

  function toSubscriptionSummary(
    state: PersistedAdminState,
    record: AdminSubscriptionRecord,
  ): AdminSubscriptionSummary {
    return {
      id: record.id,
      accountId: record.accountId,
      userDisplayName: record.userDisplayName,
      accountStatus: resolveAccountStatus(resolveRestriction(state, record.accountId)),
      planId: record.subscription.planId,
      billingInterval: record.subscription.billingInterval,
      source: record.source,
      status: record.subscription.status,
      periodEnd: record.subscription.periodEnd,
      monthlyUsagePercent: usagePercent(record.usage),
      updatedAt: record.updatedAt,
    }
  }

  function synthesizeEvents(
    state: PersistedAdminState,
    user: AdminUserRecord,
    subscription: AdminSubscriptionRecord | null,
    transactions: readonly AdminTransactionRecord[],
  ): AdminAccountEvent[] {
    const events: AdminAccountEvent[] = [
      {
        id: `seed-registered-${user.id}`,
        accountId: user.id,
        type: 'registered',
        summary: `Account registered with ${user.signInProvider === 'google' ? 'Google' : 'GitHub'}`,
        reason: null,
        actor: 'system',
        occurredAt: user.registeredAt,
      },
      {
        id: `seed-signed-in-${user.id}`,
        accountId: user.id,
        type: 'signed-in',
        summary: 'Signed in',
        reason: null,
        actor: 'system',
        occurredAt: new Date(Date.parse(user.registeredAt) + 2 * 60 * 60 * 1000).toISOString(),
      },
    ]

    if (subscription?.subscription.periodStart) {
      events.push({
        id: `seed-subscribed-${subscription.id}`,
        accountId: user.id,
        type: 'subscribed',
        summary: `${subscription.subscription.planId === 'max' ? 'Max' : 'Pro'} subscription started`,
        reason: null,
        actor: 'system',
        occurredAt: subscription.subscription.periodStart,
      })
    }

    const latestPaid = transactions
      .filter((transaction) => transaction.accountId === user.id && transaction.status === 'paid')
      .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))[0]
    if (latestPaid) {
      events.push({
        id: `seed-renewed-${latestPaid.id}`,
        accountId: user.id,
        type: 'renewed',
        summary: `Payment confirmed (${latestPaid.displayId})`,
        reason: null,
        actor: 'system',
        occurredAt: latestPaid.confirmedAt ?? latestPaid.occurredAt,
      })
    }

    const recorded = state.events.filter((event) => event.accountId === user.id)
    return [...recorded, ...events]
      .sort(
        (left, right) =>
          Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
          (right.actor === 'administrator' ? 1 : 0) - (left.actor === 'administrator' ? 1 : 0) ||
          right.id.localeCompare(left.id),
      )
      .slice(0, 50)
  }

  function buildUserDetail(state: PersistedAdminState, user: AdminUserRecord): AdminUserDetail {
    const subscription =
      allSubscriptions(state).find((record) => record.accountId === user.id) ?? null
    return {
      user: toUserSummary(state, user),
      restriction: resolveRestriction(state, user.id),
      subscription,
      events: synthesizeEvents(state, user, subscription, dataset.transactions),
    }
  }

  function buildSubscriptionDetail(
    state: PersistedAdminState,
    record: AdminSubscriptionRecord,
  ): AdminSubscriptionDetail {
    const user = resolveUser(state, record.accountId)
    const linked = record.linkedTransactionId
      ? dataset.transactions.find((transaction) => transaction.id === record.linkedTransactionId)
      : undefined
    return {
      subscription: record,
      accountStatus: resolveAccountStatus(resolveRestriction(state, record.accountId)),
      linkedTransactionDisplayId: linked?.displayId ?? null,
      events: user ? synthesizeEvents(state, user, record, dataset.transactions) : [],
    }
  }

  function allTransactions(state: PersistedAdminState): AdminTransactionRecord[] {
    const overridden = new Set(Object.keys(state.transactions))
    return [
      ...dataset.transactions.filter((transaction) => !overridden.has(transaction.id)),
      ...Object.values(state.transactions),
    ]
  }

  function resolveTransaction(
    state: PersistedAdminState,
    transactionId: string,
  ): AdminTransactionRecord | null {
    return (
      state.transactions[transactionId] ??
      dataset.transactions.find((transaction) => transaction.id === transactionId) ??
      null
    )
  }

  function toTransactionSummary(transaction: AdminTransactionRecord): AdminTransactionSummary {
    return {
      id: transaction.id,
      displayId: transaction.displayId,
      accountId: transaction.accountId,
      userDisplayName: transaction.userDisplayName,
      description: transaction.description,
      amount: transaction.amount,
      status: transaction.status,
      occurredAt: transaction.occurredAt,
    }
  }

  function filterTransactions(
    state: PersistedAdminState,
    filter: AdminTransactionFilter,
  ): AdminTransactionSummary[] {
    const needle = filter.search.trim().toLowerCase()
    const emailByAccount = new Map(dataset.users.map((user) => [user.id, user.email]))
    const rangeMs =
      filter.dateRange === 'last-7-days'
        ? 7 * DAY_MS
        : filter.dateRange === 'last-30-days'
          ? 30 * DAY_MS
          : null
    const cutoff = rangeMs === null ? null : nowMs - rangeMs

    const rows = allTransactions(state)
      .filter((transaction) => {
        if (needle.length > 0) {
          const email = emailByAccount.get(transaction.accountId) ?? ''
          const matches =
            transaction.displayId.toLowerCase().includes(needle) ||
            transaction.userDisplayName.toLowerCase().includes(needle) ||
            email.toLowerCase().includes(needle)
          if (!matches) return false
        }
        if (filter.status && transaction.status !== filter.status) return false
        if (filter.kind && transaction.kind !== filter.kind) return false
        if (cutoff !== null && Date.parse(transaction.occurredAt) < cutoff) return false
        return true
      })
      .map(toTransactionSummary)

    if (filter.sort === 'oldest') {
      rows.sort((left, right) => Date.parse(left.occurredAt) - Date.parse(right.occurredAt))
    } else if (filter.sort === 'amount-desc') {
      rows.sort(
        (left, right) =>
          right.amount.amountMinor - left.amount.amountMinor ||
          Date.parse(right.occurredAt) - Date.parse(left.occurredAt),
      )
    } else {
      rows.sort(
        (left, right) =>
          Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
          right.id.localeCompare(left.id),
      )
    }
    return rows
  }

  function buildTransactionDetail(
    state: PersistedAdminState,
    transaction: AdminTransactionRecord,
  ): AdminTransactionDetail {
    return {
      transaction,
      accountStatus: resolveAccountStatus(resolveRestriction(state, transaction.accountId)),
      mismatch: transaction.status === 'paid' && transaction.fulfillmentStatus !== 'applied',
      events: [],
    }
  }

  function allPlans(state: PersistedAdminState): AdminPlanEntry[] {
    const overridden = new Set(Object.keys(state.plans))
    return [
      ...dataset.plans.filter((plan) => !overridden.has(plan.id)),
      ...Object.values(state.plans),
    ].sort(
      (left, right) =>
        left.displayOrder - right.displayOrder || left.name.localeCompare(right.name),
    )
  }

  function planSummary(state: PersistedAdminState, plan: AdminPlanEntry): AdminPlanSummary {
    const userCount = dataset.users.filter(
      (user) => (resolveUser(state, user.id) ?? user).planId === plan.id,
    ).length
    return {
      ...plan,
      userCount,
      projectLimit: null,
      checkoutMonthlyAmount: null,
      checkoutYearlyAmount: null,
      checkoutCurrency: 'IDR',
      checkoutAvailable: false,
      configurationVersion: 'prototype-fixture',
    }
  }

  function allPackages(state: PersistedAdminState): AdminPackageEntry[] {
    const overridden = new Set(Object.keys(state.packages))
    return [
      ...dataset.packages.filter((entry) => !overridden.has(entry.id)),
      ...Object.values(state.packages),
    ].sort(
      (left, right) =>
        left.displayOrder - right.displayOrder || left.name.localeCompare(right.name),
    )
  }

  function packageSummary(
    state: PersistedAdminState,
    entry: AdminPackageEntry,
  ): AdminPackageSummary {
    const purchasers = new Set(
      allTransactions(state)
        .filter(
          (transaction) =>
            transaction.kind === 'extra-usage' &&
            transaction.packageId === entry.id &&
            transaction.status === 'paid',
        )
        .map((transaction) => transaction.accountId),
    )
    return { ...entry, userCount: purchasers.size }
  }

  function slugifyName(name: string): string {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32)
    return slug.length >= 2 ? slug : 'custom'
  }

  function uniqueCatalogId(base: string, taken: ReadonlySet<string>): string {
    if (!taken.has(base)) {
      return base
    }
    let suffix = 2
    while (taken.has(`${base}-${suffix}`)) {
      suffix += 1
    }
    return `${base}-${suffix}`
  }

  function allOperations(state: PersistedAdminState): AdminAiOperationRecord[] {
    const overridden = new Set(Object.keys(state.operations))
    return [
      ...dataset.aiOperations.filter((operation) => !overridden.has(operation.id)),
      ...Object.values(state.operations),
    ]
  }

  function resolveOperation(
    state: PersistedAdminState,
    operationId: string,
  ): AdminAiOperationRecord | null {
    return (
      state.operations[operationId] ??
      dataset.aiOperations.find((operation) => operation.id === operationId) ??
      null
    )
  }

  function toOperationSummary(operation: AdminAiOperationRecord): AdminOperationSummary {
    return {
      id: operation.id,
      displayId: operation.displayId,
      accountId: operation.accountId,
      operation: operation.operation,
      provider: operation.provider,
      durationSeconds: operation.durationSeconds,
      status: operation.status,
      occurredAt: operation.occurredAt,
    }
  }

  function buildOperationDetail(
    state: PersistedAdminState,
    operation: AdminAiOperationRecord,
  ): AdminOperationDetail {
    const user = resolveUser(state, operation.accountId)
    return {
      operation,
      userDisplayId: user?.userId ?? null,
      userDisplayName: user?.displayName ?? null,
      accountStatus: resolveAccountStatus(resolveRestriction(state, operation.accountId)),
      attempts: [],
      usage: [],
      providerUsage: {
        recordCount: 0,
        reported: 0,
        missing: 0,
        unknown: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      },
      recovery: {
        executionMode: 'worker',
        attemptCount: 0,
        dispatchAttempts: 0,
        recoveryAttempts: 0,
        lastRecoveryAt: null,
        interruptionReason: null,
        executionOwned: false,
        executionGeneration: 0,
        leaseExpiresAt: null,
        lastHeartbeatAt: null,
      },
      cancellation: { requested: false, cancelledAt: null },
      acceptance: 'unknown',
      resultAvailable: false,
    }
  }

  function periodMs(period: AdminOperationFilter['period']): number {
    if (period === 'last-24-hours') return DAY_MS
    if (period === 'last-7-days') return 7 * DAY_MS
    return 30 * DAY_MS
  }

  function filterAuditEntries(
    rows: readonly AdminAuditEntry[],
    filter: AdminAuditFilter,
  ): AdminAuditEntry[] {
    const needle = filter.search.trim().toLowerCase()
    const rangeMs =
      filter.dateRange === 'last-7-days'
        ? 7 * DAY_MS
        : filter.dateRange === 'last-30-days'
          ? 30 * DAY_MS
          : null
    const cutoff = rangeMs === null ? null : nowMs - rangeMs

    const filtered = rows.filter((entry) => {
      if (needle.length > 0) {
        const matches =
          entry.action.toLowerCase().includes(needle) ||
          entry.target.toLowerCase().includes(needle) ||
          entry.detail.toLowerCase().includes(needle)
        if (!matches) return false
      }
      if (filter.action && entry.action !== filter.action) return false
      if (filter.administrator && entry.performedBy !== filter.administrator) return false
      if (cutoff !== null && Date.parse(entry.occurredAt) < cutoff) return false
      return true
    })

    return [...filtered].sort((left, right) =>
      filter.sort === 'oldest'
        ? Date.parse(left.occurredAt) - Date.parse(right.occurredAt)
        : Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
          right.id.localeCompare(left.id),
    )
  }

  /**
   * Administrative account events are the canonical record shared with Account
   * History. Audit Logs project those same events (identical ids) so a single
   * administrative action is never represented by two unrelated identities.
   */
  function projectAccountEventsToAudit(state: PersistedAdminState): AdminAuditEntry[] {
    return state.events
      .filter((event) => event.actor === 'administrator')
      .flatMap((event) => {
        const action = AUDIT_ACTION_BY_EVENT_TYPE[event.type]
        if (!action) {
          return []
        }
        const user = dataset.users.find((item) => item.id === event.accountId)
        return [
          {
            id: event.id,
            action,
            target: user ? `${user.displayName} (${user.userId})` : 'Platform catalog',
            performedBy: 'Administrator',
            occurredAt: event.occurredAt,
            result: 'success' as const,
            detail: event.reason ? `${event.summary} — ${event.reason}` : event.summary,
          },
        ]
      })
  }

  function appendEvent(
    state: PersistedAdminState,
    event: Omit<AdminAccountEvent, 'id' | 'occurredAt'>,
  ): PersistedAdminState {
    const occurredAt = nowIso
    const sequence = String(state.events.length + 1).padStart(6, '0')
    return {
      ...state,
      events: [
        {
          ...event,
          id: `evt-${sequence}-${event.accountId}-${event.type}`,
          occurredAt,
        },
        ...state.events,
      ],
    }
  }

  function filterUsers(state: PersistedAdminState, filter: AdminUserFilter): AdminUserSummary[] {
    const needle = filter.search.trim().toLowerCase()
    const summaries = dataset.users
      .map((user) => toUserSummary(state, resolveUser(state, user.id) ?? user))
      .filter((user) => {
        if (needle.length > 0) {
          const matches =
            user.displayName.toLowerCase().includes(needle) ||
            user.email.toLowerCase().includes(needle) ||
            user.userId.toLowerCase().includes(needle)
          if (!matches) return false
        }
        if (filter.planId && user.planId !== filter.planId) return false
        if (filter.accountStatus && user.accountStatus !== filter.accountStatus) return false
        return true
      })

    const sorted = [...summaries]
    if (filter.sort === 'oldest') {
      sorted.sort((left, right) => Date.parse(left.registeredAt) - Date.parse(right.registeredAt))
    } else if (filter.sort === 'highest-usage') {
      sorted.sort(
        (left, right) =>
          (right.monthlyUsagePercent ?? -1) - (left.monthlyUsagePercent ?? -1) ||
          left.id.localeCompare(right.id),
      )
    } else {
      sorted.sort((left, right) => Date.parse(right.registeredAt) - Date.parse(left.registeredAt))
    }
    return sorted
  }

  function filterSubscriptions(
    state: PersistedAdminState,
    filter: AdminSubscriptionFilter,
  ): AdminSubscriptionSummary[] {
    const needle = filter.search.trim().toLowerCase()
    const emailByAccount = new Map(dataset.users.map((user) => [user.id, user.email]))
    const summaries = allSubscriptions(state).map((record) => toSubscriptionSummary(state, record))

    const filtered = summaries.filter((subscription) => {
      if (needle.length > 0) {
        const email = emailByAccount.get(subscription.accountId) ?? ''
        const matches =
          subscription.userDisplayName.toLowerCase().includes(needle) ||
          email.toLowerCase().includes(needle)
        if (!matches) return false
      }
      if (filter.planId && subscription.planId !== filter.planId) return false
      if (filter.status && subscription.status !== filter.status) return false
      if (filter.expiration === 'expired') {
        if (!(subscription.status === 'expired')) {
          return false
        }
      } else if (filter.expiration === 'next-30-days') {
        if (!subscription.periodEnd) {
          return false
        }
        const end = Date.parse(subscription.periodEnd)
        if (end <= nowMs || end > nowMs + NEXT_30_DAYS_MS) {
          return false
        }
      }
      return true
    })

    const sorted = [...filtered]
    if (filter.sort === 'period-end') {
      sorted.sort(
        (left, right) =>
          (left.periodEnd ? Date.parse(left.periodEnd) : Number.POSITIVE_INFINITY) -
            (right.periodEnd ? Date.parse(right.periodEnd) : Number.POSITIVE_INFINITY) ||
          left.id.localeCompare(right.id),
      )
    } else if (filter.sort === 'usage') {
      sorted.sort(
        (left, right) =>
          (right.monthlyUsagePercent ?? -1) - (left.monthlyUsagePercent ?? -1) ||
          left.id.localeCompare(right.id),
      )
    } else {
      sorted.sort(
        (left, right) =>
          Date.parse(right.updatedAt) - Date.parse(left.updatedAt) ||
          left.id.localeCompare(right.id),
      )
    }
    return sorted
  }

  function findUserByQuery(state: PersistedAdminState, query: string): AdminUserRecord {
    const needle = query.trim().toLowerCase()
    const matches = dataset.users
      .map((user) => resolveUser(state, user.id) ?? user)
      .filter(
        (user) =>
          user.displayName.toLowerCase().includes(needle) ||
          user.email.toLowerCase() === needle ||
          user.userId.toLowerCase() === needle,
      )
    if (matches.length === 0) {
      throw new AdminMutationError('not-found', 'No user matches that name or email.', {
        field: 'userQuery',
      })
    }
    if (matches.length > 1) {
      throw new AdminMutationError(
        'invalid',
        'Multiple users match that name or email. Use the exact email.',
        { field: 'userQuery' },
      )
    }
    const [matched] = matches
    if (!matched) {
      throw new AdminMutationError('not-found', 'No user matches that name or email.')
    }
    return matched
  }

  function recordUserOverride(
    state: PersistedAdminState,
    user: AdminUserRecord,
    patch: Partial<AdminUserRecord>,
  ): PersistedAdminState {
    return { ...state, users: { ...state.users, [user.id]: { ...user, ...patch } } }
  }

  return {
    async getOverview(request: GetAdminOverviewRequest) {
      await wait(request.delayMs ?? delayMs)

      if (request.accountId.trim().length === 0) {
        throw new AdminReadError('unavailable')
      }

      const outcome = request.outcomeOverride ?? options.readOutcome ?? 'success'
      if (outcome === 'unavailable') {
        throw new AdminReadError('unavailable')
      }

      const baseDataset =
        outcome === 'empty' ? createEmptyAdminDataset(dataset.fixtureNow) : dataset
      const overviewState = loadState()
      // Reflect persisted administrative mutations in the derived overview.
      const activeDataset = {
        ...baseDataset,
        users: baseDataset.users.map((user) => overviewState.users[user.id] ?? user),
        transactions: baseDataset.transactions.map(
          (transaction) => overviewState.transactions[transaction.id] ?? transaction,
        ),
        aiOperations: baseDataset.aiOperations.map(
          (operation) => overviewState.operations[operation.id] ?? operation,
        ),
      }

      return buildAdminOverviewSnapshot({
        dataset: activeDataset,
        accountId: request.accountId,
        period: request.period,
      })
    },

    async listUsers(request: ListAdminUsersRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const rows = filterUsers(state, request.filter)
      const { rows: pageRows, info } = paginateAdminRows(rows, request.page, request.pageSize)
      return { rows: pageRows, ...info }
    },

    async getUser(request: GetAdminUserRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const user = resolveUser(state, request.userId)
      if (!user) {
        throw new AdminReadError('not-found', 'That user could not be found.')
      }
      return buildUserDetail(state, user)
    },

    async listSubscriptions(request: ListAdminSubscriptionsRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const rows = filterSubscriptions(state, request.filter)
      const { rows: pageRows, info } = paginateAdminRows(rows, request.page, request.pageSize)
      return { rows: pageRows, ...info } satisfies AdminSubscriptionPage
    },

    async getSubscription(request: GetAdminSubscriptionRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const record = resolveSubscription(state, request.subscriptionId)
      if (!record) {
        throw new AdminReadError('not-found', 'That subscription could not be found.')
      }
      return buildSubscriptionDetail(state, record)
    },

    async getAccountRestriction(request: GetAccountRestrictionRequest) {
      await wait(request.delayMs ?? 0)
      if (request.accountId.trim().length === 0) {
        return null
      }
      const state = loadState()
      return resolveRestriction(state, request.accountId)
    },

    async suspendAccount(request: SuspendAccountRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(SuspendAccountInputSchema, request.input)
      const state = loadState()
      const user = resolveUser(state, input.accountId)
      if (!user) {
        throw new AdminMutationError('not-found', 'That user could not be found.')
      }
      const current = resolveAccountStatus(resolveRestriction(state, user.id))
      if (current === 'banned') {
        throw new AdminMutationError('invalid', 'Restore the account before suspending it.')
      }
      if (current === 'suspended') {
        throw new AdminMutationError('invalid', 'The account is already suspended.')
      }

      const endsAt = new Date(nowMs + input.durationDays * DAY_MS).toISOString()
      const restriction: AdminRestriction = {
        accountId: user.id,
        kind: 'suspended',
        reason: input.reason,
        endsAt,
        createdAt: nowIso,
        createdBy: request.adminAccountId,
      }
      const next = appendEvent(
        { ...state, restrictions: { ...state.restrictions, [user.id]: restriction } },
        {
          accountId: user.id,
          type: 'suspended',
          summary: `Account suspended for ${input.durationDays} days`,
          reason: input.reason,
          actor: 'administrator',
        },
      )
      persist(next)
      return buildUserDetail(next, resolveUser(next, user.id) ?? user)
    },

    async banAccount(request: BanAccountRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(BanAccountInputSchema, request.input)
      const state = loadState()
      const user = resolveUser(state, input.accountId)
      if (!user) {
        throw new AdminMutationError('not-found', 'That user could not be found.')
      }
      if (resolveAccountStatus(resolveRestriction(state, user.id)) === 'banned') {
        throw new AdminMutationError('invalid', 'The account is already banned.')
      }

      const restriction: AdminRestriction = {
        accountId: user.id,
        kind: 'banned',
        reason: input.reason,
        endsAt: null,
        createdAt: nowIso,
        createdBy: request.adminAccountId,
      }
      const next = appendEvent(
        { ...state, restrictions: { ...state.restrictions, [user.id]: restriction } },
        {
          accountId: user.id,
          type: 'banned',
          summary: 'Account banned',
          reason: input.reason,
          actor: 'administrator',
        },
      )
      persist(next)
      return buildUserDetail(next, resolveUser(next, user.id) ?? user)
    },

    async restoreAccount(request: RestoreAccountRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(RestoreAccountInputSchema, request.input)
      const state = loadState()
      const user = resolveUser(state, input.accountId)
      if (!user) {
        throw new AdminMutationError('not-found', 'That user could not be found.')
      }
      if (resolveRestriction(state, user.id) === null) {
        throw new AdminMutationError('invalid', 'The account is not restricted.')
      }

      const next = appendEvent(
        { ...state, restrictions: { ...state.restrictions, [user.id]: null } },
        {
          accountId: user.id,
          type: 'restored',
          summary: 'Account access restored',
          reason: input.reason,
          actor: 'administrator',
        },
      )
      persist(next)
      return buildUserDetail(next, resolveUser(next, user.id) ?? user)
    },

    async grantSubscription(request: GrantSubscriptionRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(GrantSubscriptionInputSchema, request.input)
      const state = loadState()
      const user = findUserByQuery(state, input.userQuery)

      if (allSubscriptions(state).some((record) => record.accountId === user.id)) {
        throw new AdminMutationError('invalid', 'This user already has a subscription.', {
          field: 'userQuery',
        })
      }
      if (Date.parse(input.periodEnd) <= nowMs) {
        throw new AdminMutationError('invalid', 'Choose a period end after the current date.', {
          field: 'periodEnd',
        })
      }

      const granted = getDemoMonthlyAllowance(input.planId)
      const record: AdminSubscriptionRecord = {
        id: `sub_granted_${user.id}`,
        accountId: user.id,
        userDisplayName: user.displayName,
        source: 'granted',
        subscription: {
          planId: input.planId,
          effectivePlanId: input.planId,
          status: 'active',
          billingInterval: 'monthly',
          periodStart: nowIso,
          periodEnd: input.periodEnd,
          cancelAtPeriodEnd: false,
          scheduledPlanId: null,
          revision: 1,
          paidEntitlementActive: true,
        },
        usage: {
          status: 'available',
          allowance: granted,
          consumed: 0,
          reserved: 0,
          periodStart: nowIso,
          periodEnd: input.periodEnd,
          policyVersion: `fixture-${input.planId}`,
        },
        linkedTransactionId: null,
        updatedAt: nowIso,
      }

      let next: PersistedAdminState = {
        ...state,
        subscriptions: { ...state.subscriptions, [record.id]: record },
      }
      next = recordUserOverride(next, user, {
        planId: input.planId,
        subscriptionStatus: 'active',
        subscriptionInterval: 'monthly',
        subscriptionStartedAt: nowIso,
        subscriptionEndsAt: input.periodEnd,
        monthlyUsagePercent: 0,
      })
      next = appendEvent(next, {
        accountId: user.id,
        type: 'granted',
        summary: `Granted ${input.planId === 'max' ? 'Max' : 'Pro'} subscription`,
        reason: input.reason,
        actor: 'administrator',
      })
      persist(next)
      return buildSubscriptionDetail(next, record)
    },

    async changeSubscriptionPlan(request: ChangeSubscriptionPlanRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(ChangeSubscriptionPlanInputSchema, request.input)
      const state = loadState()
      const record = resolveSubscription(state, input.subscriptionId)
      if (!record) {
        throw new AdminMutationError('not-found', 'That subscription could not be found.')
      }
      if (record.subscription.status === 'expired') {
        throw new AdminMutationError('invalid', 'The subscription has expired.')
      }
      if (record.subscription.status !== 'active') {
        throw new AdminMutationError('invalid', 'Only active subscriptions can change plans.')
      }
      if (record.subscription.scheduledPlanId !== null) {
        throw new AdminMutationError('invalid', 'A plan change is already scheduled.')
      }
      if (record.subscription.planId === input.targetPlanId) {
        throw new AdminMutationError('invalid', 'The subscription is already on this plan.')
      }

      const nextRecord: AdminSubscriptionRecord = {
        ...record,
        subscription: { ...record.subscription, scheduledPlanId: input.targetPlanId },
        updatedAt: nowIso,
      }
      let next = {
        ...state,
        subscriptions: { ...state.subscriptions, [nextRecord.id]: nextRecord },
      }
      next = appendEvent(next, {
        accountId: record.accountId,
        type: 'plan-changed',
        summary: `Scheduled ${input.targetPlanId} for the next period`,
        reason: input.reason,
        actor: 'administrator',
      })
      persist(next)
      return buildSubscriptionDetail(next, nextRecord)
    },

    async extendSubscription(request: ExtendSubscriptionRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(ExtendSubscriptionInputSchema, request.input)
      const state = loadState()
      const record = resolveSubscription(state, input.subscriptionId)
      if (!record) {
        throw new AdminMutationError('not-found', 'That subscription could not be found.')
      }
      if (record.subscription.status === 'expired') {
        throw new AdminMutationError('invalid', 'The subscription has expired.')
      }
      const currentEnd = record.subscription.periodEnd
        ? Date.parse(record.subscription.periodEnd)
        : 0
      if (Date.parse(input.newPeriodEnd) <= currentEnd) {
        throw new AdminMutationError(
          'invalid',
          'The new expiration must be later than the current one.',
          {
            field: 'newPeriodEnd',
          },
        )
      }

      const nextRecord: AdminSubscriptionRecord = {
        ...record,
        subscription: { ...record.subscription, periodEnd: input.newPeriodEnd },
        usage: { ...record.usage, periodEnd: input.newPeriodEnd },
        updatedAt: nowIso,
      }
      let next = {
        ...state,
        subscriptions: { ...state.subscriptions, [nextRecord.id]: nextRecord },
      }
      const user = resolveUser(state, record.accountId)
      if (user) {
        next = recordUserOverride(next, user, { subscriptionEndsAt: input.newPeriodEnd })
      }
      next = appendEvent(next, {
        accountId: record.accountId,
        type: 'extended',
        summary: `Expiration extended to ${input.newPeriodEnd.slice(0, 10)}`,
        reason: input.reason,
        actor: 'administrator',
      })
      persist(next)
      return buildSubscriptionDetail(next, nextRecord)
    },

    async correctMonthlyUsage(request: CorrectUsageRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(CorrectUsageInputSchema, request.input)
      const state = loadState()
      const record = resolveSubscription(state, input.subscriptionId)
      if (!record) {
        throw new AdminMutationError('not-found', 'That subscription could not be found.')
      }
      if (record.subscription.status === 'expired') {
        throw new AdminMutationError('invalid', 'The subscription has expired.')
      }
      if (record.usage.allowance === null || record.usage.allowance <= 0) {
        throw new AdminMutationError(
          'invalid',
          'The subscription has no monthly allowance to correct.',
        )
      }

      const nextRecord: AdminSubscriptionRecord = {
        ...record,
        usage: {
          ...record.usage,
          consumed: percentOf(record.usage.allowance, input.correctedPercent),
        },
        updatedAt: nowIso,
      }
      let next = {
        ...state,
        subscriptions: { ...state.subscriptions, [nextRecord.id]: nextRecord },
      }
      const user = resolveUser(state, record.accountId)
      if (user) {
        next = recordUserOverride(next, user, { monthlyUsagePercent: input.correctedPercent })
      }
      const operationSuffix = input.relatedOperationId ? ` (${input.relatedOperationId})` : ''
      next = appendEvent(next, {
        accountId: record.accountId,
        type: 'usage-corrected',
        summary: `Monthly usage corrected to ${input.correctedPercent}%${operationSuffix}`,
        reason: input.reason,
        actor: 'administrator',
      })
      persist(next)
      return buildSubscriptionDetail(next, nextRecord)
    },

    async revokeSubscription(request: RevokeSubscriptionRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(RevokeSubscriptionInputSchema, request.input)
      const state = loadState()
      const record = resolveSubscription(state, input.subscriptionId)
      if (!record) {
        throw new AdminMutationError('not-found', 'That subscription could not be found.')
      }
      if (record.subscription.status === 'expired') {
        throw new AdminMutationError('invalid', 'The subscription is already expired.')
      }

      const nextRecord: AdminSubscriptionRecord = {
        ...record,
        subscription: {
          ...record.subscription,
          status: 'expired',
          cancelAtPeriodEnd: false,
          scheduledPlanId: null,
          periodEnd: nowIso,
        },
        usage: { ...record.usage, status: 'inactive', periodEnd: nowIso },
        updatedAt: nowIso,
      }
      let next = {
        ...state,
        subscriptions: { ...state.subscriptions, [nextRecord.id]: nextRecord },
      }
      const user = resolveUser(state, record.accountId)
      if (user) {
        next = recordUserOverride(next, user, {
          subscriptionStatus: 'expired',
          subscriptionEndsAt: nowIso,
        })
      }
      next = appendEvent(next, {
        accountId: record.accountId,
        type: 'revoked',
        summary: 'Subscription revoked',
        reason: input.reason,
        actor: 'administrator',
      })
      persist(next)
      return buildSubscriptionDetail(next, nextRecord)
    },

    async listTransactions(request: ListAdminTransactionsRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const rows = filterTransactions(state, request.filter)
      const { rows: pageRows, info } = paginateAdminRows(rows, request.page, request.pageSize)
      return { rows: pageRows, ...info } satisfies AdminTransactionPage
    },

    async getTransaction(request: GetAdminTransactionRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const transaction = resolveTransaction(state, request.transactionId)
      if (!transaction) {
        throw new AdminReadError('not-found', 'That transaction could not be found.')
      }
      return buildTransactionDetail(state, transaction)
    },

    async verifyPaymentStatus(request: VerifyPaymentStatusRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const state = loadState()
      const transaction = resolveTransaction(state, request.transactionId)
      if (!transaction) {
        throw new AdminMutationError('not-found', 'That transaction could not be found.')
      }
      if (transaction.status !== 'pending') {
        return buildTransactionDetail(state, transaction)
      }
      const nextTransaction: AdminTransactionRecord = {
        ...transaction,
        status: 'paid',
        confirmedAt: nowIso,
      }
      let next = {
        ...state,
        transactions: { ...state.transactions, [nextTransaction.id]: nextTransaction },
      }
      next = appendEvent(next, {
        accountId: transaction.accountId,
        type: 'payment-verified',
        summary: `Payment verified (${transaction.displayId})`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return buildTransactionDetail(next, nextTransaction)
    },

    async retryActivation(request: RetryActivationRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const state = loadState()
      const transaction = resolveTransaction(state, request.transactionId)
      if (!transaction) {
        throw new AdminMutationError('not-found', 'That transaction could not be found.')
      }
      if (transaction.status !== 'paid') {
        throw new AdminMutationError('invalid', 'Activation requires a confirmed payment.')
      }
      if (transaction.fulfillmentStatus === 'applied') {
        throw new AdminMutationError('invalid', 'Activation has already been applied.')
      }
      const nextTransaction: AdminTransactionRecord = {
        ...transaction,
        fulfillmentStatus: 'applied',
      }
      let next = {
        ...state,
        transactions: { ...state.transactions, [nextTransaction.id]: nextTransaction },
      }
      next = appendEvent(next, {
        accountId: transaction.accountId,
        type: 'activation-recovered',
        summary: `Activation recovered (${transaction.displayId})`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return buildTransactionDetail(next, nextTransaction)
    },

    async listPlans(request: ListAdminCatalogRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      return allPlans(state).map((plan) => planSummary(state, plan))
    },

    async savePlan(request: SaveAdminPlanRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(AdminPlanInputSchema, request.input)
      const state = loadState()
      const entries = allPlans(state)
      const existing = input.id ? entries.find((plan) => plan.id === input.id) : undefined
      if (input.id && !existing) {
        throw new AdminMutationError('not-found', 'That plan could not be found.')
      }
      const name = input.name.trim()
      if (
        entries.some(
          (plan) =>
            plan.id !== (existing?.id ?? '') && plan.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        throw new AdminMutationError('invalid', 'A plan with this name already exists.', {
          field: 'name',
        })
      }
      const id =
        existing?.id ??
        uniqueCatalogId(`plan-${slugifyName(name)}`, new Set(entries.map((plan) => plan.id)))
      const entry: AdminPlanEntry = {
        id,
        name,
        monthlyPrice: { amountMinor: input.monthlyPriceMinor, currency: ADMIN_REPORTING_CURRENCY },
        monthlyAllowance: input.monthlyAllowance,
        extraUsageEnabled: input.extraUsageEnabled,
        availability: input.availability,
        displayOrder:
          existing?.displayOrder ?? Math.max(0, ...entries.map((plan) => plan.displayOrder)) + 1,
        updatedAt: nowIso,
      }
      let next = { ...state, plans: { ...state.plans, [id]: entry } }
      next = appendEvent(next, {
        accountId: request.adminAccountId,
        type: 'plan-configured',
        summary: `${existing ? 'Plan updated' : 'Plan created'}: ${entry.name}`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return planSummary(next, entry)
    },

    async archivePlan(request: ArchiveAdminPlanRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const state = loadState()
      const entry = allPlans(state).find((plan) => plan.id === request.planId)
      if (!entry) {
        throw new AdminMutationError('not-found', 'That plan could not be found.')
      }
      if (entry.availability === 'archived') {
        throw new AdminMutationError('invalid', 'The plan is already archived.')
      }
      const updated: AdminPlanEntry = { ...entry, availability: 'archived', updatedAt: nowIso }
      let next = { ...state, plans: { ...state.plans, [entry.id]: updated } }
      next = appendEvent(next, {
        accountId: request.adminAccountId,
        type: 'plan-configured',
        summary: `Plan archived: ${entry.name}`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return planSummary(next, updated)
    },

    async listPackages(request: ListAdminCatalogRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      return allPackages(state).map((entry) => packageSummary(state, entry))
    },

    async savePackage(request: SaveAdminPackageRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const input = validateInput(AdminPackageInputSchema, request.input)
      const state = loadState()
      const entries = allPackages(state)
      const existing = input.id ? entries.find((entry) => entry.id === input.id) : undefined
      if (input.id && !existing) {
        throw new AdminMutationError('not-found', 'That package could not be found.')
      }
      if (input.eligiblePlanIds.includes('free')) {
        throw new AdminMutationError('invalid', 'Extra usage packages require a paid plan.', {
          field: 'eligiblePlanIds',
        })
      }
      const name = input.name.trim()
      if (
        entries.some(
          (entry) =>
            entry.id !== (existing?.id ?? '') && entry.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        throw new AdminMutationError('invalid', 'A package with this name already exists.', {
          field: 'name',
        })
      }
      if (
        entries.some(
          (entry) =>
            entry.id !== (existing?.id ?? '') &&
            entry.quantity === input.quantity &&
            entry.availability !== 'archived',
        )
      ) {
        throw new AdminMutationError('invalid', 'A package with this quantity already exists.', {
          field: 'quantity',
        })
      }
      const id =
        existing?.id ??
        uniqueCatalogId(`extra-usage-${input.quantity}`, new Set(entries.map((entry) => entry.id)))
      const entry: AdminPackageEntry = {
        id,
        name,
        quantity: input.quantity,
        price: { amountMinor: input.priceMinor, currency: ADMIN_REPORTING_CURRENCY },
        eligiblePlanIds: [...new Set(input.eligiblePlanIds)],
        availability: input.availability,
        displayOrder:
          existing?.displayOrder ?? Math.max(0, ...entries.map((item) => item.displayOrder)) + 1,
        updatedAt: nowIso,
      }
      let next = { ...state, packages: { ...state.packages, [id]: entry } }
      next = appendEvent(next, {
        accountId: request.adminAccountId,
        type: 'package-configured',
        summary: `${existing ? 'Package updated' : 'Package created'}: ${entry.name}`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return packageSummary(next, entry)
    },

    async archivePackage(request: ArchiveAdminPackageRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const state = loadState()
      const entry = allPackages(state).find((item) => item.id === request.packageId)
      if (!entry) {
        throw new AdminMutationError('not-found', 'That package could not be found.')
      }
      if (entry.availability === 'archived') {
        throw new AdminMutationError('invalid', 'The package is already archived.')
      }
      const updated: AdminPackageEntry = { ...entry, availability: 'archived', updatedAt: nowIso }
      let next = { ...state, packages: { ...state.packages, [entry.id]: updated } }
      next = appendEvent(next, {
        accountId: request.adminAccountId,
        type: 'package-configured',
        summary: `Package archived: ${entry.name}`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return packageSummary(next, updated)
    },

    async listOperations(request: ListAdminOperationsRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const cutoff = nowMs - periodMs(request.filter.period)
      const inPeriod = allOperations(state).filter(
        (operation) => Date.parse(operation.occurredAt) >= cutoff,
      )
      const averageDurationSeconds =
        inPeriod.length === 0
          ? 0
          : Math.round(
              inPeriod.reduce((total, operation) => total + operation.durationSeconds, 0) /
                inPeriod.length,
            )
      const metrics = {
        operations: inPeriod.length,
        completed: inPeriod.filter((operation) => operation.status === 'succeeded').length,
        failed: inPeriod.filter((operation) => operation.status === 'failed').length,
        averageDurationSeconds,
      }

      const needle = request.filter.search.trim().toLowerCase()
      const filtered = inPeriod
        .filter((operation) => {
          if (
            needle.length > 0 &&
            !operation.displayId.toLowerCase().includes(needle) &&
            !operation.operation.toLowerCase().includes(needle)
          ) {
            return false
          }
          if (request.filter.operation && operation.operation !== request.filter.operation) {
            return false
          }
          if (request.filter.status && operation.status !== request.filter.status) return false
          if (request.filter.provider && operation.provider !== request.filter.provider)
            return false
          return true
        })
        .sort((left, right) =>
          request.filter.sort === 'oldest'
            ? Date.parse(left.occurredAt) - Date.parse(right.occurredAt)
            : Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
              right.id.localeCompare(left.id),
        )

      const page = paginateAdminCursor(
        filtered.map(toOperationSummary),
        request.cursor,
        request.pageSize,
      )
      return { ...page, metrics } satisfies AdminOperationsPage
    },

    async getOperation(request: GetAdminOperationRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const operation = resolveOperation(state, request.operationId)
      if (!operation) {
        throw new AdminReadError('not-found', 'That operation could not be found.')
      }
      return buildOperationDetail(state, operation)
    },

    async retryOperation(request: RetryAdminOperationRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const state = loadState()
      const operation = resolveOperation(state, request.operationId)
      if (!operation) {
        throw new AdminMutationError('not-found', 'That operation could not be found.')
      }
      if (operation.status !== 'failed') {
        throw new AdminMutationError('invalid', 'Only failed operations can be retried.')
      }
      if (operation.retriedAt !== null) {
        throw new AdminMutationError(
          'invalid',
          'A retry has already been requested for this operation.',
        )
      }
      const nextOperation: AdminAiOperationRecord = { ...operation, retriedAt: nowIso }
      let next = {
        ...state,
        operations: { ...state.operations, [nextOperation.id]: nextOperation },
      }
      next = appendEvent(next, {
        accountId: operation.accountId,
        type: 'operation-retried',
        summary: `Retry requested (${operation.displayId})`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return buildOperationDetail(next, nextOperation)
    },

    async reviewOperationUsage(request: ReviewOperationUsageRequest) {
      await wait(request.delayMs ?? delayMs)
      assertMutationIdentity(request.adminAccountId)
      const state = loadState()
      const operation = resolveOperation(state, request.operationId)
      if (!operation) {
        throw new AdminMutationError('not-found', 'That operation could not be found.')
      }
      if (operation.usageAccounting === 'applied') {
        throw new AdminMutationError('invalid', 'Usage accounting has already been reviewed.')
      }
      const nextOperation: AdminAiOperationRecord = {
        ...operation,
        usageAccounting: 'applied',
        failureResolved: true,
      }
      let next = {
        ...state,
        operations: { ...state.operations, [nextOperation.id]: nextOperation },
      }
      next = appendEvent(next, {
        accountId: operation.accountId,
        type: 'usage-reviewed',
        summary: `Usage reviewed (${operation.displayId})`,
        reason: null,
        actor: 'administrator',
      })
      persist(next)
      return buildOperationDetail(next, nextOperation)
    },

    async getSystemHealth(request: GetSystemHealthRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const incidents = [...dataset.incidents].sort(
        (left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt),
      )
      const page = paginateAdminCursor(incidents, request.cursor, request.pageSize)
      const cliSyncIssues = dataset.cliSyncIssues
        .map((issue) => {
          const user = resolveUser(state, issue.accountId)
          return {
            id: issue.id,
            accountId: issue.accountId,
            userDisplayName: user?.displayName ?? 'Unknown user',
            occurredAt: issue.occurredAt,
            state: issue.state,
          }
        })
        .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))

      return {
        lastCheckedAt: nowIso,
        services: SYSTEM_SERVICES,
        backgroundJobs: BACKGROUND_JOBS,
        cliSyncIssues,
        incidents: page,
      } satisfies AdminSystemHealthSnapshot
    },

    async listAuditEntries(request: ListAdminAuditRequest) {
      await wait(request.delayMs ?? delayMs)
      assertAdminIdentity(request.adminAccountId)
      const state = loadState()
      const merged = [...projectAccountEventsToAudit(state), ...dataset.auditEntries]
      const rows = filterAuditEntries(merged, request.filter)
      return paginateAdminCursor(rows, request.cursor, request.pageSize) satisfies AdminAuditPage
    },
  }
}

export const mockAdminService: AdminService = createMockAdminService()
