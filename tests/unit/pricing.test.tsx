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
import {
  getPlanPriceView,
  PLAN_CATALOG,
  PLAN_ORDER,
  YEARLY_SAVINGS_LABEL,
} from '@/features/pricing/pricing-content'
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
    expect(text).not.toContain('$—')
    expect(text).not.toContain('— active projects')
    expect(text).toContain('Monthly AI usage')
    expect(text).toContain('Resets monthly — extra usage eligible')
    expect(text).not.toContain('not set yet')
    expect(text).toContain('Compare all features')
    expect(text).toContain('Starter')
  })

  it('synchronizes Monthly/Yearly state across Plan columns and Comparison headers with approved prices', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const freeCol = app.container.querySelector('[data-testid="plan-column-free"]')!
    const starterCol = app.container.querySelector('[data-testid="plan-column-starter"]')!
    const proCol = app.container.querySelector('[data-testid="plan-column-pro"]')!
    const maxCol = app.container.querySelector('[data-testid="plan-column-max"]')!

    expect(freeCol.textContent).toContain('$0')
    expect(freeCol.textContent).toContain('forever')
    expect(starterCol.textContent).toContain('$1')
    expect(proCol.textContent).toContain('$5')
    expect(maxCol.textContent).toContain('$10')

    const table = app.container.querySelector('table')!
    expect(table.textContent).toContain('/ mo')

    const yearlyTab = Array.from(
      app.container.querySelectorAll('[role="radio"], [role="tab"], button'),
    ).find((el) => el.textContent?.trim() === 'Yearly') as HTMLElement

    await act(async () => {
      yearlyTab.click()
    })

    expect(
      app.container.querySelector('[data-testid="billing-savings-note"]')?.textContent,
    ).toContain('Save 17%')
    expect(starterCol.textContent).toContain('$0.83')
    expect(starterCol.textContent).toContain('Billed $10 yearly')
    expect(proCol.textContent).toContain('$4.17')
    expect(proCol.textContent).toContain('Billed $50 yearly')
    expect(maxCol.textContent).toContain('$8.33')
    expect(maxCol.textContent).toContain('Billed $100 yearly')
    expect(freeCol.textContent).toContain('$0')
    expect(freeCol.textContent).toContain('forever')
    expect(freeCol.textContent).not.toContain('Billed')
    expect(table.textContent).toContain('/ mo')
  })

  it('renders extra usage eligibility and collapsible comparison groups without the removed AI usage section', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const text = app.container.textContent ?? ''
    expect(text).not.toContain('What counts toward your AI usage?')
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

  it('defaults the plan finder to Starter and updates the suggestion on scenario selection without navigating', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const text = app.container.textContent ?? ''
    expect(text).toContain('Find the right plan for your projects.')
    expect(text).toContain('Choose how you work. Find a plan that fits.')
    expect(app.container.querySelector('fieldset legend')?.textContent).toContain(
      'What are you working on?',
    )
    for (const scenario of [
      'Exploring an idea',
      'Building a side project',
      'Building regularly',
      'Planning at scale',
    ]) {
      expect(text).toContain(scenario)
    }

    const radios = app.container.querySelectorAll<HTMLInputElement>(
      'input[name="plan-finder-scenario"]',
    )
    expect(radios.length).toBe(4)
    for (const radio of radios) {
      expect(radio.type).toBe('radio')
    }

    const starterInput = app.container.querySelector<HTMLInputElement>(
      '[data-testid="plan-finder-scenario-starter"] input',
    )!
    const recommendation = app.container.querySelector(
      '[data-testid="plan-finder-recommendation"]',
    )!
    expect(starterInput.checked).toBe(true)
    expect(app.container.querySelector('[data-testid="plan-finder-plan-name"]')?.textContent).toBe(
      'Starter',
    )
    expect(app.container.querySelector('[data-testid="plan-finder-price"]')?.textContent).toBe('$1')
    expect(recommendation.textContent).toContain(
      'An affordable starting point for personal projects and occasional AI-assisted planning.',
    )
    expect(recommendation.querySelector('a')?.textContent).toBe('Get Starter')

    const maxInput = app.container.querySelector<HTMLInputElement>(
      '[data-testid="plan-finder-scenario-max"] input',
    )!
    await act(async () => {
      maxInput.click()
    })

    expect(maxInput.checked).toBe(true)
    expect(starterInput.checked).toBe(false)
    expect(app.container.querySelector('[data-testid="plan-finder-plan-name"]')?.textContent).toBe(
      'Max',
    )
    expect(app.container.querySelector('[data-testid="plan-finder-price"]')?.textContent).toBe(
      '$10',
    )
    expect(recommendation.textContent).toContain(
      'Designed for developers with higher-volume planning needs.',
    )
    expect(recommendation.querySelector('a')?.textContent).toBe('Get Max')

    // Selecting a scenario only updates the suggestion — never a plan handoff or navigation.
    expect(app.router.state.location.pathname).toBe('/pricing')
    expect(readSelectedPlanDraft()).toBeNull()
  })

  it('keeps the plan finder suggestion synchronized with the shared billing period', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const yearlyTab = Array.from(
      app.container.querySelectorAll('[role="radio"], [role="tab"], button'),
    ).find((el) => el.textContent?.trim() === 'Yearly') as HTMLElement
    await act(async () => {
      yearlyTab.click()
    })

    const recommendation = app.container.querySelector(
      '[data-testid="plan-finder-recommendation"]',
    )!
    expect(app.container.querySelector('[data-testid="plan-finder-price"]')?.textContent).toBe(
      '$0.83',
    )
    expect(
      app.container.querySelector('[data-testid="plan-finder-annual-note"]')?.textContent,
    ).toBe('Billed $10 yearly')

    const proInput = app.container.querySelector<HTMLInputElement>(
      '[data-testid="plan-finder-scenario-pro"] input',
    )!
    await act(async () => {
      proInput.click()
    })
    expect(app.container.querySelector('[data-testid="plan-finder-price"]')?.textContent).toBe(
      '$4.17',
    )
    expect(
      app.container.querySelector('[data-testid="plan-finder-annual-note"]')?.textContent,
    ).toBe('Billed $50 yearly')

    const freeInput = app.container.querySelector<HTMLInputElement>(
      '[data-testid="plan-finder-scenario-free"] input',
    )!
    await act(async () => {
      freeInput.click()
    })
    expect(app.container.querySelector('[data-testid="plan-finder-price"]')?.textContent).toBe('$0')
    expect(recommendation.textContent).toContain('forever')
    expect(app.container.querySelector('[data-testid="plan-finder-annual-note"]')).toBeNull()
  })

  it('routes the plan finder CTA through the existing registration handoff', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const maxInput = app.container.querySelector<HTMLInputElement>(
      '[data-testid="plan-finder-scenario-max"] input',
    )!
    await act(async () => {
      maxInput.click()
    })

    const cta = app.container.querySelector(
      '[data-testid="plan-finder-recommendation"] a',
    ) as HTMLAnchorElement
    await act(async () => {
      cta.click()
    })

    const draft = readSelectedPlanDraft()
    expect(draft?.planId).toBe('max')
    expect(draft?.billingPeriod).toBe('monthly')
    expect(draft?.source).toBe('pricing-plan-finder')
    expect(app.router.state.location.pathname).toBe('/register')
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
    expect(app.container.textContent).toContain('Billed $50 yearly')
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

  it('routes the Starter CTA through the existing registration handoff', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const starterCol = app.container.querySelector('[data-testid="plan-column-starter"]')!
    const getStarter = starterCol.querySelector('a')!

    await act(async () => {
      getStarter.click()
    })

    const draft = readSelectedPlanDraft()
    expect(draft?.planId).toBe('starter')
    expect(draft?.billingPeriod).toBe('monthly')
    expect(draft?.source).toBe('pricing-cards')
    expect(app.router.state.location.pathname).toBe('/register')
  })

  it('keeps Landing Page pricing preview synchronized with shared F05 pricing catalog', async () => {
    const app = await mountApp('/')
    cleanups.push(app.unmount)

    expect(app.container.textContent).toContain(PLAN_CATALOG.free.description)
    expect(app.container.textContent).toContain(PLAN_CATALOG.starter.description)
    expect(app.container.textContent).toContain(PLAN_CATALOG.pro.description)
    expect(app.container.textContent).toContain(PLAN_CATALOG.max.description)
  })
})

describe('R14 approved pricing data and billing cycles', () => {
  it('publishes four plans in order with the approved monthly and yearly amounts', () => {
    expect(PLAN_ORDER).toEqual(['free', 'starter', 'pro', 'max'])
    expect(PLAN_CATALOG.free.pricing).toEqual({ monthly: 0, annual: 0, effectiveMonthly: 0 })
    expect(PLAN_CATALOG.starter.pricing).toEqual({ monthly: 1, annual: 10, effectiveMonthly: 0.83 })
    expect(PLAN_CATALOG.pro.pricing).toEqual({ monthly: 5, annual: 50, effectiveMonthly: 4.17 })
    expect(PLAN_CATALOG.max.pricing).toEqual({ monthly: 10, annual: 100, effectiveMonthly: 8.33 })
  })

  it('derives yearly display from the exact annual payment, not the rounded monthly price', () => {
    for (const planId of ['starter', 'pro', 'max'] as const) {
      const { pricing } = PLAN_CATALOG[planId]
      expect(pricing.annual).toBe(pricing.monthly * 10)
      expect(pricing.effectiveMonthly).toBe(Number((pricing.annual / 12).toFixed(2)))

      const monthly = getPlanPriceView(planId, 'monthly')
      expect(monthly.amount).toBe(pricing.monthly)
      expect(monthly.annualNote).toBeNull()

      const yearly = getPlanPriceView(planId, 'yearly')
      expect(yearly.amount).toBe(pricing.effectiveMonthly)
      expect(yearly.interval).toBe('/ month')
      expect(yearly.annualNote).toBe(`Billed $${pricing.annual} yearly`)
    }
  })

  it('keeps Free unchanged across billing cycles and leaves no broken placeholders', () => {
    expect(getPlanPriceView('free', 'yearly')).toEqual(getPlanPriceView('free', 'monthly'))
    expect(YEARLY_SAVINGS_LABEL).toBe('Save 17%')

    for (const planId of PLAN_ORDER) {
      const entry = PLAN_CATALOG[planId]
      const copy = [
        entry.name,
        entry.description,
        entry.usageNote,
        entry.sectionHeading,
        ...entry.features,
        ...entry.landingPreviewFeatures,
      ].join(' ')

      expect(copy).not.toContain('$—')
      expect(copy).not.toContain('— active projects')
      expect(copy).not.toContain('Up to —')
      expect(entry.features.some((feature) => feature.startsWith('—'))).toBe(false)
      expect(entry.landingPreviewFeatures.some((feature) => feature.startsWith('—'))).toBe(false)
    }
  })

  it('publishes the refined benefit hierarchy without invented numbers', () => {
    expect(PLAN_CATALOG.free.features).toEqual([
      '1 active project',
      'Core planning artifacts',
      'Markdown export',
    ])
    expect(PLAN_CATALOG.starter.features).toEqual([
      'Everything in Free',
      'AI-assisted revisions',
      'Review changes before applying',
    ])
    expect(PLAN_CATALOG.pro.features).toEqual([
      'Everything in Starter',
      'Version history',
      'Project library',
      'Extra usage purchases',
    ])
    expect(PLAN_CATALOG.max.features).toEqual(['Everything in Pro', 'Higher monthly AI usage'])

    for (const planId of PLAN_ORDER) {
      const entry = PLAN_CATALOG[planId]
      expect(entry.extraUsageEligible).toBe(planId === 'pro' || planId === 'max')
      expect(entry.usageNote.length).toBeGreaterThan(0)
      expect(entry.usageNote.startsWith('—')).toBe(false)
      // No invented credit quantities or AI-usage amounts in plan benefit copy.
      expect(entry.features.join(' ')).not.toMatch(/\d+\s*(AI usage|credits|tokens)/i)
    }
  })
})
