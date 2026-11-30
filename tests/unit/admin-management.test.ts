import { describe, expect, it } from 'vitest'
import {
  createDefaultAdminSubscriptionFilter,
  createDefaultAdminUserFilter,
  type AdminSubscriptionFilter,
  type AdminUserFilter,
  type BanAccountInput,
} from '@/features/admin/domain/admin-schema'
import { normalizeAdminPageSize } from '@/features/admin/domain/admin-paging'
import {
  ADMIN_FIXTURE_NOW,
  createAdminDataset,
  createSeededRestriction,
} from '@/features/admin/fixtures/admin-fixtures'
import { AdminMutationError, AdminReadError, type AdminService } from '@/services/admin'
import { createInMemoryAdminStorage, type AdminStateStorage } from '@/services/mock/admin-store'
import { createMockAdminService } from '@/services/mock/admin'

const ADMIN = 'mock-user-google-01'
const dataset = createAdminDataset()

function service(storage: AdminStateStorage = createInMemoryAdminStorage()): AdminService {
  return createMockAdminService({ dataset, delayMs: 0, storage })
}

function userFilter(patch: Partial<AdminUserFilter> = {}): AdminUserFilter {
  return { ...createDefaultAdminUserFilter(), ...patch }
}

function subscriptionFilter(patch: Partial<AdminSubscriptionFilter> = {}): AdminSubscriptionFilter {
  return { ...createDefaultAdminSubscriptionFilter(), ...patch }
}

describe('F22 administrative management data', () => {
  it('pages, searches, filters, and sorts users deterministically', async () => {
    const admin = service()
    const first = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter(),
      page: 1,
      pageSize: 25,
    })
    expect(first.total).toBe(1_248)
    expect(first.rows).toHaveLength(25)
    expect(first.totalPages).toBe(50)
    expect(first.firstIndex).toBe(1)
    expect(first.lastIndex).toBe(25)
    expect(Date.parse(first.rows[0]?.registeredAt ?? '')).toBeGreaterThanOrEqual(
      Date.parse(first.rows[1]?.registeredAt ?? ''),
    )

    const jamie = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter({ search: 'jamie.wilson@example.com' }),
      page: 1,
      pageSize: 25,
    })
    expect(jamie.rows).toHaveLength(1)
    expect(jamie.rows[0]).toMatchObject({
      id: 'admin-user-0001',
      userId: 'usr_1042',
      displayName: 'Jamie Wilson',
      planId: 'pro',
      accountStatus: 'active',
      monthlyUsagePercent: 42,
    })

    const proUsers = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter({ planId: 'pro' }),
      page: 1,
      pageSize: 100,
    })
    expect(proUsers.rows.every((user) => user.planId === 'pro')).toBe(true)

    const suspended = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter({ accountStatus: 'suspended' }),
      page: 1,
      pageSize: 25,
    })
    expect(suspended.rows).toHaveLength(1)
    expect(suspended.rows[0]?.displayName).toBe('Taylor Brooks')

    const banned = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter({ accountStatus: 'banned' }),
      page: 1,
      pageSize: 25,
    })
    expect(banned.rows[0]?.displayName).toBe('Jordan Lee')

    const byUsage = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter({ sort: 'highest-usage' }),
      page: 1,
      pageSize: 5,
    })
    expect(byUsage.rows[0]?.monthlyUsagePercent).toBe(92)

    const beyond = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter(),
      page: 99,
      pageSize: 25,
    })
    expect(beyond.page).toBe(50)
  })

  it('reads a user detail with subscription, restriction, and synthesized history', async () => {
    const admin = service()
    const jamie = await admin.getUser({ adminAccountId: ADMIN, userId: 'admin-user-0001' })

    expect(jamie.restriction).toBeNull()
    expect(jamie.subscription).not.toBeNull()
    expect(jamie.subscription?.id).toBe('sub_2041')
    expect(jamie.subscription?.subscription.planId).toBe('pro')
    expect(jamie.subscription?.usage.monthlyUsed).toBe(42)
    expect(jamie.events.map((event) => event.type)).toEqual(
      expect.arrayContaining(['registered', 'signed-in', 'subscribed', 'renewed']),
    )
    expect(jamie.events[0]?.type).toBe('renewed')

    const seeded = await admin.getUser({ adminAccountId: ADMIN, userId: 'admin-user-0005' })
    expect(seeded.user.displayName).toBe('Taylor Brooks')
    expect(seeded.restriction?.kind).toBe('suspended')
    expect(seeded.subscription?.subscription.status).toBe('active')

    await expect(
      admin.getUser({ adminAccountId: ADMIN, userId: 'missing-user' }),
    ).rejects.toBeInstanceOf(AdminReadError)
  })

  it('suspends, bans, and restores accounts with persisted events', async () => {
    const admin = service()
    const target = 'mock-user-github-01'
    const suspended = await admin.suspendAccount({
      adminAccountId: ADMIN,
      input: { accountId: target, durationDays: 7, reason: 'Violation of platform usage policy' },
    })
    expect(suspended.user.accountStatus).toBe('suspended')
    expect(suspended.restriction).toMatchObject({
      kind: 'suspended',
      reason: 'Violation of platform usage policy',
      createdBy: ADMIN,
    })
    expect(suspended.restriction?.endsAt).toBe(
      new Date(Date.parse(ADMIN_FIXTURE_NOW) + 7 * 86_400_000).toISOString(),
    )
    expect(suspended.events[0]).toMatchObject({
      type: 'suspended',
      actor: 'administrator',
      reason: 'Violation of platform usage policy',
    })

    await expect(
      admin.suspendAccount({
        adminAccountId: ADMIN,
        input: { accountId: target, durationDays: 3, reason: 'Second suspension' },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const banned = await admin.banAccount({
      adminAccountId: ADMIN,
      input: { accountId: target, reason: 'Repeated abuse', confirmation: 'BAN' },
    })
    expect(banned.user.accountStatus).toBe('banned')
    expect(banned.restriction?.kind).toBe('banned')
    expect(banned.restriction?.endsAt).toBeNull()

    const restored = await admin.restoreAccount({
      adminAccountId: ADMIN,
      input: { accountId: target, reason: 'Review completed' },
    })
    expect(restored.user.accountStatus).toBe('active')
    expect(restored.restriction).toBeNull()
    expect(restored.events[0]?.type).toBe('restored')

    await expect(
      admin.restoreAccount({
        adminAccountId: ADMIN,
        input: { accountId: target, reason: 'Nothing to restore' },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const restriction = await admin.getAccountRestriction({ accountId: target, delayMs: 0 })
    expect(restriction).toBeNull()
  })

  it('validates restriction inputs and administrative identity', async () => {
    const admin = service()
    await expect(
      admin.suspendAccount({
        adminAccountId: ADMIN,
        input: { accountId: 'admin-user-0006', durationDays: 0, reason: 'x' },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    // Deliberately invalid runtime input: the service re-validates the token.
    const invalidBan = {
      accountId: 'admin-user-0006',
      reason: 'Repeated abuse',
      confirmation: 'ban',
    } as unknown as BanAccountInput

    await expect(
      admin.banAccount({
        adminAccountId: ADMIN,
        input: invalidBan,
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    await expect(
      admin.listUsers({
        adminAccountId: '   ',
        filter: userFilter(),
        page: 1,
        pageSize: 25,
      }),
    ).rejects.toBeInstanceOf(AdminReadError)
    await expect(
      admin.suspendAccount({
        adminAccountId: '',
        input: { accountId: 'admin-user-0006', durationDays: 7, reason: 'Policy violation' },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    await expect(
      admin.suspendAccount({
        adminAccountId: ADMIN,
        input: { accountId: 'missing-user', durationDays: 7, reason: 'Policy violation' },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)
  })

  it('persists restrictions across service instances sharing storage', async () => {
    const storage = createInMemoryAdminStorage()
    const first = service(storage)
    await first.suspendAccount({
      adminAccountId: ADMIN,
      input: { accountId: 'mock-user-github-01', durationDays: 14, reason: 'Policy violation' },
    })

    const second = service(storage)
    const restriction = await second.getAccountRestriction({
      accountId: 'mock-user-github-01',
      delayMs: 0,
    })
    expect(restriction?.kind).toBe('suspended')
  })

  it('resolves expired suspensions as active at read time', async () => {
    const expiredDataset = createAdminDataset()
    const target = expiredDataset.users[6]
    expect(target).toBeDefined()
    if (target) {
      expiredDataset.users[6] = {
        ...target,
        restriction: {
          ...createSeededRestriction(target.id, 'suspended', ADMIN_FIXTURE_NOW),
          createdAt: '2026-11-01T00:00:00.000Z',
          endsAt: '2026-11-10T00:00:00.000Z',
        },
      }
    }
    const admin = createMockAdminService({ dataset: expiredDataset, delayMs: 0, storage: null })
    const page = await admin.listUsers({
      adminAccountId: ADMIN,
      filter: userFilter({ search: target?.email ?? '' }),
      page: 1,
      pageSize: 25,
    })
    expect(page.rows[0]?.accountStatus).toBe('active')
  })

  it('lists and filters subscriptions, including the ending intent and expiration', async () => {
    const admin = service()
    const all = await admin.listSubscriptions({
      adminAccountId: ADMIN,
      filter: subscriptionFilter(),
      page: 1,
      pageSize: 25,
    })
    expect(all.total).toBe(67)
    expect(all.rows[0]?.id).toBeDefined()
    expect(Date.parse(all.rows[0]?.updatedAt ?? '')).toBeGreaterThanOrEqual(
      Date.parse(all.rows[1]?.updatedAt ?? ''),
    )

    const ending = await admin.listSubscriptions({
      adminAccountId: ADMIN,
      filter: subscriptionFilter({ status: 'ending' }),
      page: 1,
      pageSize: 25,
    })
    expect(ending.total).toBe(8)
    expect(ending.rows.every((subscription) => subscription.status === 'ending')).toBe(true)

    const expired = await admin.listSubscriptions({
      adminAccountId: ADMIN,
      filter: subscriptionFilter({ expiration: 'expired' }),
      page: 1,
      pageSize: 25,
    })
    expect(expired.total).toBe(3)
    expect(expired.rows.every((subscription) => subscription.status === 'expired')).toBe(true)

    const nextThirty = await admin.listSubscriptions({
      adminAccountId: ADMIN,
      filter: subscriptionFilter({ expiration: 'next-30-days' }),
      page: 1,
      pageSize: 100,
    })
    expect(nextThirty.rows.every((subscription) => subscription.status !== 'expired')).toBe(true)

    const jamie = await admin.listSubscriptions({
      adminAccountId: ADMIN,
      filter: subscriptionFilter({ search: 'jamie.wilson@example.com' }),
      page: 1,
      pageSize: 25,
    })
    expect(jamie.rows[0]?.id).toBe('sub_2041')
    expect(jamie.rows[0]?.source).toBe('paid')
  })

  it('grants a subscription to a user without one and updates the user projection', async () => {
    const admin = service()
    const granted = await admin.grantSubscription({
      adminAccountId: ADMIN,
      input: {
        userQuery: 'morgan.chen@example.com',
        planId: 'pro',
        periodEnd: '2027-01-30T00:00:00.000Z',
        reason: 'Partner onboarding',
      },
    })
    expect(granted.subscription.id).toBe('sub_granted_admin-user-0002')
    expect(granted.subscription.source).toBe('granted')
    expect(granted.subscription.subscription.planId).toBe('pro')
    expect(granted.subscription.subscription.periodEnd).toBe('2027-01-30T00:00:00.000Z')
    expect(granted.events[0]).toMatchObject({ type: 'granted', reason: 'Partner onboarding' })

    const morgan = await admin.getUser({ adminAccountId: ADMIN, userId: 'admin-user-0002' })
    expect(morgan.user.planId).toBe('pro')
    expect(morgan.user.subscriptionStatus).toBe('active')
    expect(morgan.subscription?.id).toBe('sub_granted_admin-user-0002')

    await expect(
      admin.grantSubscription({
        adminAccountId: ADMIN,
        input: {
          userQuery: 'morgan.chen@example.com',
          planId: 'max',
          periodEnd: '2027-02-28T00:00:00.000Z',
          reason: 'Duplicate grant',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    await expect(
      admin.grantSubscription({
        adminAccountId: ADMIN,
        input: {
          userQuery: 'nobody@example.com',
          planId: 'pro',
          periodEnd: '2027-02-28T00:00:00.000Z',
          reason: 'Unknown user',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)
  })

  it('schedules plan changes, extends periods, corrects usage, and revokes', async () => {
    const admin = service()

    const scheduled = await admin.changeSubscriptionPlan({
      adminAccountId: ADMIN,
      input: {
        subscriptionId: 'sub_2041',
        targetPlanId: 'max',
        reason: 'Customer requested an upgrade',
      },
    })
    expect(scheduled.subscription.subscription.scheduledPlanId).toBe('max')
    expect(scheduled.events[0]?.type).toBe('plan-changed')

    await expect(
      admin.changeSubscriptionPlan({
        adminAccountId: ADMIN,
        input: {
          subscriptionId: 'sub_2041',
          targetPlanId: 'free',
          reason: 'Second change',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const extended = await admin.extendSubscription({
      adminAccountId: ADMIN,
      input: {
        subscriptionId: 'sub_2041',
        newPeriodEnd: '2027-01-15T00:00:00.000Z',
        reason: 'Service disruption compensation',
      },
    })
    expect(extended.subscription.subscription.periodEnd).toBe('2027-01-15T00:00:00.000Z')
    expect(extended.subscription.usage.monthlyResetAt).toBe('2027-01-15T00:00:00.000Z')

    await expect(
      admin.extendSubscription({
        adminAccountId: ADMIN,
        input: {
          subscriptionId: 'sub_2041',
          newPeriodEnd: '2026-12-01T00:00:00.000Z',
          reason: 'Shorter period',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const corrected = await admin.correctMonthlyUsage({
      adminAccountId: ADMIN,
      input: {
        subscriptionId: 'sub_2041',
        correctedPercent: 34,
        relatedOperationId: 'OP-1043',
        reason: 'Failed generation metering correction',
      },
    })
    expect(corrected.subscription.usage.monthlyUsed).toBe(34)
    expect(corrected.subscription.usage.revision).toBe(2)
    expect(corrected.events[0]?.summary).toContain('34%')
    expect(corrected.events[0]?.summary).toContain('OP-1043')

    const jamie = await admin.getUser({ adminAccountId: ADMIN, userId: 'admin-user-0001' })
    expect(jamie.user.monthlyUsagePercent).toBe(34)

    const revoked = await admin.revokeSubscription({
      adminAccountId: ADMIN,
      input: { subscriptionId: 'sub_2041', reason: 'Policy violation' },
    })
    expect(revoked.subscription.subscription.status).toBe('expired')
    expect(revoked.subscription.subscription.periodEnd).toBe(ADMIN_FIXTURE_NOW)
    expect(revoked.subscription.usage.status).toBe('inactive')

    const after = await admin.getUser({ adminAccountId: ADMIN, userId: 'admin-user-0001' })
    expect(after.user.subscriptionStatus).toBe('expired')

    await expect(
      admin.revokeSubscription({
        adminAccountId: ADMIN,
        input: { subscriptionId: 'sub_2041', reason: 'Second revoke' },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    await expect(
      admin.getSubscription({ adminAccountId: ADMIN, subscriptionId: 'missing' }),
    ).rejects.toBeInstanceOf(AdminReadError)

    await expect(
      admin.changeSubscriptionPlan({
        adminAccountId: ADMIN,
        input: {
          subscriptionId: 'sub_3001',
          targetPlanId: 'pro',
          reason: 'Expired plan change',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)
    await expect(
      admin.extendSubscription({
        adminAccountId: ADMIN,
        input: {
          subscriptionId: 'sub_3001',
          newPeriodEnd: '2027-03-01T00:00:00.000Z',
          reason: 'Expired extension',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)
    await expect(
      admin.correctMonthlyUsage({
        adminAccountId: ADMIN,
        input: {
          subscriptionId: 'sub_3001',
          correctedPercent: 10,
          relatedOperationId: null,
          reason: 'Expired correction',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)
  })

  it('normalizes page sizes into supported options', () => {
    expect(normalizeAdminPageSize(50)).toBe(50)
    expect(normalizeAdminPageSize('100')).toBe(100)
    expect(normalizeAdminPageSize(999)).toBe(25)
    expect(normalizeAdminPageSize(undefined)).toBe(25)
  })
})
