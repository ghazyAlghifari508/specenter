// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  useRouterState,
  type AnyRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { BillingHistoryPage } from '@/features/billing/components/billing-history-page'
import { BillingPage } from '@/features/billing/components/billing-page'
import { CheckoutPage } from '@/features/billing/components/checkout-page'
import { InvoicePage } from '@/features/billing/components/invoice-page'
import { PaymentPage } from '@/features/billing/components/payment-page'
import {
  BILLING_DEMO_NOW,
  createBillingFixture,
  type BillingFixtureScenario,
} from '@/features/billing/domain/billing-fixtures'
import {
  createCheckoutIntent,
  writeCheckoutIntent,
  type CheckoutIntent,
} from '@/features/billing/domain/checkout-intent'
import type { AccountBillingRecord } from '@/features/billing/domain/billing-schema'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import { createMockBillingService } from '@/services/mock/billing'
import { readBillingRecord, writeBillingRecord } from '@/services/mock/billing-store'
import { useMockSessionStore } from '@/stores/mock-session'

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
type BillingService = ReturnType<typeof createMockBillingService>

interface Mounted {
  container: HTMLElement
  router: AnyRouter
  unmount: () => Promise<void>
}

let mounted: Mounted | null = null

function useTrailingSegment(): string {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  return pathname.split('/').filter(Boolean).pop() ?? ''
}

function buildRouter({
  initialEntry = '/settings/billing',
  billingService = createMockBillingService({ clock: () => FIXED_NOW }),
}: {
  initialEntry?: string
  billingService?: BillingService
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

  const billingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing',
    component: () => <BillingPage billingService={billingService} />,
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
    path: '/settings/billing/payments/$paymentId',
    component: () => (
      <PaymentPage paymentId={useTrailingSegment()} billingService={billingService} />
    ),
  })
  const invoiceRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing/invoices/$invoiceId',
    component: () => (
      <InvoicePage invoiceId={useTrailingSegment()} billingService={billingService} />
    ),
  })
  const plansRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing/plans',
    component: () => <div>Plan selection</div>,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([
      billingRoute,
      checkoutRoute,
      historyRoute,
      paymentRoute,
      invoiceRoute,
      plansRoute,
    ]),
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

async function mount(options: { initialEntry?: string; billingService?: BillingService } = {}) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = buildRouter(options)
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
function findLink(text: string): HTMLAnchorElement | null {
  return (
    Array.from(document.body.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === text,
    ) ?? null
  )
}
async function click(element: Element | null) {
  if (!element) throw new Error('Expected element to click')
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
function intentFor(
  billing: AccountBillingRecord,
  request: Parameters<typeof createCheckoutIntent>[0]['request'],
): CheckoutIntent {
  return createCheckoutIntent({ billing, request })
}
function proMonthlyIntent(billing: AccountBillingRecord): CheckoutIntent {
  return intentFor(billing, {
    accountId: USER.id,
    purpose: 'subscribe',
    targetPlanId: 'pro',
    billingInterval: 'monthly',
    expectedSubscriptionRevision: billing.subscription.revision,
  })
}
function extraUsageIntent(billing: AccountBillingRecord): CheckoutIntent {
  return intentFor(billing, {
    accountId: USER.id,
    purpose: 'extra-usage',
    packageId: 'extra-usage-100',
    expectedSubscriptionRevision: billing.subscription.revision,
  })
}

beforeEach(() => {
  vi.restoreAllMocks()
  useMockSessionStore.getState().resetForTests(true)
  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.classList.remove(THEME_STORAGE_KEY)
  useMockSessionStore.getState().signInMock({ ...USER }, { onboardingStatus: 'completed' })
})

afterEach(async () => {
  if (mounted) await mounted.unmount()
  document.body.innerHTML = ''
})

describe('F20 simulated checkout lifecycle', () => {
  it('runs subscription checkout through pending payment, confirmation, activation, and invoice creation', async () => {
    const free = seed('free')
    writeCheckoutIntent(proMonthlyIntent(free))
    const { router } = await mount({ initialEntry: '/settings/billing/checkout' })

    expect(document.body.textContent).toContain('Order summary')
    expect(document.body.textContent).toContain('Hosted checkout')
    expect(document.body.textContent).toContain('$5.00')
    expect(document.body.querySelectorAll('input').length).toBe(0)
    expect(document.body.textContent).not.toContain('Card number')
    expect(readBillingRecord(USER.id)?.payments).toHaveLength(0)

    await click(findButton('Subscribe'))
    expect(router.state.location.pathname.startsWith('/settings/billing/payments/')).toBe(true)
    expect(document.body.textContent).toContain('Payment pending')
    expect(document.body.textContent).toContain('Your subscription will activate once confirmed')
    const topbarBack = document.body.querySelector('a[aria-label="Back to projects"]')
    expect(topbarBack?.getAttribute('href')).toBe('/app')
    expect(findLink('Back to billing')).not.toBeNull()

    await click(findButton('Check payment status'))
    expect(document.body.textContent).toContain('Your plan is active')
    expect(document.activeElement?.textContent).toBe('Your plan is active')
    expect(document.body.textContent).toContain('Simulated payment. No real charge was made.')
    expect(findLink('View invoice')).not.toBeNull()

    const record = readBillingRecord(USER.id)!
    expect(record.subscription.planId).toBe('pro')
    expect(record.subscription.status).toBe('active')
    expect(record.usage.monthlyUsed).toBe(0)
    expect(record.invoices).toHaveLength(1)
    expect(record.payments[0]?.fulfillmentStatus).toBe('applied')
    expect(record.transactions[0]?.status).toBe('paid')
  })

  it('adds extra usage without changing the active subscription', async () => {
    const pro = seed('pro-active')
    writeCheckoutIntent(extraUsageIntent(pro))
    const { router } = await mount({ initialEntry: '/settings/billing/checkout' })

    expect(document.body.textContent).toContain('One-time purchase')
    expect(document.body.textContent).toContain('$16.00')
    await click(findButton('Complete purchase'))
    expect(router.state.location.pathname.startsWith('/settings/billing/payments/')).toBe(true)
    expect(document.body.textContent).toContain('Your extra usage will be added once confirmed.')
    await click(findButton('Check payment status'))
    expect(document.body.textContent).toContain('Extra usage added')

    const after = readBillingRecord(USER.id)!
    expect(after.usage.extraGranted).toBe(pro.usage.extraGranted + 100)
    expect(after.usage.monthlyUsed).toBe(pro.usage.monthlyUsed)
    expect(after.subscription).toEqual(pro.subscription)
  })

  it('keeps the failed payment recoverable and retries a fresh simulated attempt', async () => {
    const free = seed('free')
    writeCheckoutIntent(proMonthlyIntent(free))
    const billingService = createMockBillingService({
      clock: () => FIXED_NOW,
      paymentOutcome: 'failed',
    })
    const { router } = await mount({ initialEntry: '/settings/billing/checkout', billingService })

    await click(findButton('Subscribe'))
    expect(document.body.textContent).toContain('Payment pending')
    await click(findButton('Check payment status'))
    expect(document.body.textContent).toContain('Payment unsuccessful')
    expect(document.body.textContent).toContain('Your selected plan has been preserved.')
    expect(findButton('Try again')).not.toBeNull()

    await click(findButton('Try again'))
    const record = readBillingRecord(USER.id)!
    expect(record.payments).toHaveLength(2)
    expect(record.transactions).toHaveLength(2)
    expect(new Set(record.transactions.map((item) => item.id)).size).toBe(2)
    expect(new Set(record.transactions.map((item) => item.paymentId)).size).toBe(2)
    expect(router.state.location.pathname).toBe(
      `/settings/billing/payments/${record.payments[1]!.id}`,
    )
    expect(document.body.textContent).toContain('Payment pending')
  })

  it('shows an expired payment session with a fresh payment action', async () => {
    const free = seed('free')
    writeCheckoutIntent(proMonthlyIntent(free))
    const billingService = createMockBillingService({
      clock: () => FIXED_NOW,
      paymentOutcome: 'expired',
    })
    await mount({ initialEntry: '/settings/billing/checkout', billingService })
    await click(findButton('Subscribe'))
    await click(findButton('Check payment status'))
    expect(document.body.textContent).toContain('Payment expired')
    expect(document.body.textContent).toContain('Start a new payment request')
    expect(findButton('Try again')).not.toBeNull()
    expect(readBillingRecord(USER.id)?.subscription.planId).toBe('free')
  })

  it('keeps a confirmed payment when activation persistence fails and reports activation separately', async () => {
    const free = seed('free')
    writeCheckoutIntent(proMonthlyIntent(free))
    const billingService = createMockBillingService({
      clock: () => FIXED_NOW,
      fulfillmentOutcome: 'failure',
    })
    await mount({ initialEntry: '/settings/billing/checkout', billingService })
    await click(findButton('Subscribe'))
    await click(findButton('Check payment status'))

    expect(document.body.textContent).toContain('Activating your subscription')
    expect(document.body.textContent).toContain(
      'Payment was confirmed, but activation could not be completed. Your payment record is preserved.',
    )
    expect(document.body.textContent).not.toContain('Couldn’t check payment status')

    const record = readBillingRecord(USER.id)!
    expect(record.payments).toHaveLength(1)
    expect(record.payments[0]?.status).toBe('confirmed')
    expect(record.payments[0]?.fulfillmentStatus).toBe('pending')
    expect(record.subscription.planId).toBe('free')
    expect(record.invoices).toHaveLength(1)
  })

  it('restores a confirmed unfulfilled payment after remount and applies it once', async () => {
    const free = seed('free')
    writeCheckoutIntent(proMonthlyIntent(free))
    const failingService = createMockBillingService({
      clock: () => FIXED_NOW,
      fulfillmentOutcome: 'failure',
    })
    const first = await mount({
      initialEntry: '/settings/billing/checkout',
      billingService: failingService,
    })
    await click(findButton('Subscribe'))
    await click(findButton('Check payment status'))
    const paymentId = readBillingRecord(USER.id)!.payments[0]!.id
    await first.unmount()

    await mount({
      initialEntry: `/settings/billing/payments/${paymentId}`,
      billingService: createMockBillingService({ clock: () => FIXED_NOW }),
    })
    expect(document.body.textContent).toContain('Activating your subscription')
    await click(findButton('Check status'))
    expect(document.body.textContent).toContain('Your plan is active')
    const record = readBillingRecord(USER.id)!
    expect(record.payments).toHaveLength(1)
    expect(record.payments[0]?.fulfillmentStatus).toBe('applied')
    expect(record.subscription.planId).toBe('pro')
  })

  it('prices a Max yearly checkout from the shared plan catalog without activating it', async () => {
    const pro = seed('pro-active')
    writeCheckoutIntent(
      intentFor(pro, {
        accountId: USER.id,
        purpose: 'upgrade',
        targetPlanId: 'max',
        billingInterval: 'yearly',
        expectedSubscriptionRevision: pro.subscription.revision,
      }),
    )
    await mount({ initialEntry: '/settings/billing/checkout' })
    expect(document.body.textContent).toContain('Max plan (Yearly)')
    expect(document.body.textContent).toContain('Yearly subscription')
    expect(document.body.textContent).toContain('$100.00')
    expect(findButton('Confirm upgrade')).not.toBeNull()
    expect(readBillingRecord(USER.id)?.subscription.planId).toBe('pro')
  })

  it('does not submit or fail a payment merely by opening or leaving its page', async () => {
    const free = seed('free')
    const billingService = createMockBillingService({ clock: () => FIXED_NOW })
    const created = await billingService.createCheckoutPayment({
      accountId: USER.id,
      intent: proMonthlyIntent(free),
    })
    const { router } = await mount({
      initialEntry: `/settings/billing/payments/${created.payment.id}`,
      billingService,
    })
    expect(document.body.textContent).toContain('Payment pending')
    expect(readBillingRecord(USER.id)?.payments[0]?.status).toBe('pending')

    await click(findLink('Back to billing'))
    expect(router.state.location.pathname).toBe('/settings/billing')
    expect(readBillingRecord(USER.id)?.payments[0]?.status).toBe('pending')
  })

  it('does not expose another account invoice by identifier', async () => {
    const free = seed('free')
    const billingService = createMockBillingService({ clock: () => FIXED_NOW })
    const created = await billingService.createCheckoutPayment({
      accountId: USER.id,
      intent: proMonthlyIntent(free),
    })
    const confirmed = await billingService.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    const invoiceId = confirmed.invoices[0]!.id

    useMockSessionStore.getState().signInMock(
      {
        id: 'mock-user-github-01',
        displayName: 'Alex Rivera',
        email: 'alex.rivera@example.com',
        provider: 'github',
        avatar: null,
        providerAccountId: 'github-mock-user-github-01',
        providerUsername: 'alex.rivera',
      },
      { onboardingStatus: 'completed' },
    )
    await mount({ initialEntry: `/settings/billing/invoices/${invoiceId}`, billingService })
    expect(document.body.textContent).toContain('Invoice unavailable')
    expect(readBillingRecord(USER.id)?.invoices).toHaveLength(1)
  })

  it('shows no checkout in progress without an intent', async () => {
    seed('free')
    await mount({ initialEntry: '/settings/billing/checkout' })
    expect(document.body.textContent).toContain('No checkout in progress.')
  })
})

describe('F20 invoice and history surfaces', () => {
  async function fulfilledInvoiceEntry() {
    const free = seed('free')
    writeCheckoutIntent(proMonthlyIntent(free))
    const { router } = await mount({ initialEntry: '/settings/billing/checkout' })
    await click(findButton('Subscribe'))
    await click(findButton('Check payment status'))
    const record = readBillingRecord(USER.id)!
    return { router, invoiceId: record.invoices[0]!.id }
  }

  it('renders invoice details and downloads a demo HTML document', async () => {
    const { router, invoiceId } = await fulfilledInvoiceEntry()
    await click(findLink('View invoice'))
    expect(router.state.location.pathname).toBe(`/settings/billing/invoices/${invoiceId}`)

    const createObjectURL = vi.fn((_blob: Blob) => 'blob:specenter-demo')
    const revokeObjectURL = vi.fn((_url: string) => undefined)
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(document.body.textContent).toContain('Demo invoice — no real payment')
    expect(document.body.textContent).toContain('$5.00')
    expect(document.body.textContent).toContain('Jordan Lee')

    await click(findButton('Download invoice'))
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = createObjectURL.mock.calls[0]![0]
    expect(blob.type).toBe('text/html;charset=utf-8')
    expect(anchorClick).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:specenter-demo')
  })

  it('paginates history five rows at a time and links transactions to payment and invoice', async () => {
    const record = seed('pro-active')
    const transactions = Array.from({ length: 12 }, (_, index) => ({
      id: `tx-page-${index}`,
      occurredAt: new Date(Date.UTC(2026, 0, 12 - index)).toISOString(),
      description: index === 0 ? 'Pro — Monthly' : `Transaction ${index}`,
      kind: 'subscription-renewal' as const,
      amount: index === 0 ? { amountMinor: 1900, currency: 'USD' as const } : null,
      status: 'paid' as const,
      invoiceId: index === 0 ? 'inv-page-1' : null,
      invoiceAvailable: index === 0,
      paymentId: index === 0 ? 'payment-page-1' : null,
    }))
    expect(writeBillingRecord({ ...record, transactions })).toBe(true)
    const { router } = await mount({ initialEntry: '/settings/billing/history' })

    expect(document.body.textContent).toContain('Showing 1–5 of 12 transactions')
    expect(findLink('View invoice')).not.toBeNull()
    expect(findLink('Activation')).toBeNull()

    await click(findButton('Next'))
    expect(router.state.location.search).toEqual({ page: 2 })
    expect(document.body.textContent).toContain('Showing 6–10 of 12 transactions')

    await click(findButton('Next'))
    expect(document.body.textContent).toContain('Showing 11–12 of 12 transactions')
    expect(findButton('Next')?.disabled).toBe(true)
    expect(findButton('Previous')?.disabled).toBe(false)
  })

  it('distinguishes an empty history page from a retrieval failure', async () => {
    seed('free')
    await mount({ initialEntry: '/settings/billing/history' })
    expect(document.body.textContent).toContain('No transactions yet.')
    expect(document.body.textContent).not.toContain("Couldn't load billing history.")

    await mounted?.unmount()
    seed('pro-active')
    const failing = createMockBillingService({
      clock: () => FIXED_NOW,
      historyOutcome: 'failure',
    })
    await mount({ initialEntry: '/settings/billing/history', billingService: failing })
    expect(document.body.textContent).toContain("Couldn't load billing history.")
    expect(document.body.textContent).toContain('Your current subscription remains active.')
    expect(document.body.textContent).not.toContain('No transactions yet.')
    expect(readBillingRecord(USER.id)?.subscription.planId).toBe('pro')
  })

  it('marks a confirmed but unapplied transaction as activation pending', async () => {
    const record = seed('pro-active')
    const confirmedPayment = {
      id: 'payment-pending-activation',
      accountId: USER.id,
      intentId: 'intent-pending-activation',
      quoteId: 'quote-pending-activation',
      purpose: 'extra-usage' as const,
      intentSubscriptionRevision: record.subscription.revision,
      status: 'confirmed' as const,
      fulfillmentStatus: 'pending' as const,
      createdAt: FIXED_NOW.toISOString(),
      expiresAt: null,
      confirmedAt: FIXED_NOW.toISOString(),
      fulfilledAt: null,
      transactionId: 'tx-pending-activation',
      invoiceId: null,
      revision: 0,
      simulated: true as const,
    }
    expect(
      writeBillingRecord({
        ...record,
        payments: [...record.payments, confirmedPayment],
        transactions: [
          {
            id: 'tx-pending-activation',
            occurredAt: FIXED_NOW.toISOString(),
            description: '100 AI usage — One-time extra usage',
            kind: 'extra-usage',
            amount: { amountMinor: 1600, currency: 'USD' },
            status: 'paid',
            invoiceId: null,
            invoiceAvailable: true,
            paymentId: confirmedPayment.id,
            fulfillmentStatus: 'pending',
          },
          ...record.transactions,
        ],
      }),
    ).toBe(true)
    await mount({ initialEntry: '/settings/billing/history' })
    expect(document.body.textContent).toContain('Paid — activation pending')
    expect(findLink('Paid — activation pending')).not.toBeNull()
  })
})

describe('F20 payment method update', () => {
  it('updates the saved demonstration card from the billing page', async () => {
    seed('pro-active')
    await mount()
    await click(findButton('Update'))
    const dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('Update payment method')
    expect(dialog?.textContent).toContain('Visa ending in 1881')

    await click(findButton('Update payment method', dialog ?? document.body))
    expect(document.body.textContent).toContain('Payment method updated')
    expect(readBillingRecord(USER.id)?.paymentMethod?.maskedDigits).toBe('1881')
  })

  it('keeps the existing card and surfaces an error when the update fails', async () => {
    seed('pro-active')
    const billingService = createMockBillingService({
      clock: () => FIXED_NOW,
      paymentMethodOutcome: 'failure',
    })
    await mount({ billingService })
    await click(findButton('Update'))
    const dialog = document.body.querySelector('[role="dialog"]')
    await click(findButton('Update payment method', dialog ?? document.body))
    expect(document.body.textContent).toContain("Couldn't update payment method.")
    expect(document.body.textContent).toContain('Your existing payment method was kept.')
    expect(readBillingRecord(USER.id)?.paymentMethod?.maskedDigits).toBe('4242')
  })
})
