// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  type AnyRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsLayout } from '@/components/layout/settings/settings-layout'
import { ToastProvider } from '@/components/ui/toast'
import { BillingPage } from '@/features/billing/components/billing-page'
import { BillingHistoryPage } from '@/features/billing/components/billing-history-page'
import { CheckoutPage } from '@/features/billing/components/checkout-page'
import { PricingModal } from '@/features/billing/components/pricing-modal'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import {
  BILLING_DEMO_NOW,
  createBillingFixture,
  type BillingFixtureScenario,
} from '@/features/billing/domain/billing-fixtures'
import type { AccountBillingRecord } from '@/features/billing/domain/billing-schema'
import { readCheckoutIntent } from '@/features/billing/domain/checkout-intent'
import { PLAN_SELECTION_STORAGE_KEY } from '@/features/pricing/lib/plan-selection-handoff'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import { createMockBillingService } from '@/services/mock/billing'
import { readBillingRecord, writeBillingRecord } from '@/services/mock/billing-store'
import { useSessionStore } from '@/stores/session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}

const FIXED_NOW = new Date(BILLING_DEMO_NOW)

interface Mounted {
  container: HTMLElement
  router: AnyRouter
  unmount: () => Promise<void>
}

let mounted: Mounted | null = null

function createBillingRouter({
  initialEntry = '/settings/billing',
  billingService = createMockBillingService({ clock: () => FIXED_NOW }),
}: {
  initialEntry?: string
  billingService?: ReturnType<typeof createMockBillingService>
} = {}) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    ),
  })

  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: () => (
      <SettingsLayout>
        <Outlet />
      </SettingsLayout>
    ),
  })

  const billingRoute = createRoute({
    getParentRoute: () => settingsRoute,
    path: '/billing',
    component: () => <BillingPage billingService={billingService} />,
  })

  const pricingModalRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/pricing-modal',
    component: () => (
      <PricingModal open onOpenChange={() => undefined} billingService={billingService} />
    ),
  })

  const checkoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing/checkout',
    component: () => <CheckoutPage billingService={billingService} />,
  })

  const historyRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing/history',
    validateSearch: (search: Record<string, unknown>): { page?: number } =>
      Number.isFinite(Number(search.page)) && Number(search.page) > 0
        ? { page: Math.floor(Number(search.page)) }
        : {},
    component: () => {
      const { page } = historyRoute.useSearch()
      return <BillingHistoryPage page={page ?? 1} billingService={billingService} />
    },
  })

  const paymentRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing/payment-method',
    component: () => <div>Payment method boundary</div>,
  })

  const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/app',
    component: () => (
      <div>
        <p>Project library</p>
        <UsageLimitAction billingService={billingService} />
      </div>
    ),
  })

  const routeTree = rootRoute.addChildren([
    settingsRoute.addChildren([billingRoute]),
    pricingModalRoute,
    checkoutRoute,
    historyRoute,
    paymentRoute,
    appRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function flushUi(rounds = 8) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mount(
  options: {
    initialEntry?: string
    billingService?: ReturnType<typeof createMockBillingService>
  } = {},
): Promise<Mounted> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createBillingRouter(options)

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
    router,
    unmount: async () => {
      await act(async () => root.unmount())
      container.remove()
      mounted = null
    },
  }
  return mounted
}

function findButton(text: string, root: ParentNode = document.body): HTMLButtonElement | null {
  return (
    Array.from(root.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === text,
    ) ?? null
  )
}

async function click(element: Element | null) {
  if (!element) {
    throw new Error('Expected element to click')
  }
  await act(async () => {
    ;(element as HTMLElement).click()
  })
  await flushUi()
}

function seed(scenario: BillingFixtureScenario): AccountBillingRecord {
  const record = createBillingFixture(USER.id, scenario)
  expect(writeBillingRecord(record)).toBe(true)
  return record
}

function dialog(): HTMLElement {
  // A PlanChangeDialog opened from the pricing modal portals after it, so the
  // topmost (last) dialog is the one under interaction.
  const dialogs = document.body.querySelectorAll('[role="dialog"]')
  const element = dialogs[dialogs.length - 1]
  if (!(element instanceof HTMLElement)) {
    throw new Error('Dialog missing')
  }
  return element
}

beforeEach(() => {
  vi.restoreAllMocks()
  useSessionStore.getState().resetForTests()
  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.classList.remove('dark')
  useSessionStore.getState().signInForTests({ ...USER }, { onboardingStatus: 'completed' })
})

afterEach(async () => {
  if (mounted) {
    await mounted.unmount()
  }
  document.body.innerHTML = ''
})

describe('F19 billing page states', () => {
  it('renders the Free plan with a consistent monthly meter and no fabricated payment method', async () => {
    seed('free')
    await mount()

    expect(document.body.textContent).toContain('Plan & billing')
    expect(document.body.textContent).toContain('Free')
    expect(document.body.textContent).toContain('68 / 100 used')
    expect(document.body.textContent).toContain('32 remaining')
    expect(document.body.textContent).toContain('Extra usage available on Pro & Max.')
    expect(document.body.textContent).toContain('No transactions yet.')
    const historySection = document.body.querySelector(
      'section[aria-labelledby="billing-history-heading"]',
    )
    expect(historySection?.querySelector('table thead th')?.textContent).toBe('Date')
    expect(historySection?.querySelector('[data-testid="project-empty-artwork"]')).toBeNull()
    expect(document.body.textContent).not.toContain('Payment method')
    expect(findButton('Upgrade plan')).not.toBeNull()
    expect(findButton('+ Add usage')).toBeNull()

    const meter = document.body.querySelector('[role="progressbar"]')
    expect(meter?.getAttribute('aria-valuenow')).toBe('68')
    expect(meter?.getAttribute('aria-valuemax')).toBe('100')
  })

  it('renders the active Pro plan, distinct usage balances, payment method, and history', async () => {
    seed('pro-active')
    await mount()

    expect(document.body.textContent).toContain('Pro')
    expect(document.body.textContent).toContain('Monthly subscription — Renews Dec 15, 2026')
    expect(document.body.textContent).toContain('80 / 100 used')
    expect(document.body.textContent).toContain('20 remaining')
    expect(document.body.textContent).toContain('0 / 50 used')
    expect(document.body.textContent).toContain('50 remaining — Monthly allowance used first')
    expect(document.body.textContent).toContain('Visa ending in 4242')
    expect(document.body.textContent).toContain('Expires 08/2028')
    expect(document.body.textContent).toContain('Pro — Monthly')
    expect(document.body.textContent).toContain('$9.00')
    expect(findButton('Manage plan')).not.toBeNull()
    expect(findButton('+ Add usage')).not.toBeNull()
    expect(
      document.body.querySelector('a[aria-label="View invoice for Pro — Monthly"]'),
    ).not.toBeNull()
  })

  it('does not expose invoice links for pending or failed transactions', async () => {
    const record = createBillingFixture(USER.id, 'pro-active')
    record.transactions = [
      {
        id: 'tx-pending',
        occurredAt: '2026-11-20T00:00:00.000Z',
        description: 'Pro — Monthly',
        kind: 'subscription-renewal',
        amount: null,
        status: 'pending',
        invoiceId: null,
        invoiceAvailable: false,
      },
      {
        id: 'tx-failed',
        occurredAt: '2026-11-19T00:00:00.000Z',
        description: 'Pro — Monthly',
        kind: 'payment-failure',
        amount: null,
        status: 'failed',
        invoiceId: null,
        invoiceAvailable: false,
      },
    ]
    expect(writeBillingRecord(record)).toBe(true)
    await mount()

    expect(document.body.textContent).toContain('Pending')
    expect(document.body.textContent).toContain('Failed')
    expect(document.body.querySelector('a[aria-label^="View invoice"]')).toBeNull()
  })

  it('renders ending and expired lifecycle states with distinct actions', async () => {
    seed('pro-ending')
    await mount()
    expect(document.body.textContent).toContain("Ends on Dec 15, 2026 — Won't renew")
    expect(findButton('Resume subscription')).not.toBeNull()

    await mounted?.unmount()
    seed('pro-expired')
    await mount()
    expect(document.body.textContent).toContain('Pro (Expired)')
    expect(document.body.textContent).toContain(
      'Expired on Nov 15, 2026 — Paid entitlements inactive',
    )
    expect(document.body.textContent).toContain(
      'Renew your subscription to restore monthly AI allowance.',
    )
    expect(findButton('Renew plan')).not.toBeNull()
    expect(document.body.textContent).not.toContain('Payment method')
    expect(document.body.querySelectorAll('[role="progressbar"]')).toHaveLength(0)
  })

  it('shows 100% for exhausted monthly usage and preserves manual availability copy', async () => {
    seed('pro-all-exhausted')
    await mount()

    expect(document.body.textContent).toContain('100%')
    expect(document.body.textContent).toContain('Available AI usage: 0 remaining.')
    expect(document.body.textContent).toContain(
      'Add extra usage or wait until your monthly allowance resets.',
    )
    const meters = Array.from(document.body.querySelectorAll('[role="progressbar"]'))
    expect(meters).toHaveLength(2)
    expect(meters[0]?.getAttribute('aria-valuenow')).toBe('100')
    expect(meters[1]?.getAttribute('aria-valuenow')).toBe('50')
  })

  it('does not turn unavailable usage into a zero balance', async () => {
    seed('pro-usage-unavailable')
    await mount()

    expect(document.body.textContent).toContain("Couldn't load usage.")
    expect(document.body.textContent).toContain('Try again')
    expect(document.body.textContent).not.toContain('0 remaining')
    expect(document.body.textContent).toContain('Pro')
  })
})

describe('F19 billing recovery and mutation feedback', () => {
  it('preserves the Settings shell while loading billing', async () => {
    const pendingService = createMockBillingService({
      clock: () => FIXED_NOW,
      delayMs: 60_000,
    })
    await mount({ billingService: pendingService })

    expect(document.body.querySelector('[aria-label="Specenter"]')).not.toBeNull()
    expect(document.body.textContent).toContain('Plan & billing')
    expect(document.body.textContent).toContain('Loading billing details.')
  })

  it('shows retrieval failure without converting it into a Free plan', async () => {
    const failing = createMockBillingService({
      clock: () => FIXED_NOW,
      readOutcome: 'failure',
    })
    await mount({ billingService: failing })

    expect(document.body.textContent).toContain("Couldn't load billing details.")
    expect(document.body.textContent).toContain(
      'Check your connection and try loading your subscription again.',
    )
    expect(document.body.textContent).not.toContain('Current plan')
  })

  it('keeps valid billing sections when only history retrieval fails', async () => {
    seed('pro-active')
    const failingHistory = createMockBillingService({
      clock: () => FIXED_NOW,
      historyOutcome: 'failure',
    })
    await mount({ billingService: failingHistory })

    expect(document.body.textContent).toContain('Pro')
    expect(document.body.textContent).toContain("Couldn't load billing history.")
    expect(document.body.textContent).toContain(
      'Your current subscription remains active. Try loading transactions again.',
    )
    expect(document.body.textContent).toContain('Visa ending in 4242')
  })

  it('reports cancellation failure while preserving the active subscription', async () => {
    seed('pro-active')
    const failing = createMockBillingService({
      clock: () => FIXED_NOW,
      mutationOutcome: 'failure',
    })
    await mount({ billingService: failing })

    await click(findButton('Manage plan'))
    const cancelItem = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.includes('Cancel subscription'),
    )
    await click(cancelItem ?? null)
    expect(dialog().textContent).toContain('Cancel your subscription?')
    expect(dialog().textContent).toContain('Your plan will remain active until Dec 15, 2026.')

    await click(findButton('Cancel subscription', dialog()))
    expect(dialog().textContent).toContain("Couldn't update subscription.")
    expect(readBillingRecord(USER.id)?.subscription.status).toBe('active')
  })
})

describe('F19 subscription actions and dialogs', () => {
  it('schedules cancellation only after confirmation and then offers resume', async () => {
    seed('pro-active')
    await mount()

    await click(findButton('Manage plan'))
    const cancelItem = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.includes('Cancel subscription'),
    )
    await click(cancelItem ?? null)
    await click(findButton('Keep subscription', dialog()))
    expect(readBillingRecord(USER.id)?.subscription.status).toBe('active')

    await click(findButton('Manage plan'))
    const cancelAgain = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.includes('Cancel subscription'),
    )
    await click(cancelAgain ?? null)
    await click(findButton('Cancel subscription', dialog()))

    expect(readBillingRecord(USER.id)?.subscription.status).toBe('ending')
    expect(document.body.textContent).toContain("Ends on Dec 15, 2026 — Won't renew")
    expect(findButton('Resume subscription')).not.toBeNull()
  })

  it('resumes an ending subscription without charging or changing history', async () => {
    const before = seed('pro-ending')
    await mount()
    const historyLength = before.transactions.length

    await click(findButton('Resume subscription'))

    expect(readBillingRecord(USER.id)?.subscription.status).toBe('active')
    expect(readBillingRecord(USER.id)?.transactions).toHaveLength(historyLength)
    expect(document.body.textContent).toContain('Subscription resumed')
  })

  it('creates a renewal checkout intent from an expired plan without activating it', async () => {
    seed('pro-expired')
    await mount()

    await click(findButton('Renew plan'))

    expect(mounted?.router.state.location.pathname).toBe('/settings/billing/checkout')
    expect(readCheckoutIntent(USER.id)?.purpose).toBe('renew')
    expect(readBillingRecord(USER.id)?.subscription.status).toBe('expired')
  })
})

describe('F19 extra usage and plan changes', () => {
  it('updates the package total and hands off a validated extra-usage intent', async () => {
    const before = seed('pro-active')
    await mount()

    await click(findButton('+ Add usage'))
    expect(dialog().textContent).toContain('Add extra usage')
    expect(dialog().textContent).toContain('$16.00')
    const radios = Array.from(dialog().querySelectorAll('[role="radio"]'))
    expect(radios).toHaveLength(3)

    await click(radios[0] ?? null)
    expect(dialog().textContent).toContain('$9.00')

    await click(findButton('Continue to payment', dialog()))

    expect(mounted?.router.state.location.pathname).toBe('/settings/billing/checkout')
    const intent = readCheckoutIntent(USER.id)
    expect(intent?.extraUsagePackageId).toBe('extra-usage-50')
    expect(intent?.extraUsageQuantity).toBe(50)
    expect(readBillingRecord(USER.id)?.usage).toEqual(before.usage)
    expect(readBillingRecord(USER.id)?.transactions).toEqual(before.transactions)
  })

  it('shows the approved shared prices in the pricing modal for both billing cycles', async () => {
    seed('free')
    await mount({ initialEntry: '/pricing-modal' })

    let body = document.body.textContent ?? ''
    expect(body).toContain('$0')
    expect(body).toContain('forever')
    expect(body).toContain('$5')
    expect(body).toContain('$10')
    expect(body).toContain('Starter')
    const starterCard = Array.from(document.body.querySelectorAll('article')).find((card) =>
      card.textContent?.startsWith('Starter'),
    )
    expect(starterCard).toBeDefined()
    expect(findButton('Upgrade', starterCard ?? undefined)).not.toBeNull()
    expect(body).not.toContain('price at checkout')

    await mounted?.unmount()
    window.sessionStorage.setItem(
      PLAN_SELECTION_STORAGE_KEY,
      JSON.stringify({
        planId: 'pro',
        billingPeriod: 'yearly',
        source: 'pricing-cards',
        selectedAt: new Date().toISOString(),
      }),
    )
    await mount({ initialEntry: '/pricing-modal' })

    body = document.body.textContent ?? ''
    expect(body).toContain('$4.17')
    expect(body).toContain('Billed $50 yearly')
    expect(body).toContain('Yearly billing is charged once for twelve months of access')
  })

  it('derives pricing-modal actions and creates an upgrade intent', async () => {
    seed('pro-active')
    await mount({ initialEntry: '/pricing-modal' })

    expect(document.body.textContent).toContain('Choose your plan')
    const maxCard = Array.from(document.body.querySelectorAll('article')).find((card) =>
      card.textContent?.includes('Max'),
    )
    expect(maxCard).toBeDefined()
    await click(findButton('Upgrade', maxCard ?? undefined))
    expect(dialog().textContent).toContain('Pro → Max')
    await click(findButton('Continue to checkout', dialog()))

    expect(mounted?.router.state.location.pathname).toBe('/settings/billing/checkout')
    expect(readCheckoutIntent(USER.id)).toMatchObject({
      purpose: 'upgrade',
      targetPlanId: 'max',
    })
  })

  it('schedules a downgrade while keeping the current effective plan', async () => {
    seed('max-active')
    await mount({ initialEntry: '/pricing-modal' })

    const proCard = Array.from(document.body.querySelectorAll('article')).find((card) =>
      card.textContent?.startsWith('Pro'),
    )
    await click(findButton('Downgrade', proCard ?? undefined))
    expect(dialog().textContent).toContain('Max → Pro')
    await click(findButton('Confirm downgrade', dialog()))

    const record = readBillingRecord(USER.id)
    expect(record?.subscription.planId).toBe('max')
    expect(record?.subscription.status).toBe('active')
    expect(record?.subscription.scheduledPlanId).toBe('pro')
    expect(document.body.textContent).toContain('Scheduled')
  })

  it('subscribes a Free account through an upgrade intent', async () => {
    seed('free')
    await mount({ initialEntry: '/pricing-modal' })

    const proCard = Array.from(document.body.querySelectorAll('article')).find((card) =>
      card.textContent?.startsWith('Pro'),
    )
    expect(findButton('Current plan', document.body)).not.toBeNull()
    await click(findButton('Upgrade', proCard ?? undefined))
    expect(dialog().textContent).toContain('Free → Pro')
    await click(findButton('Continue to checkout', dialog()))

    expect(readCheckoutIntent(USER.id)).toMatchObject({
      purpose: 'subscribe',
      targetPlanId: 'pro',
    })
    expect(readBillingRecord(USER.id)?.subscription.status).toBe('free')
  })

  it('preserves the selected extra-usage package across appearance switching', async () => {
    seed('pro-active')
    await mount()
    await click(findButton('+ Add usage'))
    const radios = Array.from(dialog().querySelectorAll('[role="radio"]'))
    await click(radios[0] ?? null)

    await act(async () => {
      window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark' }),
      )
    })
    await flushUi()

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(dialog().textContent).toContain('$9.00')
    expect(dialog().querySelectorAll('[role="radio"]')[0]?.getAttribute('aria-checked')).toBe(
      'true',
    )
  })
})

describe('F19 contextual usage limit integration', () => {
  it('opens the shared usage dialog from an insufficient-usage boundary and preserves return context', async () => {
    seed('pro-active')
    await mount({ initialEntry: '/app' })

    await click(findButton('View usage options'))
    expect(dialog().textContent).toContain("You've reached your usage limit")
    expect(dialog().textContent).toContain(
      'Add extra usage or wait until your monthly allowance resets on Dec 15, 2026.',
    )
    await click(findButton('Add usage', dialog()))

    expect(mounted?.router.state.location.pathname).toBe('/settings/billing')
    expect(mounted?.router.state.location.search).toMatchObject({ returnTo: '/app' })
    expect(readBillingRecord(USER.id)?.usage.status).toBe('available')
  })
})
