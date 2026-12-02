// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PLAN_CATALOG, PLAN_ORDER } from '@/features/pricing/pricing-content'
import {
  BILLING_DEMO_MONTHLY_ALLOWANCE,
  EXTRA_USAGE_PACKAGES,
  getDemoMonthlyAllowance,
  getExtraUsagePackage,
} from '@/features/billing/domain/billing-catalog'
import {
  AccountBillingRecordSchema,
  PaymentMethodSchema,
  hasActivePaidEntitlement,
} from '@/features/billing/domain/billing-schema'
import {
  BILLING_DEMO_NOW,
  createBillingFixture,
  createFreeBillingRecord,
} from '@/features/billing/domain/billing-fixtures'
import {
  allocateUsage,
  applyMonthlyReset,
  canUseExtraUsage,
  computeUsageNumbers,
} from '@/features/billing/domain/usage-policy'
import {
  cancelSubscriptionAtPeriodEnd,
  getPlanAction,
  resumeSubscription,
} from '@/features/billing/domain/subscription-policy'
import {
  createCheckoutIntent,
  readCheckoutIntent,
  writeCheckoutIntent,
  clearCheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import {
  hasActivePaidSubscription,
  readAccountSubscription,
  writeMockAccountSubscription,
  MOCK_ACCOUNT_SUBSCRIPTIONS_STORAGE_KEY,
} from '@/features/account-settings/domain/subscription'
import { BillingHistoryError, BillingMutationError } from '@/services/billing'
import { createMockAccountService } from '@/services/mock/account'
import { createMockBillingService } from '@/services/mock/billing'
import {
  readBillingRecord,
  writeBillingRecord,
  BILLING_STORAGE_KEY,
} from '@/services/mock/billing-store'
import { useMockSessionStore } from '@/stores/mock-session'

const USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}

const OTHER_USER = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github' as const,
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}

const FIXED_NOW = new Date(BILLING_DEMO_NOW)

function signIn(user = USER) {
  useMockSessionStore.getState().signInMock({ ...user }, { onboardingStatus: 'completed' })
}

function service(options: Parameters<typeof createMockBillingService>[0] = {}) {
  return createMockBillingService({ clock: () => FIXED_NOW, ...options })
}

function seed(scenario: Parameters<typeof createBillingFixture>[1], accountId = USER.id) {
  const record = createBillingFixture(accountId, scenario)
  expect(writeBillingRecord(record)).toBe(true)
  return record
}

beforeEach(() => {
  vi.restoreAllMocks()
  useMockSessionStore.getState().resetForTests(true)
  window.localStorage.clear()
  window.sessionStorage.clear()
  signIn()
})

describe('F19 catalog and canonical subscription model', () => {
  it('keeps shared plan identities and approved prices separate from demo allowances', () => {
    expect(PLAN_ORDER).toEqual(['free', 'starter', 'pro', 'max'])
    expect(PLAN_CATALOG.free.pricing).toEqual({ monthly: 0, annual: 0, effectiveMonthly: 0 })
    expect(PLAN_CATALOG.starter.pricing).toEqual({ monthly: 1, annual: 10, effectiveMonthly: 0.83 })
    expect(PLAN_CATALOG.pro.pricing).toEqual({ monthly: 5, annual: 50, effectiveMonthly: 4.17 })
    expect(PLAN_CATALOG.max.pricing).toEqual({ monthly: 10, annual: 100, effectiveMonthly: 8.33 })
    expect(getDemoMonthlyAllowance('free')).toBe(BILLING_DEMO_MONTHLY_ALLOWANCE.free)
    expect(new Set(EXTRA_USAGE_PACKAGES.map((item) => item.id)).size).toBe(3)
    expect(EXTRA_USAGE_PACKAGES.every((item) => item.demo)).toBe(true)
    expect(getExtraUsagePackage('extra-usage-100')?.price).toEqual({
      amountMinor: 1600,
      currency: 'USD',
    })
  })

  it('opens billing as Free without activating a subscription or transaction', async () => {
    const billing = await service().getBilling({ accountId: USER.id })

    expect(billing.subscription).toMatchObject({ planId: 'free', status: 'free' })
    expect(billing.transactions).toEqual([])
    expect(billing.paymentMethod).toBeNull()
    expect(hasActivePaidEntitlement(billing.subscription)).toBe(false)
    expect(readBillingRecord(USER.id)).toBeNull()
  })

  it('keeps the F18 deletion projection on the same canonical record', () => {
    seed('pro-active')
    expect(readAccountSubscription(USER.id)).toMatchObject({ plan: 'pro', status: 'active' })
    expect(hasActivePaidSubscription(readAccountSubscription(USER.id))).toBe(true)

    seed('pro-ending')
    expect(readAccountSubscription(USER.id)?.status).toBe('active')
    expect(hasActivePaidSubscription(readAccountSubscription(USER.id))).toBe(true)

    seed('pro-expired')
    expect(readAccountSubscription(USER.id)?.status).toBe('expired')
    expect(hasActivePaidSubscription(readAccountSubscription(USER.id))).toBe(false)
  })

  it('normalizes an F18 legacy subscription entry without a second store', () => {
    window.localStorage.setItem(
      MOCK_ACCOUNT_SUBSCRIPTIONS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        accounts: {
          [USER.id]: {
            accountId: USER.id,
            plan: 'pro',
            status: 'active',
            billingPeriod: 'monthly',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      }),
    )

    const record = readBillingRecord(USER.id)
    expect(record?.subscription).toMatchObject({ planId: 'pro', status: 'active' })
    expect(readAccountSubscription(USER.id)).toEqual({
      accountId: USER.id,
      plan: 'pro',
      status: 'active',
      billingPeriod: 'monthly',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
  })

  it('derives plan actions from the actual lifecycle', () => {
    const activePro = createBillingFixture(USER.id, 'pro-active')
    expect(getPlanAction(activePro.subscription, 'free')).toBe('downgrade')
    expect(getPlanAction(activePro.subscription, 'pro')).toBe('current')
    expect(getPlanAction(activePro.subscription, 'max')).toBe('upgrade')

    const activeMax = createBillingFixture(USER.id, 'max-active')
    expect(getPlanAction(activeMax.subscription, 'pro')).toBe('downgrade')

    const ending = createBillingFixture(USER.id, 'pro-ending')
    expect(getPlanAction(ending.subscription, 'max')).toBe('unavailable')

    const expired = createBillingFixture(USER.id, 'pro-expired')
    expect(getPlanAction(expired.subscription, 'pro')).toBe('renew')
    expect(getPlanAction(expired.subscription, 'max')).toBe('upgrade')
  })
})

describe('F19 subscription lifecycle mutations', () => {
  it('schedules cancellation without losing period, usage, or history', async () => {
    const before = seed('pro-active')
    const billingService = service()
    const after = await billingService.cancelSubscription({
      accountId: USER.id,
      expectedRevision: before.subscription.revision,
    })

    expect(after.subscription).toMatchObject({
      status: 'ending',
      cancelAtPeriodEnd: true,
      scheduledPlanId: null,
      periodEnd: before.subscription.periodEnd,
    })
    expect(after.usage).toEqual(before.usage)
    expect(after.transactions).toEqual(before.transactions)
    expect(await billingService.listTransactions({ accountId: USER.id })).toEqual(
      before.transactions,
    )
  })

  it('resumes only an unexpired ending subscription and rejects expired resumption', async () => {
    const ending = seed('pro-ending')
    const billingService = service()
    const resumed = await billingService.resumeSubscription({
      accountId: USER.id,
      expectedRevision: ending.subscription.revision,
    })
    expect(resumed.subscription).toMatchObject({ status: 'active', cancelAtPeriodEnd: false })

    const expired = seed('pro-expired')
    await expect(
      billingService.resumeSubscription({
        accountId: USER.id,
        expectedRevision: expired.subscription.revision,
      }),
    ).rejects.toMatchObject({ reason: 'invalid-state' })
  })

  it('schedules one downgrade while preserving the current effective plan', async () => {
    const before = seed('max-active')
    const billingService = service()
    const scheduled = await billingService.schedulePlanChange({
      accountId: USER.id,
      targetPlanId: 'pro',
      expectedRevision: before.subscription.revision,
    })

    expect(scheduled.subscription.planId).toBe('max')
    expect(scheduled.subscription.status).toBe('active')
    expect(scheduled.subscription.scheduledPlanId).toBe('pro')

    await expect(
      billingService.schedulePlanChange({
        accountId: USER.id,
        targetPlanId: 'free',
        expectedRevision: scheduled.subscription.revision,
      }),
    ).rejects.toMatchObject({ reason: 'invalid-state' })

    const cancelled = await billingService.cancelSubscription({
      accountId: USER.id,
      expectedRevision: scheduled.subscription.revision,
    })
    expect(cancelled.subscription.status).toBe('ending')
    expect(cancelled.subscription.scheduledPlanId).toBeNull()
  })

  it('preserves committed state when a mutation fails', async () => {
    const before = seed('pro-active')
    const billingService = service({ mutationOutcome: 'failure' })
    await expect(
      billingService.cancelSubscription({
        accountId: USER.id,
        expectedRevision: before.subscription.revision,
      }),
    ).rejects.toBeInstanceOf(BillingMutationError)

    expect(readBillingRecord(USER.id)).toEqual(before)
  })

  it('expires an unpaid period instead of renewing it', async () => {
    const record = createBillingFixture(USER.id, 'pro-active')
    record.subscription.periodEnd = '2026-11-29T00:00:00.000Z'
    expect(writeBillingRecord(record)).toBe(true)
    const billing = await service().getBilling({ accountId: USER.id })

    expect(billing.subscription.status).toBe('expired')
    expect(billing.usage.status).toBe('inactive')
    expect(hasActivePaidEntitlement(billing.subscription)).toBe(false)
  })

  it('does not let a stale revision overwrite a newer subscription state', async () => {
    const before = seed('pro-active')
    const billingService = service()
    const cancelled = await billingService.cancelSubscription({
      accountId: USER.id,
      expectedRevision: before.subscription.revision,
    })
    await expect(
      billingService.resumeSubscription({
        accountId: USER.id,
        expectedRevision: before.subscription.revision,
      }),
    ).rejects.toMatchObject({ reason: 'stale-subscription' })
    expect(readBillingRecord(USER.id)?.subscription.revision).toBe(cancelled.subscription.revision)
  })
})

describe('F19 usage policy and monthly-first allocation', () => {
  it('calculates consistent consumed percentages and remaining amounts', () => {
    const normal = computeUsageNumbers(createBillingFixture(USER.id, 'pro-active').usage)
    expect(normal).toMatchObject({
      monthlyUsed: 80,
      monthlyGranted: 100,
      monthlyRemaining: 20,
      monthlyPercent: 80,
      extraUsed: 0,
      extraGranted: 50,
      extraRemaining: 50,
      extraPercent: 0,
    })

    const exhausted = computeUsageNumbers(
      createBillingFixture(USER.id, 'pro-monthly-exhausted').usage,
    )
    expect(exhausted?.monthlyPercent).toBe(100)
    expect(exhausted?.monthlyRemaining).toBe(0)

    const unavailable = computeUsageNumbers(
      createBillingFixture(USER.id, 'pro-usage-unavailable').usage,
    )
    expect(unavailable).toBeNull()

    const zeroGrant = computeUsageNumbers({
      ...createBillingFixture(USER.id, 'pro-empty-extra').usage,
      extraGranted: 0,
      extraUsed: 0,
    })
    expect(zeroGrant?.extraPercent).toBeNull()
  })

  it('allocates monthly usage before eligible extra usage and rejects partial requests', () => {
    const allocation = allocateUsage({
      requested: 30,
      monthlyRemaining: 20,
      extraRemaining: 50,
      extraEligible: true,
    })
    expect(allocation).toEqual({
      allowed: true,
      monthlyAllocation: 20,
      extraAllocation: 10,
      monthlyRemainingAfter: 0,
      extraRemainingAfter: 40,
    })

    expect(
      allocateUsage({
        requested: 71,
        monthlyRemaining: 20,
        extraRemaining: 50,
        extraEligible: true,
      }),
    ).toEqual({ allowed: false, reason: 'insufficient-usage' })

    expect(
      allocateUsage({
        requested: 30,
        monthlyRemaining: 20,
        extraRemaining: 50,
        extraEligible: false,
      }),
    ).toEqual({ allowed: false, reason: 'insufficient-usage' })
  })

  it('resets monthly usage idempotently without rollover or extra-usage transfer', () => {
    const fixture = createBillingFixture(USER.id, 'pro-active')
    const reset = applyMonthlyReset(fixture.usage, {
      now: new Date('2026-12-20T00:00:00.000Z'),
      planId: 'pro',
      allowance: 100,
      entitlementActive: true,
    })

    expect(reset.monthlyUsed).toBe(0)
    expect(reset.monthlyGranted).toBe(100)
    expect(reset.monthlyResetAt).toBe('2027-01-15T00:00:00.000Z')
    expect(reset.extraGranted).toBe(fixture.usage.extraGranted)
    expect(reset.extraUsed).toBe(fixture.usage.extraUsed)
    expect(reset.revision).toBe(fixture.usage.revision + 1)

    const second = applyMonthlyReset(reset, {
      now: new Date('2026-12-20T00:00:00.000Z'),
      planId: 'pro',
      allowance: 100,
      entitlementActive: true,
    })
    expect(second).toBe(reset)
  })

  it('does not derive monthly usage periods from a yearly subscription interval', () => {
    const fixture = createBillingFixture(USER.id, 'pro-active')
    const yearly = {
      ...fixture,
      subscription: { ...fixture.subscription, billingInterval: 'yearly' as const },
    }
    const reset = applyMonthlyReset(yearly.usage, {
      now: new Date('2026-12-20T00:00:00.000Z'),
      planId: 'pro',
      allowance: 100,
      entitlementActive: true,
    })
    expect(yearly.subscription.billingInterval).toBe('yearly')
    expect(reset.monthlyUsed).toBe(0)
    expect(reset.extraUsed).toBe(0)
  })

  it('commits monthly-first consumption once per operation identity', async () => {
    seed('pro-active')
    const billingService = service()
    const current = await billingService.getBilling({ accountId: USER.id })
    const first = await billingService.commitUsage({
      accountId: USER.id,
      operationId: 'op-1',
      amount: 30,
      expectedUsageRevision: current.usage.revision,
    })
    expect(first.duplicate).toBe(false)
    expect(first.billing.usage.monthlyUsed).toBe(100)
    expect(first.billing.usage.extraUsed).toBe(10)

    const duplicate = await billingService.commitUsage({
      accountId: USER.id,
      operationId: 'op-1',
      amount: 30,
      expectedUsageRevision: first.billing.usage.revision,
    })
    expect(duplicate.duplicate).toBe(true)
    expect(duplicate.billing.usage.monthlyUsed).toBe(100)
    expect(duplicate.billing.usage.extraUsed).toBe(10)
  })

  it('rejects an unaffordable usage request without partial deduction', async () => {
    seed('pro-active')
    const billingService = service()
    const before = await billingService.getBilling({ accountId: USER.id })
    await expect(
      billingService.commitUsage({
        accountId: USER.id,
        operationId: 'op-too-large',
        amount: 100,
        expectedUsageRevision: before.usage.revision,
      }),
    ).rejects.toMatchObject({ reason: 'insufficient-usage' })
    expect(readBillingRecord(USER.id)?.usage).toEqual(before.usage)
  })

  it('keeps Free and expired extra usage ineligible', async () => {
    const free = createFreeBillingRecord(USER.id)
    expect(canUseExtraUsage(free)).toBe(false)
    const expired = createBillingFixture(USER.id, 'pro-expired')
    expect(canUseExtraUsage(expired)).toBe(false)
    const active = createBillingFixture(USER.id, 'pro-active')
    expect(canUseExtraUsage(active)).toBe(true)
    const ending = createBillingFixture(USER.id, 'pro-ending')
    expect(canUseExtraUsage(ending)).toBe(true)
  })
})

describe('F19 checkout intents and history boundaries', () => {
  it('creates one extra-usage intent from the selected package without granting usage', async () => {
    const before = seed('pro-active')
    const billingService = service()
    const intent = createCheckoutIntent({
      billing: before,
      request: {
        accountId: USER.id,
        purpose: 'extra-usage',
        packageId: 'extra-usage-50',
        expectedSubscriptionRevision: before.subscription.revision,
        returnDestination: '/settings/billing',
      },
    })
    writeCheckoutIntent(intent)

    expect(intent).toMatchObject({
      purpose: 'extra-usage',
      extraUsagePackageId: 'extra-usage-50',
      extraUsageQuantity: 50,
      demoQuote: { amountMinor: 900, currency: 'USD' },
    })
    expect(readCheckoutIntent(USER.id)).toEqual(intent)
    expect(readBillingRecord(USER.id)?.usage).toEqual(before.usage)
    expect(readBillingRecord(USER.id)?.transactions).toEqual(before.transactions)
    expect(readBillingRecord(USER.id)?.subscription).toEqual(before.subscription)
    expect(await billingService.listTransactions({ accountId: USER.id })).toEqual(
      before.transactions,
    )

    const selectedPackage = getExtraUsagePackage('extra-usage-50')
    expect(selectedPackage?.quantity).toBe(50)
    clearCheckoutIntent()
    expect(readCheckoutIntent(USER.id)).toBeNull()
  })

  it('rejects ineligible, stale, and invalid checkout intents', () => {
    const free = createFreeBillingRecord(USER.id)
    expect(() =>
      createCheckoutIntent({
        billing: free,
        request: {
          accountId: USER.id,
          purpose: 'extra-usage',
          packageId: 'extra-usage-50',
          expectedSubscriptionRevision: free.subscription.revision,
        },
      }),
    ).toThrow()

    const expired = createBillingFixture(USER.id, 'pro-expired')
    expect(() =>
      createCheckoutIntent({
        billing: expired,
        request: {
          accountId: USER.id,
          purpose: 'extra-usage',
          packageId: 'extra-usage-50',
          expectedSubscriptionRevision: expired.subscription.revision,
        },
      }),
    ).toThrow()

    const active = createBillingFixture(USER.id, 'pro-active')
    expect(() =>
      createCheckoutIntent({
        billing: active,
        request: {
          accountId: USER.id,
          purpose: 'upgrade',
          targetPlanId: 'max',
          billingInterval: 'monthly',
          expectedSubscriptionRevision: active.subscription.revision + 1,
        },
      }),
    ).toThrow()
  })

  it('creates upgrade, subscribe, and renewal intents for the right lifecycle', () => {
    const activePro = createBillingFixture(USER.id, 'pro-active')
    const upgrade = createCheckoutIntent({
      billing: activePro,
      request: {
        accountId: USER.id,
        purpose: 'upgrade',
        targetPlanId: 'max',
        billingInterval: 'monthly',
        expectedSubscriptionRevision: activePro.subscription.revision,
      },
    })
    expect(upgrade).toMatchObject({
      purpose: 'upgrade',
      targetPlanId: 'max',
      billingInterval: 'monthly',
    })

    const free = createFreeBillingRecord(USER.id)
    const subscribe = createCheckoutIntent({
      billing: free,
      request: {
        accountId: USER.id,
        purpose: 'subscribe',
        targetPlanId: 'pro',
        billingInterval: 'yearly',
        expectedSubscriptionRevision: free.subscription.revision,
      },
    })
    expect(subscribe.purpose).toBe('subscribe')
    expect(subscribe.billingInterval).toBe('yearly')

    const expired = createBillingFixture(USER.id, 'pro-expired')
    const renew = createCheckoutIntent({
      billing: expired,
      request: {
        accountId: USER.id,
        purpose: 'renew',
        targetPlanId: 'pro',
        billingInterval: 'yearly',
        expectedSubscriptionRevision: expired.subscription.revision,
      },
    })
    expect(renew.purpose).toBe('renew')
    expect(renew.targetPlanId).toBe('pro')
  })

  it('scopes history to the account and preserves historical amounts through plan changes', async () => {
    const pro = seed('pro-active')
    const other = createFreeBillingRecord(OTHER_USER.id)
    expect(writeBillingRecord(other)).toBe(true)

    const billingService = service()
    const proHistory = await billingService.listTransactions({ accountId: USER.id })
    expect(proHistory).toHaveLength(3)
    expect(proHistory[1]?.amount).toEqual({ amountMinor: 900, currency: 'USD' })
    expect(readBillingRecord(OTHER_USER.id)?.transactions).toEqual([])

    const cancelled = await billingService.cancelSubscription({
      accountId: USER.id,
      expectedRevision: pro.subscription.revision,
    })
    expect(cancelled.transactions).toEqual(proHistory)
    expect(cancelled.transactions[1]?.amount).toEqual({ amountMinor: 900, currency: 'USD' })
  })

  it('keeps history failure independent from subscription retrieval', async () => {
    seed('pro-active')
    const billingService = service({ historyOutcome: 'failure' })
    await expect(billingService.listTransactions({ accountId: USER.id })).rejects.toBeInstanceOf(
      BillingHistoryError,
    )
    const billing = await billingService.getBilling({ accountId: USER.id })
    expect(billing.subscription.status).toBe('active')
  })

  it('does not reset unavailable usage to zero', async () => {
    seed('pro-usage-unavailable')
    const billing = await service().getBilling({ accountId: USER.id })
    expect(billing.usage.status).toBe('unavailable')
    expect(billing.usage.monthlyUsed).toBe(80)
    expect(computeUsageNumbers(billing.usage)).toBeNull()
  })
})

describe('F19 persistence, schema, and account deletion safety', () => {
  it('validates non-sensitive payment metadata only', () => {
    const valid = {
      id: 'pm-1',
      type: 'card',
      brand: 'visa',
      maskedDigits: '4242',
      expiryMonth: 8,
      expiryYear: 2028,
      isDefault: true,
    }
    expect(PaymentMethodSchema.safeParse(valid).success).toBe(true)
    expect(
      PaymentMethodSchema.safeParse({ ...valid, maskedDigits: '4242424242424242' }).success,
    ).toBe(false)
    expect(
      AccountBillingRecordSchema.safeParse(createBillingFixture(USER.id, 'pro-active')).success,
    ).toBe(true)
  })

  it('does not recreate a deleted account or billing record from reads or stale mutations', async () => {
    const before = seed('pro-active')
    signIn()
    const accountService = createMockAccountService()
    await accountService.deleteAccount({ accountId: USER.id, confirmation: 'DELETE' })
    expect(readBillingRecord(USER.id)).toBeNull()

    const billingService = service()
    await expect(billingService.getBilling({ accountId: USER.id })).rejects.toBeTruthy()
    await expect(
      billingService.cancelSubscription({
        accountId: USER.id,
        expectedRevision: before.subscription.revision,
      }),
    ).rejects.toBeTruthy()
    expect(readBillingRecord(USER.id)).toBeNull()
  })

  it('deletes only the intended account billing record', async () => {
    seed('pro-active')
    expect(writeBillingRecord(createFreeBillingRecord(OTHER_USER.id))).toBe(true)
    await createMockAccountService().deleteAccount({
      accountId: USER.id,
      confirmation: 'DELETE',
    })

    expect(readBillingRecord(USER.id)).toBeNull()
    expect(readBillingRecord(OTHER_USER.id)?.accountId).toBe(OTHER_USER.id)
    expect(readBillingRecord(OTHER_USER.id)?.subscription.planId).toBe('free')
  })

  it('keeps the F18 active-subscription deletion notice on the canonical state', () => {
    const fixture = createBillingFixture(USER.id, 'pro-ending')
    expect(writeBillingRecord(fixture)).toBe(true)
    const projection = readAccountSubscription(USER.id)
    expect(hasActivePaidSubscription(projection)).toBe(true)

    expect(
      writeMockAccountSubscription({
        accountId: OTHER_USER.id,
        plan: 'max',
        status: 'active',
        billingPeriod: 'yearly',
        updatedAt: '2026-02-01T00:00:00.000Z',
      }),
    ).toBe(true)
    expect(readAccountSubscription(OTHER_USER.id)).toMatchObject({
      plan: 'max',
      status: 'active',
      billingPeriod: 'yearly',
    })
  })

  it('persists an ordinary reload of the canonical record', () => {
    const before = seed('max-active')
    const raw = window.localStorage.getItem(BILLING_STORAGE_KEY)
    expect(raw).not.toBeNull()
    const envelope = JSON.parse(raw ?? '{}') as { accounts: Record<string, unknown> }
    const parsed = AccountBillingRecordSchema.safeParse(envelope.accounts[USER.id])
    expect(parsed.success).toBe(true)
    expect(readBillingRecord(USER.id)).toEqual(before)
  })
})

describe('F19 pure transition guards', () => {
  it('does not cancel Free or already-ending subscriptions twice', () => {
    const free = createFreeBillingRecord(USER.id)
    expect(cancelSubscriptionAtPeriodEnd(free.subscription)).toBeNull()
    const ending = createBillingFixture(USER.id, 'pro-ending')
    expect(cancelSubscriptionAtPeriodEnd(ending.subscription)).toBeNull()
  })

  it('does not resume without an unexpired period end', () => {
    expect(
      resumeSubscription(
        { ...createBillingFixture(USER.id, 'pro-ending').subscription, periodEnd: null },
        FIXED_NOW,
      ),
    ).toBeNull()
  })

  it('does not mutate usage for an ineligible operation', async () => {
    seed('pro-expired')
    const billingService = service()
    const before = readBillingRecord(USER.id)
    await expect(
      billingService.commitUsage({
        accountId: USER.id,
        operationId: 'op-expired',
        amount: 1,
        expectedUsageRevision: before?.usage.revision ?? 0,
      }),
    ).rejects.toMatchObject({ reason: 'inactive-entitlement' })
    expect(readBillingRecord(USER.id)?.usage).toEqual(before?.usage)
  })
})
