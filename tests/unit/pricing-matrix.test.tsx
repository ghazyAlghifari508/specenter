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
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { PricingModal } from '@/features/billing/components/pricing-modal'
import {
  BILLING_DEMO_NOW,
  createBillingFixture,
  type BillingFixtureScenario,
} from '@/features/billing/domain/billing-fixtures'
import type { BillingPeriod } from '@/features/pricing/pricing-content'
import { PlansSection } from '@/features/pricing/sections/plans-section'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import { createMockBillingService } from '@/services/mock/billing'
import { writeBillingRecord } from '@/services/mock/billing-store'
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

interface Mounted {
  container: HTMLElement
  router: AnyRouter
  unmount: () => Promise<void>
}

let mounted: Mounted | null = null

function PublicPricingRoute() {
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('monthly')
  return <PlansSection billingPeriod={billingPeriod} onBillingPeriodChange={setBillingPeriod} />
}

function createPricingRouter(initialEntry: string) {
  const billingService = createMockBillingService({ clock: () => FIXED_NOW })
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    ),
  })
  const pricingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: PublicPricingRoute,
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
    component: () => <div>Checkout boundary</div>,
  })
  const routeTree = rootRoute.addChildren([pricingRoute, pricingModalRoute, checkoutRoute])
  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function flushUi(rounds = 12) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mount(initialEntry: string): Promise<Mounted> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createPricingRouter(initialEntry)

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

function seed(scenario: BillingFixtureScenario) {
  const record = createBillingFixture(USER.id, scenario)
  expect(writeBillingRecord(record)).toBe(true)
  return record
}

function planCard(planId: string): HTMLElement {
  const card = document.body.querySelector(`[data-testid="plan-column-${planId}"]`)
  if (!(card instanceof HTMLElement)) {
    throw new Error(`Plan card missing: ${planId}`)
  }
  return card
}

function cardButton(planId: string, text: string): HTMLButtonElement {
  const button = Array.from(planCard(planId).querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === text,
  )
  if (!button) {
    throw new Error(`Button "${text}" missing in ${planId} card`)
  }
  return button
}

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
})

beforeEach(() => {
  vi.restoreAllMocks()
  useMockSessionStore.getState().resetForTests(true)
  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.classList.remove('dark')
  useMockSessionStore.getState().signInMock({ ...USER }, { onboardingStatus: 'completed' })
})

afterEach(async () => {
  if (mounted) {
    await mounted.unmount()
  }
  document.body.innerHTML = ''
})

describe('shared pricing matrix', () => {
  it('public pricing page renders the connected four-column matrix with featured CTA hierarchy', async () => {
    await mount('/')

    const wrapper = planCard('free').parentElement
    expect(wrapper?.className).toContain('lg:grid-cols-4')
    expect(wrapper?.className).toContain('lg:gap-0')
    expect(wrapper?.className).toContain('lg:divide-x')
    expect(wrapper?.className).toContain('lg:rounded-[12px]')
    expect(wrapper?.className).toContain('lg:border')

    for (const planId of ['free', 'starter', 'pro', 'max']) {
      expect(planCard(planId).className).toContain('lg:rounded-none')
      expect(planCard(planId).className).toContain('lg:border-0')
    }

    const proLink = planCard('pro').querySelector('a')
    expect(proLink?.textContent?.trim()).toBe('Get Pro')
    expect(proLink?.className).toContain('bg-accent')

    const starterLink = planCard('starter').querySelector('a')
    expect(starterLink?.textContent?.trim()).toBe('Get Starter')
    expect(starterLink?.className).toContain('border-border-strong')
    expect(starterLink?.className).not.toContain('bg-accent')
  })

  it('pricing modal renders the exact same connected matrix wrapper as the public page', async () => {
    await mount('/')
    const publicWrapperClass = planCard('free').parentElement?.className
    await mounted?.unmount()

    seed('free')
    await mount('/pricing-modal')

    const wrapper = planCard('free').parentElement
    for (const matrixClass of [
      'lg:grid-cols-4',
      'lg:gap-0',
      'lg:divide-x',
      'lg:rounded-[12px]',
      'lg:border',
      'lg:bg-surface',
    ]) {
      expect(wrapper?.className).toContain(matrixClass)
      expect(publicWrapperClass).toContain(matrixClass)
    }
    expect(wrapper?.className).toContain('lg:divide-x')
    expect(wrapper?.className).toContain('lg:rounded-[12px]')
    expect(wrapper?.className).not.toContain('xl:grid-cols-4')
    expect(wrapper?.className).not.toContain('gap-4')

    for (const planId of ['free', 'starter', 'pro', 'max']) {
      expect(planCard(planId).className).toContain('lg:rounded-none')
      expect(planCard(planId).className).toContain('lg:border-0')
    }
    expect(document.body.textContent).toContain('Featured')
  })

  it('modal CTA hierarchy follows the featured plan, not upgrade eligibility', async () => {
    seed('free')
    await mount('/pricing-modal')

    const starter = cardButton('starter', 'Upgrade')
    expect(starter.className).toContain('border-border-strong')
    expect(starter.className).not.toContain('bg-accent')

    const max = cardButton('max', 'Upgrade')
    expect(max.className).toContain('border-border-strong')
    expect(max.className).not.toContain('bg-accent')

    const pro = cardButton('pro', 'Upgrade')
    expect(pro.className).toContain('bg-accent')
  })

  it('modal keeps the current plan disabled', async () => {
    seed('free')
    await mount('/pricing-modal')

    expect(cardButton('free', 'Current plan').disabled).toBe(true)
  })

  it('modal is viewport-bounded with a single scroll region and accessible close', async () => {
    seed('free')
    await mount('/pricing-modal')

    const dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog?.className).toContain('w-[min(1152px,calc(100vw-3rem))]')
    expect(dialog?.className).toContain('max-h-[calc(100dvh-3rem)]')
    expect(document.body.querySelectorAll('.pricing-modal-scroll')).toHaveLength(1)
    expect(document.body.querySelector('button[aria-label="Close dialog"]')).not.toBeNull()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(window.localStorage.getItem(THEME_STORAGE_KEY) ?? 'light').toBeDefined()
  })
})
