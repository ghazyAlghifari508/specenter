import { describe, expect, it } from 'vitest'
import {
  createDefaultAdminTransactionFilter,
  type AdminTransactionFilter,
} from '@/features/admin/domain/admin-schema'
import { createAdminDataset } from '@/features/admin/fixtures/admin-fixtures'
import { AdminMutationError, AdminReadError, type AdminService } from '@/services/admin'
import {
  ADMIN_STATE_STORAGE_KEY,
  createInMemoryAdminStorage,
  readAdminState,
  type AdminStateStorage,
} from '@/services/mock/admin-store'
import { createMockAdminService } from '@/services/mock/admin'

const ADMIN = 'mock-user-google-01'
const dataset = createAdminDataset()

function service(storage: AdminStateStorage = createInMemoryAdminStorage()): AdminService {
  return createMockAdminService({ dataset, delayMs: 0, storage })
}

function transactionFilter(patch: Partial<AdminTransactionFilter> = {}): AdminTransactionFilter {
  return { ...createDefaultAdminTransactionFilter(), ...patch }
}

describe('F23 transaction management', () => {
  it('pages, searches, filters, and sorts transactions', async () => {
    const admin = service()
    const page = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter(),
      page: 1,
      pageSize: 25,
    })
    expect(page.total).toBeGreaterThan(100)
    expect(page.rows).toHaveLength(25)
    expect(page.firstIndex).toBe(1)
    expect(Date.parse(page.rows[0]?.occurredAt ?? '')).toBeGreaterThanOrEqual(
      Date.parse(page.rows[1]?.occurredAt ?? ''),
    )

    const pending = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter({ status: 'pending' }),
      page: 1,
      pageSize: 25,
    })
    expect(pending.total).toBe(3)
    expect(pending.rows.every((row) => row.status === 'pending')).toBe(true)

    const extras = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter({ kind: 'extra-usage' }),
      page: 1,
      pageSize: 25,
    })
    expect(extras.total).toBe(8)

    const upgrades = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter({ kind: 'upgrade' }),
      page: 1,
      pageSize: 25,
    })
    expect(upgrades.total).toBe(2)

    const jamie = dataset.transactions.find(
      (transaction) => transaction.id === 'admin-tx-recent-jamie',
    )
    expect(jamie).toBeDefined()
    if (jamie) {
      const byDisplayId = await admin.listTransactions({
        adminAccountId: ADMIN,
        filter: transactionFilter({ search: jamie.displayId }),
        page: 1,
        pageSize: 25,
      })
      expect(byDisplayId.total).toBe(1)
      expect(byDisplayId.rows[0]?.userDisplayName).toBe('Jamie Wilson')
    }

    const byEmail = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter({ search: 'morgan.chen@example.com' }),
      page: 1,
      pageSize: 25,
    })
    expect(byEmail.total).toBeGreaterThan(0)
    expect(byEmail.rows.every((row) => row.userDisplayName === 'Morgan Chen')).toBe(true)

    const lastWeek = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter({ dateRange: 'last-7-days' }),
      page: 1,
      pageSize: 25,
    })
    expect(lastWeek.total).toBe(5)

    const highest = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter({ sort: 'amount-desc' }),
      page: 1,
      pageSize: 25,
    })
    const [first, second] = highest.rows
    expect((first?.amount.amountMinor ?? 0) >= (second?.amount.amountMinor ?? 0)).toBe(true)

    const oldest = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: transactionFilter({ sort: 'oldest' }),
      page: 1,
      pageSize: 5,
    })
    const [oldestFirst, oldestSecond] = oldest.rows
    expect(Date.parse(oldestFirst?.occurredAt ?? '')).toBeLessThanOrEqual(
      Date.parse(oldestSecond?.occurredAt ?? ''),
    )
  })

  it('reads transaction detail with immutable fields and mismatch detection', async () => {
    const admin = service()
    const jamie = await admin.getTransaction({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-jamie',
    })
    expect(jamie.transaction.displayId).toMatch(/^TX-/)
    expect(jamie.transaction.providerReference).toMatch(/^pay_ref_/)
    expect(jamie.transaction.amount).toEqual({ amountMinor: 1_900, currency: 'USD' })
    expect(jamie.mismatch).toBe(false)
    expect(jamie.accountStatus).toBe('active')

    const unapplied = dataset.transactions.find(
      (transaction) => transaction.status === 'paid' && transaction.fulfillmentStatus !== 'applied',
    )
    expect(unapplied).toBeDefined()
    if (unapplied) {
      const detail = await admin.getTransaction({
        adminAccountId: ADMIN,
        transactionId: unapplied.id,
      })
      expect(detail.mismatch).toBe(true)

      const retried = await admin.retryActivation({
        adminAccountId: ADMIN,
        transactionId: unapplied.id,
      })
      expect(retried.transaction.fulfillmentStatus).toBe('applied')
      expect(retried.mismatch).toBe(false)
      expect(retried.transaction.amount).toEqual(unapplied.amount)
      expect(retried.transaction.description).toBe(unapplied.description)
      expect(retried.transaction.displayId).toBe(unapplied.displayId)

      await expect(
        admin.retryActivation({
          adminAccountId: ADMIN,
          transactionId: unapplied.id,
        }),
      ).rejects.toBeInstanceOf(AdminMutationError)
    }

    await expect(
      admin.getTransaction({ adminAccountId: ADMIN, transactionId: 'missing' }),
    ).rejects.toBeInstanceOf(AdminReadError)
  })

  it('verifies a pending payment without changing the amount or charging twice', async () => {
    const admin = service()
    const before = await admin.getTransaction({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-morgan',
    })
    expect(before.transaction.status).toBe('pending')
    expect(before.mismatch).toBe(false)

    const verified = await admin.verifyPaymentStatus({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-morgan',
    })
    expect(verified.transaction.status).toBe('paid')
    expect(verified.transaction.confirmedAt).not.toBeNull()
    expect(verified.transaction.amount).toEqual(before.transaction.amount)
    expect(verified.transaction.providerReference).toBe(before.transaction.providerReference)
    expect(verified.mismatch).toBe(true)

    const verifiedAgain = await admin.verifyPaymentStatus({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-morgan',
    })
    expect(verifiedAgain.transaction.status).toBe('paid')

    const failed = await admin.verifyPaymentStatus({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-jordan',
    })
    expect(failed.transaction.status).toBe('failed')

    await expect(
      admin.retryActivation({
        adminAccountId: ADMIN,
        transactionId: 'admin-tx-recent-jordan',
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)
  })

  it('guards administrative identity for reads and reconciliation', async () => {
    const admin = service()
    await expect(
      admin.listTransactions({
        adminAccountId: ' ',
        filter: transactionFilter(),
        page: 1,
        pageSize: 25,
      }),
    ).rejects.toBeInstanceOf(AdminReadError)
    await expect(
      admin.verifyPaymentStatus({
        adminAccountId: '',
        transactionId: 'admin-tx-recent-morgan',
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)
  })
})

describe('F23 plan and package catalog', () => {
  it('lists canonical plans and packages with derived user counts', async () => {
    const admin = service()
    const plans = await admin.listPlans({ adminAccountId: ADMIN })
    expect(plans.map((plan) => plan.id)).toEqual(['free', 'pro', 'max'])
    expect(plans.map((plan) => plan.availability)).toEqual(['published', 'published', 'published'])
    expect(plans[0]).toMatchObject({ name: 'Free', monthlyAllowance: 20, extraUsageEnabled: false })
    expect(plans[1]).toMatchObject({ monthlyPrice: { amountMinor: 1_900 }, userCount: 56 })
    expect(plans[2]).toMatchObject({ monthlyPrice: { amountMinor: 4_900 }, userCount: 11 })
    expect(plans[0]?.userCount).toBe(1_181)

    const packages = await admin.listPackages({ adminAccountId: ADMIN })
    expect(packages.map((entry) => entry.id)).toEqual([
      'extra-usage-50',
      'extra-usage-100',
      'extra-usage-250',
    ])
    expect(packages.map((entry) => entry.userCount)).toEqual([3, 3, 2])
    expect(packages[0]?.eligiblePlanIds).toEqual(['pro', 'max'])
  })

  it('edits and creates plans through validated inputs without touching history', async () => {
    const admin = service()
    const historical = dataset.transactions.find(
      (transaction) => transaction.id === 'admin-tx-recent-jamie',
    )

    const updated = await admin.savePlan({
      adminAccountId: ADMIN,
      input: {
        id: 'pro',
        name: 'Pro',
        monthlyPriceMinor: 2_500,
        monthlyAllowance: 120,
        extraUsageEnabled: true,
        availability: 'published',
      },
    })
    expect(updated.monthlyPrice.amountMinor).toBe(2_500)
    expect(updated.monthlyAllowance).toBe(120)
    expect(updated.displayOrder).toBe(2)
    expect(updated.userCount).toBe(56)

    const created = await admin.savePlan({
      adminAccountId: ADMIN,
      input: {
        name: 'Team',
        monthlyPriceMinor: 3_900,
        monthlyAllowance: 500,
        extraUsageEnabled: true,
        availability: 'draft',
      },
    })
    expect(created.id).toBe('plan-team')
    expect(created.availability).toBe('draft')
    expect(created.userCount).toBe(0)

    const listed = await admin.listPlans({ adminAccountId: ADMIN })
    expect(listed).toHaveLength(4)
    expect(listed.find((plan) => plan.id === 'pro')?.monthlyPrice.amountMinor).toBe(2_500)

    const after = await admin.getTransaction({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-jamie',
    })
    expect(after.transaction.amount).toEqual(historical?.amount)

    await expect(
      admin.savePlan({
        adminAccountId: ADMIN,
        input: {
          name: 'Pro',
          monthlyPriceMinor: 1_000,
          monthlyAllowance: 10,
          extraUsageEnabled: false,
          availability: 'draft',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    await expect(
      admin.savePlan({
        adminAccountId: ADMIN,
        input: {
          id: 'missing-plan',
          name: 'Missing',
          monthlyPriceMinor: 1_000,
          monthlyAllowance: 10,
          extraUsageEnabled: false,
          availability: 'draft',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const archived = await admin.archivePlan({ adminAccountId: ADMIN, planId: 'max' })
    expect(archived.availability).toBe('archived')
    await expect(
      admin.archivePlan({ adminAccountId: ADMIN, planId: 'max' }),
    ).rejects.toBeInstanceOf(AdminMutationError)
  })

  it('edits, creates, validates, and archives extra usage packages', async () => {
    const admin = service()
    const updated = await admin.savePackage({
      adminAccountId: ADMIN,
      input: {
        id: 'extra-usage-100',
        name: '100 AI usage',
        quantity: 100,
        priceMinor: 1_700,
        eligiblePlanIds: ['pro', 'max'],
        availability: 'published',
      },
    })
    expect(updated.price.amountMinor).toBe(1_700)
    expect(updated.userCount).toBe(3)

    const created = await admin.savePackage({
      adminAccountId: ADMIN,
      input: {
        name: '500 AI usage',
        quantity: 500,
        priceMinor: 5_000,
        eligiblePlanIds: ['max'],
        availability: 'draft',
      },
    })
    expect(created.id).toBe('extra-usage-500')
    expect(created.availability).toBe('draft')

    await expect(
      admin.savePackage({
        adminAccountId: ADMIN,
        input: {
          name: 'Another 500',
          quantity: 500,
          priceMinor: 5_000,
          eligiblePlanIds: ['pro'],
          availability: 'published',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    await expect(
      admin.savePackage({
        adminAccountId: ADMIN,
        input: {
          name: 'Free package',
          quantity: 900,
          priceMinor: 1_000,
          eligiblePlanIds: ['free', 'pro'],
          availability: 'published',
        },
      }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const archived = await admin.archivePackage({
      adminAccountId: ADMIN,
      packageId: 'extra-usage-50',
    })
    expect(archived.availability).toBe('archived')
    await expect(
      admin.archivePackage({ adminAccountId: ADMIN, packageId: 'extra-usage-50' }),
    ).rejects.toBeInstanceOf(AdminMutationError)
  })

  it('persists catalog and reconciliation changes across service instances', async () => {
    const storage = createInMemoryAdminStorage()
    const first = service(storage)
    await first.savePlan({
      adminAccountId: ADMIN,
      input: {
        id: 'max',
        name: 'Max',
        monthlyPriceMinor: 5_900,
        monthlyAllowance: 400,
        extraUsageEnabled: true,
        availability: 'published',
      },
    })
    await first.verifyPaymentStatus({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-morgan',
    })

    const second = service(storage)
    const plans = await second.listPlans({ adminAccountId: ADMIN })
    expect(plans.find((plan) => plan.id === 'max')?.monthlyPrice.amountMinor).toBe(5_900)
    const transaction = await second.getTransaction({
      adminAccountId: ADMIN,
      transactionId: 'admin-tx-recent-morgan',
    })
    expect(transaction.transaction.status).toBe('paid')
  })

  it('loads a persisted state written before the F23 catalog keys existed', () => {
    const storage = createInMemoryAdminStorage()
    storage.setItem(
      ADMIN_STATE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        restrictions: {},
        users: {},
        subscriptions: {},
        events: [],
      }),
    )
    const state = readAdminState(storage)
    expect(state.plans).toEqual({})
    expect(state.packages).toEqual({})
    expect(state.transactions).toEqual({})
  })
})
