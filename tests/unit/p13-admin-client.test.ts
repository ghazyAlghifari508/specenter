// @vitest-environment node
/**
 * P13 canonical AdminService client: browser administrator identity is never
 * forwarded, transport failures map to the existing admin error contract, and
 * unsupported commercial actions surface as explicit unavailability.
 */
import { describe, expect, it, vi } from 'vitest'
import { formatAdminMoney } from '@/features/admin/overview/admin-format'
import type { AdminUserDetail, AdminUserPage } from '@/features/admin/domain/admin-schema'
import { AdminMutationError, AdminReadError } from '@/services/admin'

const transport = vi.hoisted(() => ({
  listAdminUsersFn: vi.fn(),
  getAdminOverviewFn: vi.fn(),
  getAdminUserFn: vi.fn(),
  suspendAccountFn: vi.fn(),
  grantSubscriptionFn: vi.fn(),
}))

vi.mock('@/services/admin-functions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/admin-functions')>()
  return {
    ...actual,
    listAdminUsersFn: transport.listAdminUsersFn,
    getAdminOverviewFn: transport.getAdminOverviewFn,
    getAdminUserFn: transport.getAdminUserFn,
    suspendAccountFn: transport.suspendAccountFn,
    grantSubscriptionFn: transport.grantSubscriptionFn,
  }
})

const { createServerAdminService } = await import('@/services/admin-client')

const page: AdminUserPage = {
  rows: [],
  total: 0,
  page: 1,
  pageSize: 25,
  totalPages: 1,
  firstIndex: 0,
  lastIndex: 0,
}

const detail: AdminUserDetail = {
  user: {
    id: '5f0e5a52-2b4b-4c62-9a1e-9d6f0f6f0000',
    userId: 'ba-user',
    displayName: 'Test User',
    email: 'test@example.test',
    signInProvider: null,
    planId: 'free',
    subscriptionStatus: 'free',
    registeredAt: new Date().toISOString(),
    monthlyUsagePercent: null,
    projectCount: 0,
    accountStatus: 'active',
  },
  restriction: null,
  subscription: null,
  events: [],
}

describe('P13 AdminService client', () => {
  it('does not forward the browser administrator identity', async () => {
    transport.listAdminUsersFn.mockResolvedValue({ ok: true, data: page })
    const service = createServerAdminService()
    const filter = { search: '', planId: null, accountStatus: null, sort: 'newest' } as const
    await service.listUsers({
      adminAccountId: 'forged-admin-id',
      filter,
      page: 1,
      pageSize: 25,
    })
    expect(transport.listAdminUsersFn).toHaveBeenCalledWith({
      data: { filter, page: 1, pageSize: 25 },
    })
    expect(JSON.stringify(transport.listAdminUsersFn.mock.calls[0]?.[0])).not.toContain(
      'forged-admin-id',
    )
  })

  it('maps authorization failures to the existing admin read contract', async () => {
    transport.getAdminOverviewFn.mockResolvedValue({
      ok: false,
      code: 'forbidden',
      message: 'Administrative access denied',
    })
    const service = createServerAdminService()
    await expect(
      service.getOverview({ accountId: 'anything', period: 'this-month' }),
    ).rejects.toMatchObject({ name: 'AdminReadError', failure: 'forbidden' })
    await expect(
      service.getOverview({ accountId: 'anything', period: 'this-month' }),
    ).rejects.toBeInstanceOf(AdminReadError)
  })

  async function errorOf(promise: Promise<unknown>): Promise<unknown> {
    try {
      await promise
      return null
    } catch (error) {
      return error
    }
  }

  it('rejects unsupported commercial subscription actions explicitly', async () => {
    transport.grantSubscriptionFn.mockResolvedValue({
      ok: false,
      code: 'unconfigured-commercial-policy',
      message: 'This action depends on commercial policy that is not approved yet.',
    })
    const service = createServerAdminService()
    const error = await errorOf(
      service.grantSubscription({
        adminAccountId: 'ignored',
        input: {
          userQuery: 'someone@example.test',
          planId: 'pro',
          periodEnd: '2027-01-01T00:00:00.000Z',
          reason: 'Manual grant',
        },
      }),
    )
    expect(error).toBeInstanceOf(AdminMutationError)
    expect((error as AdminMutationError).failure).toBe('unsupported')
  })

  it('applies a restriction then reloads canonical detail', async () => {
    transport.suspendAccountFn.mockResolvedValue({
      ok: true,
      data: { accountId: detail.user.id },
    })
    transport.getAdminUserFn.mockResolvedValue({ ok: true, data: detail })
    const service = createServerAdminService()
    const input = {
      accountId: detail.user.id,
      durationDays: 2,
      reason: 'Policy check',
    }
    const result = await service.suspendAccount({ adminAccountId: 'ignored', input })
    expect(result.user.id).toBe(detail.user.id)
    expect(transport.suspendAccountFn).toHaveBeenCalledWith({ data: { input } })
    expect(transport.getAdminUserFn).toHaveBeenCalledWith({
      data: { userId: detail.user.id },
    })
  })

  it('formats IDR as whole rupiah instead of hundredths', () => {
    expect(formatAdminMoney({ amountMinor: 250_000, currency: 'IDR' })).toContain('250,000')
    expect(formatAdminMoney({ amountMinor: 250_000, currency: 'IDR' })).not.toContain('2,500')
    expect(formatAdminMoney({ amountMinor: 1_900, currency: 'USD' }, 2)).toContain('19.00')
  })
})
