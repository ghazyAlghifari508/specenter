// @vitest-environment jsdom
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
import { PublicLayout } from '@/components/layout/public/public-layout'
import { LandingPage } from '@/features/landing/landing-page'
import {
  clearSelectedPlanDraft,
  PLAN_SELECTION_STORAGE_KEY,
  readSelectedPlanDraft,
} from '@/features/pricing/lib/plan-selection-handoff'
import { formatPlanPrice, PLAN_CATALOG } from '@/features/pricing/pricing-content'
import { PricingPage } from '@/features/pricing/pricing-page'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createMatchMediaMock() {
  return vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

interface MountedApp {
  container: HTMLElement
  router: ReturnType<typeof createAppRouter>
  unmount: () => Promise<void>
}

function createAppRouter(initialEntry = '/pricing') {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider defaultPreference="light">
        <Outlet />
      </ThemeProvider>
    ),
  })

  const publicLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_public',
    component: () => (
      <PublicLayout>
        <Outlet />
      </PublicLayout>
    ),
  })

  const homeRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/',
    component: LandingPage,
  })

  const pricingRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/pricing',
    component: PricingPage,
  })

  const helpRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help',
    component: () => <div data-testid="route-help">Help Center</div>,
  })

  const helpArticleRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help/$slug',
    component: () => <div>Help article</div>,
  })

  const changelogRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/changelog',
    component: () => <div>Changelog</div>,
  })

  const contactRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/contact',
    component: () => <div data-testid="route-contact">Contact</div>,
  })

  const privacyRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/privacy',
    component: () => <div>Privacy</div>,
  })

  const termsRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/terms',
    component: () => <div>Terms</div>,
  })

  const refundRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/refund',
    component: () => <div>Refund</div>,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div data-testid="route-login">Login</div>,
  })

  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/register',
    component: () => <div data-testid="route-register">Register</div>,
  })

  const routeTree = rootRoute.addChildren([
    publicLayoutRoute.addChildren([
      homeRoute,
      pricingRoute,
      helpRoute,
      helpArticleRoute,
      changelogRoute,
      contactRoute,
      privacyRoute,
      termsRoute,
      refundRoute,
    ]),
    loginRoute,
    registerRoute,
  ])

  const history = createMemoryHistory({
    initialEntries: [initialEntry],
  })

  return createRouter({
    routeTree,
    history,
  })
}

async function mountApp(initialEntry = '/pricing'): Promise<MountedApp> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient()
  const router = createAppRouter(initialEntry)

  await router.load()

  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })

  return {
    container,
    router,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

describe('F05 Pricing Page, Comparison & Extra AI Usage', () => {
  let cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    vi.stubGlobal('matchMedia', createMatchMediaMock())
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    window.sessionStorage.clear()
    window.localStorage.removeItem(THEME_STORAGE_KEY)
    document.documentElement.className = ''
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    for (const cleanup of cleanups) {
      await cleanup()
    }
    cleanups = []
    clearSelectedPlanDraft()
  })

  it('renders approved Pricing Page sections inside single PublicLayout and rejects legacy/invented commercial copy', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    expect(app.container.querySelectorAll('header').length).toBe(1)
    expect(app.container.querySelectorAll('footer').length).toBe(1)

    const text = app.container.textContent ?? ''
    expect(text).toContain('Plans & pricing')
    expect(text).toContain('AI usage')
    expect(text).toContain('Compare plans')
    expect(text).toContain('Need more AI usage?')
    expect(text).toContain('Frequently asked questions')
    expect(text).toContain('Try Specenter for free')

    // Reject obsolete or fabricated terminology
    expect(text).not.toContain('AI credits')
    expect(text).not.toContain('Small pack')
    expect(text).not.toContain('Medium pack')
    expect(text).not.toContain('Large pack')
    expect(text).not.toContain('Most popular')
    expect(text).not.toContain('$19')
  })

  it('synchronizes Monthly/Yearly state across Plan columns and Comparison headers while keeping undecided prices intact', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    expect(formatPlanPrice(PLAN_CATALOG.free.price)).toBe('$0')
    expect(formatPlanPrice(PLAN_CATALOG.pro.price)).toBe('$—')
    expect(formatPlanPrice(PLAN_CATALOG.max.price)).toBe('$—')

    const proCol = app.container.querySelector('[data-testid="plan-column-pro"]')!
    const freeCol = app.container.querySelector('[data-testid="plan-column-free"]')!
    expect(proCol.textContent).toContain('$—')
    expect(proCol.textContent).toContain('/ month')
    expect(freeCol.textContent).toContain('forever')

    const table = app.container.querySelector('table')!
    expect(table.textContent).toContain('/ mo')

    const yearlyTab = Array.from(
      app.container.querySelectorAll('[role="radio"], [role="tab"], button'),
    ).find((el) => el.textContent?.trim() === 'Yearly') as HTMLElement

    await act(async () => {
      yearlyTab.click()
    })

    expect(
      app.container.querySelector('[data-testid="yearly-billing-note"]')?.textContent,
    ).toContain('Yearly pricing is not published yet')
    expect(proCol.textContent).toContain('/ year')
    expect(proCol.textContent).toContain('Monthly AI usage resets each month')
    expect(freeCol.textContent).toContain('forever')
    expect(table.textContent).toContain('/ yr')
  })

  it('accurately represents AI usage policy, non-AI operations, extra usage eligibility, and collapsible comparison groups', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const text = app.container.textContent ?? ''
    expect(text).toContain('What counts toward your AI usage?')
    expect(text).toContain('Uses your allowance')
    expect(text).toContain("Doesn't use your allowance")
    expect(text).toContain('Request AI revisions')
    expect(text).toContain('Export your artifacts')
    expect(text).toContain('Available for active Pro and Max subscribers')
    expect(text).toContain('Monthly allowance is always used first')
    expect(text).toContain('No automatic top-up and no pay-as-you-go billing')
    expect(text).toContain('+50')
    expect(text).toContain('+250')

    // Expand collapsed "Editing & project management" table group
    const editingToggle = Array.from(app.container.querySelectorAll('table button')).find((btn) =>
      btn.textContent?.includes('Editing & project management'),
    ) as HTMLButtonElement
    expect(editingToggle.getAttribute('aria-expanded')).toBe('false')

    await act(async () => {
      editingToggle.click()
    })
    expect(editingToggle.getAttribute('aria-expanded')).toBe('true')
    expect(app.container.querySelector('table')?.textContent).toContain(
      'Manual editing on any artifact',
    )

    // Switch mobile plan selector between Free and Max
    const mobilePanel = app.container.querySelector('[data-testid="mobile-comparison-panel"]')!
    const freeSelector = Array.from(mobilePanel.querySelectorAll('button')).find((b) =>
      b.textContent?.startsWith('Free'),
    )!
    await act(async () => {
      freeSelector.click()
    })
    expect(mobilePanel.textContent).toContain('Showing comparison for Free')
    expect(mobilePanel.textContent).toContain('Not included')
  })

  it('persists selected plan & billing period draft when clicking Pro CTA and preserves FAQ/billing state across theme changes', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    // Toggle Yearly
    const yearlyTab = Array.from(
      app.container.querySelectorAll('[role="radio"], [role="tab"], button'),
    ).find((el) => el.textContent?.trim() === 'Yearly') as HTMLElement
    await act(async () => {
      yearlyTab.click()
    })

    // First FAQ starts open; open second question
    expect(app.container.textContent).toContain(
      'Manual editing and document exports do not consume',
    )
    const secondFaqTrigger = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Can I edit generated specifications manually?'),
    )!
    await act(async () => {
      secondFaqTrigger.click()
    })
    expect(app.container.textContent).toContain('never consume AI usage')

    // Toggle dark theme and confirm Yearly + expanded FAQ remain intact
    const themeToggle = app.container.querySelector(
      'header button[aria-label*="Switch to"]',
    ) as HTMLButtonElement
    await act(async () => {
      themeToggle.click()
    })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(app.container.textContent).toContain('/ year')
    expect(app.container.textContent).toContain('never consume AI usage')

    // Click Get Pro CTA -> stores selection draft & navigates to /register cleanly
    const proCol = app.container.querySelector('[data-testid="plan-column-pro"]')!
    const getProLink = proCol.querySelector('a')!
    await act(async () => {
      getProLink.click()
    })

    const draft = readSelectedPlanDraft()
    expect(draft).not.toBeNull()
    expect(draft?.planId).toBe('pro')
    expect(draft?.billingPeriod).toBe('yearly')
    expect(draft?.source).toBe('pricing-cards')
    expect(window.sessionStorage.getItem(PLAN_SELECTION_STORAGE_KEY)).toContain('"planId":"pro"')
    expect(app.router.state.location.pathname).toBe('/register')
  })

  it('keeps Landing Page pricing preview synchronized with shared F05 pricing catalog', async () => {
    const app = await mountApp('/')
    cleanups.push(app.unmount)

    expect(app.container.textContent).toContain(PLAN_CATALOG.free.description)
    expect(app.container.textContent).toContain(PLAN_CATALOG.pro.description)
    expect(app.container.textContent).toContain(PLAN_CATALOG.max.description)
  })
})
