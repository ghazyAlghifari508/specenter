import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  AdminUserFilterSchema,
  createDefaultAdminUserFilter,
  type AdminAccountEvent,
  type AdminAccountStatus,
  type AdminRestriction,
  type AdminSubscriptionRecord,
  type AdminUserDetail,
  type AdminUserFilter,
  type AdminUserPage,
  type AdminUserSummary,
} from '@/features/admin/domain/admin-schema'
import { PLAN_CATALOG } from '@/features/pricing/pricing-content'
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
  type AdminSubscriptionProjection,
  type CommercialUsageEntry,
} from './accounts'
import { isRestrictionEffective } from '@/server/restrictions'

/**
 * Canonical application-account administration.
 *
 * Reads join the real `accounts`, Better Auth identity, `subscriptions`,
 * `usage_periods` and `account_restrictions` tables. No prototype dataset is
 * consulted and no private project content is projected.
 */

function effectivePlanExpression() {
  return sql<string>`case
    when ${schema.subscriptions.periodEnd} is not null and ${schema.subscriptions.periodEnd} <= now() then 'free'
    when ${schema.subscriptions.status} in ('active', 'ending') then ${schema.subscriptions.planId}
    else 'free' end`
}

function effectiveRestrictionExists(kind?: 'suspended' | 'banned') {
  const kindClause = kind ? sql` and r.kind = ${kind}` : sql``
  return sql`exists (
    select 1 from account_restrictions r
    where r.account_id = ${schema.accounts.id}
      and r.status = 'active'
      and (r.ends_at is null or r.ends_at > now())${kindClause}
  )`
}

function accountStatusFromRestriction(
  restriction: { kind: 'suspended' | 'banned' } | undefined,
): AdminAccountStatus {
  if (!restriction) return 'active'
  return restriction.kind === 'banned' ? 'banned' : 'suspended'
}

export function toAdminRestriction(
  row: {
    accountId: string
    kind: 'suspended' | 'banned'
    reason: string
    endsAt: Date | null
    createdAt: Date
    createdByAccountId: string | null
  },
  createdByName: string,
): AdminRestriction {
  return {
    accountId: row.accountId,
    kind: row.kind,
    reason: row.reason,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdByAccountId ? createdByName : 'System',
  }
}

function subscriptionRecordFor(input: {
  accountId: string
  displayName: string
  subscription: AdminSubscriptionProjection
  usage: CommercialUsageEntry | undefined
  updatedAt: string
}): AdminSubscriptionRecord {
  const { subscription } = input
  const usage = input.usage
  return {
    id: subscription.rowId ?? input.accountId,
    accountId: input.accountId,
    userDisplayName: input.displayName,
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
    usage: usage
      ? {
          status: usage.allowance === null ? 'unconfigured' : 'available',
          allowance: usage.allowance,
          consumed: usage.consumed,
          reserved: usage.reserved,
          periodStart: usage.periodStart,
          periodEnd: usage.periodEnd,
          policyVersion: usage.policyVersion,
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
    linkedTransactionId: subscription.sourcePaymentOrderId,
    updatedAt: input.updatedAt,
  }
}

interface UserListRow {
  accountId: string
  userId: string
  fullName: string
  email: string
  registeredAt: Date
  subscriptionUpdatedAt: Date | null
}

function whereConditions(filter: AdminUserFilter) {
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
  if (filter.planId) {
    conditions.push(sql`${effectivePlanExpression()} = ${filter.planId}`)
  }
  if (filter.accountStatus) {
    if (filter.accountStatus === 'active') {
      conditions.push(sql`not ${effectiveRestrictionExists()}`)
    } else {
      conditions.push(effectiveRestrictionExists(filter.accountStatus))
    }
  }
  return conditions
}

function orderByFor(sort: AdminUserFilter['sort']) {
  const stable = desc(schema.accounts.id)
  if (sort === 'oldest') {
    return [asc(schema.accounts.createdAt), asc(schema.accounts.id)]
  }
  if (sort === 'highest-usage') {
    // Factual consumed commercial units of the latest usage period; no invented
    // allowance percentage when the commercial policy is unconfigured.
    return [
      desc(sql`coalesce((
        select up.consumed from usage_periods up
        where up.account_id = ${schema.accounts.id}
        order by up.period_start desc limit 1
      ), 0)`),
      desc(schema.accounts.createdAt),
      stable,
    ]
  }
  return [desc(schema.accounts.createdAt), stable]
}

export async function listAdminUsersOperation(
  input: { filter: unknown; page: unknown; pageSize: unknown },
  request?: Request,
): Promise<AdminUserPage> {
  await requireAdminActor(request)
  const parsedFilter = AdminUserFilterSchema.safeParse(input.filter)
  const filter = parsedFilter.success ? parsedFilter.data : createDefaultAdminUserFilter()
  const pageSize = normalizePageSize(input.pageSize)
  const requestedPage = normalizePage(input.page)
  const conditions = whereConditions(filter)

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

  const rows: UserListRow[] = await db
    .select({
      accountId: schema.accounts.id,
      userId: schema.accounts.userId,
      fullName: schema.accounts.fullName,
      email: schema.user.email,
      registeredAt: schema.accounts.createdAt,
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
  const [directory, restrictions, subscriptions, usage] = await Promise.all([
    loadAccountDirectory(accountIds),
    loadEffectiveRestrictions(accountIds),
    loadEffectiveSubscriptions(accountIds),
    loadCommercialUsage(accountIds),
  ])

  const summaries: AdminUserSummary[] = rows.map((row) => {
    const subscription = subscriptions.get(row.accountId)
    const restriction = restrictions.get(row.accountId)
    return {
      id: row.accountId,
      userId: row.userId,
      displayName: row.fullName.trim().length > 0 ? row.fullName : row.email,
      email: row.email,
      signInProvider: directory.get(row.accountId)?.provider ?? null,
      planId: subscription
        ? subscription.effectivePlanId
        : ('free' as AdminUserSummary['planId']),
      subscriptionStatus: subscription ? subscription.status : 'free',
      registeredAt: row.registeredAt.toISOString(),
      monthlyUsagePercent: commercialUsagePercent(usage.get(row.accountId)),
      accountStatus: accountStatusFromRestriction(restriction),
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

async function loadRestrictionRow(accountId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.accountRestrictions)
    .where(
      and(
        eq(schema.accountRestrictions.accountId, accountId),
        eq(schema.accountRestrictions.status, 'active'),
      ),
    )
    .limit(1)
  if (!row || !isRestrictionEffective(row)) return null
  return row
}

export async function getAdminRestrictionOperation(
  input: { accountId: unknown },
  request?: Request,
): Promise<AdminRestriction | null> {
  await requireAdminActor(request)
  const accountId = typeof input.accountId === 'string' ? input.accountId : ''
  if (accountId.length === 0) return null
  const row = await loadRestrictionRow(accountId)
  if (!row) return null
  const directory = await loadAccountDirectory(
    row.createdByAccountId ? [row.createdByAccountId] : [],
  )
  return toAdminRestriction(
    row,
    row.createdByAccountId
      ? (directory.get(row.createdByAccountId)?.fullName ?? 'Administrator')
      : 'System',
  )
}

function eventTypeForAuditAction(actionType: string): AdminAccountEvent['type'] {
  switch (actionType) {
    case 'account.restriction.suspend':
      return 'suspended'
    case 'account.restriction.ban':
      return 'banned'
    case 'account.restriction.restore':
      return 'restored'
    case 'payment.reconcile':
    case 'payment.verify':
      return 'payment-verified'
    case 'payment.activation.retry':
      return 'activation-recovered'
    case 'operation.reconcile':
      return 'operation-retried'
    case 'operation.usage.review':
      return 'usage-reviewed'
    case 'admin.provision.grant':
    case 'admin.provision.revoke':
    case 'subscription.admin.grant':
    case 'subscription.admin.extend':
    case 'subscription.admin.change':
    case 'subscription.admin.revoke':
    case 'usage.correction':
    case 'catalog.plan.save':
    case 'catalog.plan.archive':
    case 'catalog.package.save':
    case 'catalog.package.archive':
    default:
      return 'administrative-action'
  }
}

/** Real account history: canonical facts plus recorded administrative actions. */
export async function buildAccountEvents(accountId: string, registeredAt: Date): Promise<AdminAccountEvent[]> {
  const db = getDatabase()
  const [restrictions, orders, subscription, audits] = await Promise.all([
    db
      .select()
      .from(schema.accountRestrictions)
      .where(eq(schema.accountRestrictions.accountId, accountId))
      .orderBy(desc(schema.accountRestrictions.createdAt))
      .limit(25),
    db
      .select({
        id: schema.paymentOrders.id,
        status: schema.paymentOrders.status,
        paidAt: schema.paymentOrders.paidAt,
        planId: schema.paymentOrders.planId,
      })
      .from(schema.paymentOrders)
      .where(eq(schema.paymentOrders.accountId, accountId))
      .orderBy(desc(schema.paymentOrders.createdAt))
      .limit(25),
    db
      .select({
        periodStart: schema.subscriptions.periodStart,
        planId: schema.subscriptions.planId,
        status: schema.subscriptions.status,
      })
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.accountId, accountId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({
        id: schema.adminAuditEvents.id,
        actionType: schema.adminAuditEvents.actionType,
        reason: schema.adminAuditEvents.reason,
        actorType: schema.adminAuditEvents.actorType,
        createdAt: schema.adminAuditEvents.createdAt,
      })
      .from(schema.adminAuditEvents)
      .where(eq(schema.adminAuditEvents.targetId, accountId))
      .orderBy(desc(schema.adminAuditEvents.createdAt))
      .limit(50),
  ])

  const events: AdminAccountEvent[] = [
    {
      id: `registered-${accountId}`,
      accountId,
      type: 'registered',
      summary: 'Account registered',
      reason: null,
      actor: 'system',
      occurredAt: registeredAt.toISOString(),
    },
  ]

  for (const row of restrictions) {
    events.push({
      id: `restriction-${row.id}`,
      accountId,
      type:
        row.kind === 'banned'
          ? 'banned'
          : row.status === 'restored'
            ? 'restored'
            : 'suspended',
      summary: row.reason,
      reason: row.closeReason,
      actor: row.createdByAccountId ? 'administrator' : 'system',
      occurredAt: row.createdAt.toISOString(),
    })
    if (row.status === 'restored' && row.closedAt) {
      events.push({
        id: `restored-${row.id}`,
        accountId,
        type: 'restored',
        summary: row.closeReason ?? 'Account access restored',
        reason: row.closeReason,
        actor: 'administrator',
        occurredAt: row.closedAt.toISOString(),
      })
    }
  }

  for (const order of orders) {
    if (!order.paidAt) continue
    events.push({
      id: `payment-${order.id}`,
      accountId,
      type: 'renewed',
      summary: `Payment verified for ${PLAN_CATALOG[
        order.planId === 'starter' || order.planId === 'pro' || order.planId === 'max'
          ? order.planId
          : 'free'
      ].name} plan`,
      reason: null,
      actor: 'system',
      occurredAt: order.paidAt.toISOString(),
    })
  }

  if (subscription?.periodStart && subscription.status !== 'free') {
    events.push({
      id: `subscription-${accountId}`,
      accountId,
      type: 'subscribed',
      summary: `${PLAN_CATALOG[
        subscription.planId === 'starter' || subscription.planId === 'pro' || subscription.planId === 'max'
          ? subscription.planId
          : 'free'
      ].name} subscription started`,
      reason: null,
      actor: 'system',
      occurredAt: subscription.periodStart.toISOString(),
    })
  }

  for (const audit of audits) {
    events.push({
      id: `audit-${audit.id}`,
      accountId,
      type: eventTypeForAuditAction(audit.actionType),
      summary: audit.actionType,
      reason: audit.reason,
      actor: audit.actorType === 'administrator' ? 'administrator' : 'system',
      occurredAt: audit.createdAt.toISOString(),
    })
  }

  return events
    .sort(
      (left, right) =>
        Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
        right.id.localeCompare(left.id),
    )
    .slice(0, 50)
}

export async function getAdminUserOperation(
  input: { userId: unknown },
  request?: Request,
): Promise<AdminUserDetail> {
  await requireAdminActor(request)
  const userId = typeof input.userId === 'string' ? input.userId : ''
  const db = getDatabase()
  const [row] = await db
    .select({
      accountId: schema.accounts.id,
      userId: schema.accounts.userId,
      fullName: schema.accounts.fullName,
      email: schema.user.email,
      registeredAt: schema.accounts.createdAt,
      subscriptionUpdatedAt: schema.subscriptions.updatedAt,
    })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .leftJoin(schema.subscriptions, eq(schema.subscriptions.accountId, schema.accounts.id))
    .where(and(eq(schema.accounts.id, userId), isNull(schema.accounts.deletedAt)))
    .limit(1)
  if (!row) {
    throw new AdminReadError('not-found', 'Account not found.')
  }

  const accountIds = [row.accountId]
  const [directory, restrictions, subscriptions, usage, restrictionRow] = await Promise.all([
    loadAccountDirectory(accountIds),
    loadEffectiveRestrictions(accountIds),
    loadEffectiveSubscriptions(accountIds),
    loadCommercialUsage(accountIds),
    loadRestrictionRow(row.accountId),
  ])
  const directoryEntry = directory.get(row.accountId)
  const restriction = restrictions.get(row.accountId)
  const subscription = subscriptions.get(row.accountId)

  let adminRestriction: AdminRestriction | null = null
  if (restrictionRow) {
    const actors = await loadAccountDirectory(
      restrictionRow.createdByAccountId ? [restrictionRow.createdByAccountId] : [],
    )
    adminRestriction = toAdminRestriction(
      restrictionRow,
      restrictionRow.createdByAccountId
        ? (actors.get(restrictionRow.createdByAccountId)?.fullName ?? 'Administrator')
        : 'System',
    )
  }

  const summary: AdminUserSummary = {
    id: row.accountId,
    userId: row.userId,
    displayName: row.fullName.trim().length > 0 ? row.fullName : row.email,
    email: row.email,
    signInProvider: directoryEntry?.provider ?? null,
    planId: subscription ? subscription.effectivePlanId : 'free',
    subscriptionStatus: subscription ? subscription.status : 'free',
    registeredAt: row.registeredAt.toISOString(),
    monthlyUsagePercent: commercialUsagePercent(usage.get(row.accountId)),
    accountStatus: accountStatusFromRestriction(restriction),
  }

  return {
    user: summary,
    restriction: adminRestriction,
    subscription: subscription
      ? subscriptionRecordFor({
          accountId: row.accountId,
          displayName: summary.displayName,
          subscription,
          usage: usage.get(row.accountId),
          updatedAt: (row.subscriptionUpdatedAt ?? row.registeredAt).toISOString(),
        })
      : null,
    events: await buildAccountEvents(row.accountId, row.registeredAt),
  }
}

/** Admin-only lookup used by restriction mutation dialogs to refresh a target. */
export async function getAdminAccountStatusOperation(
  input: { accountId: unknown },
  request?: Request,
): Promise<{ accountId: string; status: AdminAccountStatus; restriction: AdminRestriction | null }> {
  await requireAdminActor(request)
  const accountId = typeof input.accountId === 'string' ? input.accountId : ''
  const [account] = await getDatabase()
    .select({ id: schema.accounts.id })
    .from(schema.accounts)
    .where(and(eq(schema.accounts.id, accountId), isNull(schema.accounts.deletedAt)))
    .limit(1)
  if (!account) throw new AdminReadError('not-found', 'Account not found.')
  const restriction = await getAdminRestrictionOperation({ accountId }, request)
  return {
    accountId,
    status: restriction ? (restriction.kind === 'banned' ? 'banned' : 'suspended') : 'active',
    restriction,
  }
}

export async function listAllAccountIdsForFilter(
  filter: AdminUserFilter,
): Promise<string[]> {
  const db = getDatabase()
  const rows = await db
    .select({ accountId: schema.accounts.id })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .leftJoin(schema.subscriptions, eq(schema.subscriptions.accountId, schema.accounts.id))
    .where(and(...whereConditions(filter)))
    .orderBy(...orderByFor(filter.sort))
    .limit(1000)
  return rows.map((row) => row.accountId)
}
