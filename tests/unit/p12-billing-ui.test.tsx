// @vitest-environment jsdom
/**
 * P12 billing presentation: canonical projection precedence, honest
 * unconfigured-usage presentation, account isolation and Snap loading.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { BillingPage } from '@/features/billing/components/billing-page'
import { createFreeBillingRecord } from '@/features/billing/domain/billing-fixtures'
import type { AccountBillingRecord } from '@/features/billing/domain/billing-schema'
import {
  loadSnapScript,
  resetSnapScriptStateForTests,
  SnapScriptError,
} from '@/features/billing/lib/snap-checkout'
import type { BillingSummary } from '@/schemas/billing'
import { toAccountBillingRecord } from '@/services/billing-client'
import { createMockBillingService } from '@/services/mock/billing'
import { BILLING_STORAGE_KEY, writeBillingRecord } from '@/services/mock/billing-store'
import { useSessionStore } from '@/stores/session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const USER = {
  id: 'mock-user-p12-01',
  displayName: 'Rina Sari',
  email: 'rina@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-p12-01',
  providerUsername: null,
}

const FIXED_NOW = new Date('2026-11-30T12:00:00.000Z')

const SUMMARY: BillingSummary = {
  subscription: {
    planId: 'free',
    effectivePlanId: 'free',
    status: 'free',
    billingInterval: null,
    periodStart: null,
    periodEnd: null,
    cancelAtPeriodEnd: false,
    scheduledPlanId: null,
    revision: 0,
    paidEntitlementActive: false,
  },
  usage: {
    status: 'unconfigured',
    periodStart: '2026-11-01T00:00:00.000Z',
    periodEnd: '2026-12-01T00:00:00.000Z',
    allowance: null,
    consumed: 0,
    reserved: 0,
    remaining: null,
    policyVersion: null,
  },
  providerUsage: {
    recordCount: 3,
    inputTokens: 120,
    outputTokens: 80,
    totalTokens: 200,
    reportedRecords: 2,
    missingRecords: 1,
    unknownRecords: 0,
  },
  paymentHistory: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      planId: 'pro',
      billingInterval: 'monthly',
      purpose: 'subscribe',
      amount: 20000,
      currency: 'IDR',
      status: 'paid',
      activationStatus: 'applied',
      providerOrderId: 'spc-history-1',
      createdAt: '2026-11-01T00:00:00.000Z',
      paidAt: '2026-11-01T00:05:00.000Z',
    },
  ],
  checkout: {
    available: true,
    currency: 'IDR',
    clientKey: 'public-client-key',
    isProduction: false,
    plans: {
      free: { monthly: false, yearly: false },
      starter: { monthly: false, yearly: false },
      pro: { monthly: true, yearly: false },
      max: { monthly: false, yearly: false },
    },
  },
  commercialPolicy: 'unconfigured',
  renewalPolicy: 'manual',
  generatedAt: '2026-11-30T12:00:00.000Z',
}

interface Mounted {
  container: HTMLElement
  unmount: () => Promise<void>
}

let mounted: Mounted | null = null

async function flushUi(rounds = 6) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mountBilling(): Promise<Mounted> {
  const billingService = createMockBillingService({ clock: () => FIXED_NOW })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const rootRoute = createRootRoute({
    component: () => (
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    ),
  })
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <BillingPage billingService={billingService} />,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await act(async () => {
    await router.load()
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })
  await flushUi()
  mounted = {
    container,
    unmount: async () => {
      await act(async () => root.unmount())
      container.remove()
      mounted = null
    },
  }
  return mounted
}

beforeEach(() => {
  vi.restoreAllMocks()
  useSessionStore.getState().resetForTests()
  window.localStorage.clear()
  window.sessionStorage.clear()
  useSessionStore.getState().signInForTests({ ...USER }, { onboardingStatus: 'completed' })
  resetSnapScriptStateForTests()
})

afterEach(async () => {
  if (mounted) await mounted.unmount()
  document.body.innerHTML = ''
})

describe('P12 canonical billing projection', () => {
  it('projects canonical server summary into the presentation model', () => {
    const record = toAccountBillingRecord(SUMMARY, USER.id)
    expect(record.accountId).toBe(USER.id)
    expect(record.subscription.planId).toBe('free')
    expect(record.usage.status).toBe('unconfigured')
    expect(record.paymentMethod).toBeNull()
    expect(record.extraUsagePurchasing).toBe('unavailable')
    expect(record.transactions[0]?.status).toBe('paid')
    expect(record.payments[0]?.simulated).toBe(false)
    expect(record.payments[0]?.fulfillmentStatus).toBe('applied')
    expect(record.invoices).toEqual([])
  })

  it('never lets a legacy prototype subscription override canonical data', () => {
    const legacy: AccountBillingRecord = {
      ...createFreeBillingRecord(USER.id),
      subscription: {
        ...createFreeBillingRecord(USER.id).subscription,
        planId: 'max',
        status: 'active',
        periodStart: '2026-11-01T00:00:00.000Z',
        periodEnd: '2026-12-01T00:00:00.000Z',
      },
    }
    expect(writeBillingRecord(legacy)).toBe(true)
    expect(window.localStorage.getItem(BILLING_STORAGE_KEY)).toContain('max')

    const canonical = toAccountBillingRecord(SUMMARY, USER.id)
    expect(canonical.subscription.planId).toBe('free')
    expect(canonical.subscription.status).toBe('free')
  })
})

describe('P12 billing UI states', () => {
  it('renders an unconfigured usage policy honestly instead of zero or unlimited', async () => {
    const record = createFreeBillingRecord(USER.id, FIXED_NOW.toISOString())
    record.usage = { ...record.usage, status: 'unconfigured' }
    writeBillingRecord(record)
    await mountBilling()

    expect(document.body.textContent).toContain('AI usage is not configured yet.')
    expect(document.body.textContent).toContain('not unlimited usage')
    expect(document.body.textContent).not.toContain('0 remaining')
    expect(document.body.querySelectorAll('[role="progressbar"]')).toHaveLength(0)
  })

  it('reads each account record independently', async () => {
    const other = { ...USER, id: 'mock-user-p12-02', email: 'other@example.com' }
    const paid: AccountBillingRecord = {
      ...createFreeBillingRecord(USER.id),
      subscription: {
        ...createFreeBillingRecord(USER.id).subscription,
        planId: 'pro',
        status: 'active',
        periodStart: '2026-11-15T00:00:00.000Z',
        periodEnd: '2026-12-15T00:00:00.000Z',
      },
    }
    writeBillingRecord(paid)
    writeBillingRecord(createFreeBillingRecord(other.id))

    await mountBilling()
    expect(document.body.textContent).toContain('Pro')

    await mounted?.unmount()
    useSessionStore.getState().signInForTests({ ...other }, { onboardingStatus: 'completed' })
    await mountBilling()
    expect(document.body.textContent).toContain('Free')
    expect(document.body.textContent).not.toContain('Renews Dec 15, 2026')
  })
})

describe('P12 Snap checkout script', () => {
  it('loads the sandbox script once and reuses it', async () => {
    const first = loadSnapScript({ clientKey: 'client-key', isProduction: false })
    const scripts = document.querySelectorAll<HTMLScriptElement>('script[data-snap-checkout]')
    expect(scripts).toHaveLength(1)
    expect(scripts[0]?.src).toBe('https://app.sandbox.midtrans.com/snap/snap.js')
    expect(scripts[0]?.getAttribute('data-client-key')).toBe('client-key')

    const second = loadSnapScript({ clientKey: 'client-key', isProduction: false })
    expect(document.querySelectorAll('script[data-snap-checkout]')).toHaveLength(1)

    scripts[0]?.dispatchEvent(new Event('load'))
    await expect(first).resolves.toBeUndefined()
    await expect(second).resolves.toBeUndefined()
  })

  it('reports a script-loading failure honestly', async () => {
    const loading = loadSnapScript({ clientKey: 'client-key', isProduction: true })
    const script = document.querySelector<HTMLScriptElement>('script[data-snap-checkout]')
    expect(script?.src).toBe('https://app.midtrans.com/snap/snap.js')
    script?.dispatchEvent(new Event('error'))
    await expect(loading).rejects.toBeInstanceOf(SnapScriptError)
  })
})
