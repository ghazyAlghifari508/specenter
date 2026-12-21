import '@tanstack/react-start/server-only'
import { and, eq, ilike, isNull, or, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  AdminSubscriptionFilterSchema,
  createDefaultAdminSubscriptionFilter,
  type AdminSubscriptionDetail,
  type AdminSubscriptionFilter,
  type AdminSubscriptionPage,
  type AdminSubscriptionSummary,
} from '@/features/admin/domain/admin-schema'
import { AdminReadError } from '@/services/admin'
import { requireAdminActor } from './authorization'
import {
  commercialUsagePercent,
  likePattern,
  loadAccountDirectory,
  loadCommercialUsage,
  loadEffectiveRestrictions,
  loadEffectiveSubscriptions,
  normalizePage,
  normalizePageSize,
  normalizeSearch,
} from './accounts'
import { buildAccountEvents } from './users'

/** Canonical P12 subscription monitoring. Never infers paid status from labels. */

function effectiveStatusExpression() {
  return sql<string>`case
    when ${schema.subscriptions.periodEnd} is not null and ${schema.subscriptions.periodEnd} <= now() then 'expired'
    when ${schema.subscriptions.status} in ('active', 'ending') then ${schema.subscriptions.status}
    when ${schema.subscriptions.status} = 'expired' then 'expired'
    else 'free' end`
}

function effectivePlanExpression() {
  return sql<string>`case
    when ${schema.subscriptions.periodEnd} is not null and ${schema.subscriptions.periodEnd} <= now() then 'free'
    when ${schema.subscriptions.status} in ('active', 'ending') then ${schema.subscriptions.planId}
    else 'free' end`
}

function conditionsFor(filter: AdminSubscriptionFilter) {
  const search = normalizeSearch(filter.search)
  const conditions = [isNull(schema.accounts.deletedAt)]
  if (search.length > 0) {
    const pattern = likePattern(search)
    const searchCondition = or(
      ilike(schema.accounts.fullName, pattern),
      ilike(schema.user.email, pattern),
    )
    if (searchCondition) conditions.push(searchCondition)
  }
  if (filter.planId) conditions.push(sql`${effectivePlanExpression()} = ${filter.planId}`)
  if (filter.status) conditions.push(sql`${effectiveStatusExpression()} = ${filter.status}`)
  if (filter.expiration === 'expired') {
    conditions.push(
      sql`${schema.subscriptions.periodEnd} is not null and ${schema.subscriptions.periodEnd} <= now()`,
    )
  } else if (filter.expiration === 'next-30-days') {
    conditions.push(sql`${schema.subscriptions.status} in ('active', 'ending')
      and ${schema.subscriptions.periodEnd} > now()
      and ${schema.subscriptions.periodEnd} <= now() + interval '30 days'`)
  }
  return conditions
}

function orderByFor(sort: AdminSubscriptionFilter['sort']) {
  if (sort === 'period-end') {
    return [sql`${schema.subscriptions.periodEnd} asc nulls last`, schema.accounts.id]
  }
  if (sort === 'usage') {
    return [
      sql`coalesce((
        select up.consumed from usage_periods up
        where up.account_id = ${schema.accounts.id}
        order by up.period_start desc limit 1
      ), 0) desc`,
      sql`coalesce(${schema.subscriptions.updatedAt}, ${schema.accounts.createdAt}) desc`,
      schema.accounts.id,
    ]
  }
  return [
    sql`coalesce(${schema.subscriptions.updatedAt}, ${schema.accounts.createdAt}) desc`,
    schema.accounts.id,
  ]
}

export async function listAdminSubscriptionsOperation(
  input: { filter: unknown; page: unknown; pageSize: unknown },
  request?: Request,
): Promise<AdminSubscriptionPage> {
  await requireAdminActor(request)
  const parsedFilter = AdminSubscriptionFilterSchema.safeParse(input.filter)
  const filter = parsedFilter.success ? parsedFilter.data : createDefaultAdminSubscriptionFilter()
  const pageSize = normalizePageSize(input.pageSize)
  const requestedPage = normalizePage(input.page)
  const conditions = conditionsFor(filter)
  const db = getDatabase()

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .leftJoin(schema.subscriptions, eq(schema.subscriptions.accountId, schema.accounts.id))
    .where(and(...conditions))
  const total = totalRow?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, requestedPage), totalPages)
  const offset = (page - 1) * pageSize

  const rows = await db
    .select({
      accountId: schema.accounts.id,
      userId: schema.accounts.userId,
      fullName: schema.accounts.fullName,
      email: schema.user.email,
      registeredAt: schema.accounts.createdAt,
      subscriptionId: schema.subscriptions.id,
      subscriptionUpdatedAt: schema.subscriptions.updatedAt,
    })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .leftJoin(schema.subscriptions, eq(schema.subscriptions.accountId, schema.accounts.id))
    .where(and(...conditions))
    .orderBy(...orderByFor(filter.sort))
    .limit(pageSize)
    .offset(offset)

  const accountIds = rows.map((row) => row.accountId)
  const [restrictions, subscriptions, usage] = await Promise.all([
    loadEffectiveRestrictions(accountIds),
    loadEffectiveSubscriptions(accountIds),
    loadCommercialUsage(accountIds),
  ])

  const summaries: AdminSubscriptionSummary[] = rows.map((row) => {
    const subscription = subscriptions.get(row.accountId)
    const restriction = restrictions.get(row.accountId)
    return {
      id: row.subscriptionId ?? row.accountId,
      accountId: row.accountId,
      userDisplayName: row.fullName.trim().length > 0 ? row.fullName : row.email,
      accountStatus: restriction
        ? restriction.kind === 'banned'
          ? 'banned'
          : 'suspended'
        : 'active',
      planId: subscription ? subscription.effectivePlanId : 'free',
      billingInterval: subscription ? subscription.billingInterval : null,
      source: subscription?.sourcePaymentOrderId
        ? 'paid'
        : subscription?.planId === 'free' || !subscription
          ? 'free'
          : 'granted',
      status: subscription ? subscription.status : 'free',
      periodEnd: subscription?.periodEnd ? subscription.periodEnd.toISOString() : null,
      monthlyUsagePercent: commercialUsagePercent(usage.get(row.accountId)),
      updatedAt: (row.subscriptionUpdatedAt ?? row.registeredAt).toISOString(),
    }
  })

  return {
    rows: summaries,
    total,
    page,
    pageSize,
    totalPages,
    firstIndex: total === 0 ? 0 : offset + 1,
    lastIndex: offset + summaries.length,
  }
}

export async function getAdminSubscriptionOperation(
  input: { subscriptionId: unknown },
  request?: Request,
): Promise<AdminSubscriptionDetail> {
  await requireAdminActor(request)
  const subscriptionId = typeof input.subscriptionId === 'string' ? input.subscriptionId : ''
  if (subscriptionId.length === 0) {
    throw new AdminReadError('not-found', 'Subscription not found.')
  }
  const db = getDatabase()
  const [subscriptionRow] = await db
    .select()
    .from(schema.subscriptions)
    .where(
      or(
        eq(schema.subscriptions.id, subscriptionId),
        eq(schema.subscriptions.accountId, subscriptionId),
      ),
    )
    .limit(1)
  const accountId = subscriptionRow?.accountId ?? subscriptionId
  const [account] = await db
    .select({
      accountId: schema.accounts.id,
      userId: schema.accounts.userId,
      fullName: schema.accounts.fullName,
      email: schema.user.email,
      registeredAt: schema.accounts.createdAt,
    })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(and(eq(schema.accounts.id, accountId), isNull(schema.accounts.deletedAt)))
    .limit(1)
  if (!account) {
    throw new AdminReadError('not-found', 'Subscription not found.')
  }

  const [directory, restrictions, subscriptions, usage] = await Promise.all([
    loadAccountDirectory([accountId]),
    loadEffectiveRestrictions([accountId]),
    loadEffectiveSubscriptions([accountId]),
    loadCommercialUsage([accountId]),
  ])
  const subscription = subscriptions.get(accountId)
  if (!subscription) {
    throw new AdminReadError('unavailable', 'Subscription state unavailable.')
  }
  const displayName =
    account.fullName.trim().length > 0
      ? account.fullName
      : (directory.get(accountId)?.fullName ?? account.email)
  const linkedOrderId = subscription.sourcePaymentOrderId
  const linked = linkedOrderId
    ? await db
        .select({ id: schema.paymentOrders.id })
        .from(schema.paymentOrders)
        .where(eq(schema.paymentOrders.id, linkedOrderId))
        .limit(1)
        .then((rows) => rows[0] ?? null)
    : null
  const usageEntry = usage.get(accountId)
  const restriction = restrictions.get(accountId)

  return {
    subscription: {
      id: subscription.rowId ?? accountId,
      accountId,
      userDisplayName: displayName,
      source: subscription.sourcePaymentOrderId
        ? 'paid'
        : subscription.planId === 'free'
          ? 'free'
          : 'granted',
      subscription: {
        planId: subscription.planId,
        effectivePlanId: subscription.effectivePlanId,
        status: subscription.status,
        billingInterval: subscription.billingInterval,
        periodStart: subscription.periodStart ? subscription.periodStart.toISOString() : null,
        periodEnd: subscription.periodEnd ? subscription.periodEnd.toISOString() : null,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        scheduledPlanId: subscription.scheduledPlanId,
        revision: subscription.revision,
        paidEntitlementActive: subscription.paidEntitlementActive,
      },
      usage: usageEntry
        ? {
            status: usageEntry.allowance === null ? 'unconfigured' : 'available',
            allowance: usageEntry.allowance,
            consumed: usageEntry.consumed,
            reserved: usageEntry.reserved,
            periodStart: usageEntry.periodStart,
            periodEnd: usageEntry.periodEnd,
            policyVersion: usageEntry.policyVersion,
          }
        : {
            status: 'unconfigured',
            allowance: null,
            consumed: 0,
            reserved: 0,
            periodStart: null,
            periodEnd: null,
            policyVersion: null,
          },
      linkedTransactionId: linkedOrderId,
      updatedAt: (subscription.updatedAt ?? account.registeredAt).toISOString(),
    },
    accountStatus: restriction
      ? restriction.kind === 'banned'
        ? 'banned'
        : 'suspended'
      : 'active',
    linkedTransactionDisplayId: linked ? `TRX-${linked.id.slice(0, 8).toUpperCase()}` : null,
    events: await buildAccountEvents(accountId, account.registeredAt),
  }
}
