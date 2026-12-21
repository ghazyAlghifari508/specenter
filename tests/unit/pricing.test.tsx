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
    expect(text).toContain('More credits. Same plan.')
    expect(text).toContain('Add extra AI credits without changing your subscription.')
    expect(text).toContain('Frequently asked questions')
    expect(text).toContain('Plan your first project for free.')
    expect(text).toContain('Turn your idea into a structured plan before you start coding.')

    // Reject obsolete or fabricated terminology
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

    const pageSections = Array.from(app.container.querySelectorAll('main section[aria-labelledby]'))
    expect(pageSections.every((section) => !/\bborder-[tb]\b/.test(section.className))).toBe(true)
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

  it('presents only genuine plan differences in the compact comparison table', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const text = app.container.textContent ?? ''
    expect(text).not.toContain('What counts toward your AI usage?')
    expect(text).toContain('See what you get as you upgrade.')
    expect(text).toContain('All plans include core planning tools, AI-assisted revisions')
    expect(text).not.toContain('Plan prices are final.')
    expect(text).not.toContain('Entitlements marked with a dash are not decided yet.')

    const table = app.container.querySelector('table')!
    expect(table.textContent).toContain('Features')
    expect(table.textContent).not.toContain('Plan details')
    expect(table.textContent).not.toContain('Monthly AI usage allowance')

    // Differences only, by default: no toggle, no accordions, no sticky header,
    // no separate mobile selector, and none of the identical feature rows.
    expect(table.textContent).toContain('Projects')
    expect(table.textContent).toContain('Implement with AI Agent')
    expect(table.textContent).toContain('Extra credit purchases')
    for (const removedRow of [
      'Project discovery',
      'Tech stack selection',
      'Feature Canvas',
      'Product Requirements Document',
      'Acceptance Criteria',
      'Task Canvas',
      'Manual editing',
      'Markdown export',
    ]) {
      expect(table.textContent).not.toContain(removedRow)
    }
    expect(app.container.querySelector('#compare-plans [role="switch"]')).toBeNull()
    expect(app.container.querySelector('[data-testid="mobile-comparison-panel"]')).toBeNull()
    expect(app.container.querySelectorAll('table tbody th[scope="colgroup"] button').length).toBe(0)
    for (const headerCell of app.container.querySelectorAll('table thead th')) {
      expect(headerCell.className).not.toContain('sticky')
    }

    const cellText = (rowId: string, planId: string) =>
      app.container.querySelector(`[data-testid="comparison-${rowId}-${planId}"]`)?.textContent

    expect(cellText('projects', 'free')).toBe('1')
    expect(cellText('projects', 'starter')).toBe('3')
    expect(cellText('projects', 'pro')).toBe('Unlimited')
    expect(cellText('projects', 'max')).toBe('Unlimited')

    expect(cellText('ai-revisions', 'free')).toBeUndefined()
    expect(cellText('preview-changes', 'free')).toBeUndefined()
    expect(cellText('version-history', 'starter')).toBe('Not available')
    expect(text).toContain('AI-assisted revisions')
    for (const planId of ['free', 'starter']) {
      expect(cellText('ai-agent-implementation', planId)).toBe('Not available')
      expect(cellText('extra-credit-purchases', planId)).toBe('Not available')
    }
    for (const planId of ['pro', 'max']) {
      expect(cellText('ai-agent-implementation', planId)).toBe('Coming soon')
      expect(cellText('extra-credit-purchases', planId)).toBe('Coming soon')
      expect(cellText('version-history', planId)).toBe('Available')
    }

    // Compact plan header: icon, name, price, billing note — and no price row.
    const headerCells = Array.from(app.container.querySelectorAll('table thead th'))
    expect(headerCells.length).toBe(5)
    expect(headerCells[0]?.textContent).toBe('Features')
    expect(headerCells[0]?.className).toContain('align-middle')
    expect(headerCells[1]?.textContent).toContain('Free')
    expect(headerCells[1]?.textContent).toContain('$0')
    expect(headerCells[2]?.textContent).toContain('$1')

    // The CTAs live in the final table row with their existing destinations.
    const ctaRow = table.querySelector('tbody tr:last-child')!
    const ctaLinks = Array.from(ctaRow.querySelectorAll('a'))
    expect(ctaLinks.map((link) => link.textContent)).toEqual([
      'Get started',
      'Get Starter',
      'Get Pro',
      'Get Max',
    ])

    await act(async () => {
      ctaLinks[2]!.click()
    })
    expect(readSelectedPlanDraft()?.source).toBe('pricing-comparison')
    expect(readSelectedPlanDraft()?.planId).toBe('pro')

    // The table scrolls inside its own container instead of the page.
    expect(table.parentElement?.className).toContain('overflow-x-auto')
  })

  it('keeps the compact comparison synchronized with the shared billing cycle', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const table = app.container.querySelector('table')!
    expect(table.textContent).toContain('/ mo')

    const yearlyTab = Array.from(
      app.container.querySelectorAll('[role="radio"], [role="tab"], button'),
    ).find((el) => el.textContent?.trim() === 'Yearly') as HTMLElement
    await act(async () => {
      yearlyTab.click()
    })

    expect(table.textContent).toContain('$0.83')
    expect(table.textContent).toContain('Billed $10 yearly')
    expect(table.textContent).toContain('Billed $50 yearly')
    expect(table.textContent).toContain('Billed $100 yearly')
    // Differences stay visible without any interaction.
    expect(table.textContent).toContain('Projects')
    expect(table.textContent).toContain('Implement with AI Agent')
    expect(table.textContent).not.toContain('Project discovery')
  })

  it('routes the closing CTA to registration with the free plan draft', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const closingHeading = app.container.querySelector('#pricing-closing-heading')!
    const cta = closingHeading.closest('section')!.querySelector('a')!
    expect(closingHeading.textContent).toBe('Plan your first project for free.')
    expect(cta.textContent).toContain('Get started for free')

    await act(async () => {
      cta.click()
    })

    expect(app.router.state.location.pathname).toBe('/register')
    const draft = readSelectedPlanDraft()
    expect(draft?.planId).toBe('free')
    expect(draft?.billingPeriod).toBe('monthly')
    expect(draft?.source).toBe('pricing-closing')
  })

  it('configures the extra credit packs with an illustrative balance preview', async () => {
    const app = await mountApp('/pricing')
    cleanups.push(app.unmount)

    const text = app.container.textContent ?? ''
    expect(text).toContain('More credits. Same plan.')
    expect(text).toContain('Add extra AI credits without changing your subscription.')
    expect(text).toContain('Available on Pro and Max.')
    expect(text).toContain('Extra credit packs')
    expect(text).toContain('Example balance after top-up')
    expect(text).toContain(
      'Monthly credits are used first. Extra credits are used after they run out.',
    )
    expect(text).not.toContain('Package pricing is not published yet.')
    // The former policy footer, progress bar, and consumption-order arrow are gone.
    expect(text).not.toContain('One-time purchases')
    expect(text).not.toContain('No automatic top-ups')
    expect(text).not.toContain('No recurring charges')
    expect(text).not.toContain('Used first')
    expect(text).not.toContain('Used next')
    expect(text).not.toContain('100 available')

    const configurator = app.container.querySelector('[data-testid="extra-credit-configurator"]')!
    expect(configurator.className).not.toContain('max-w-')
    expect(configurator.className).not.toContain('mx-auto')
    const packInputs = configurator.querySelectorAll<HTMLInputElement>('input[name="credit-pack"]')
    expect(packInputs.length).toBe(3)
    expect(Array.from(packInputs).map((input) => input.value)).toEqual([
      'extra-usage-50',
      'extra-usage-100',
      'extra-usage-250',
    ])
    for (const quantity of [50, 100, 250]) {
      const moduleRects = configurator.querySelectorAll(
        `[data-testid="credit-pack-${quantity}"] svg rect`,
      )
      const expectedModules = quantity === 50 ? 2 : quantity === 100 ? 3 : 4
      expect(moduleRects).toHaveLength(expectedModules)
      for (const rect of moduleRects) {
        expect(rect.getAttribute('stroke')).toBe('#0b0b0f')
        expect(rect.getAttribute('stroke-width')).toBe('1.75')
        expect(rect.getAttribute('rx')).toBe('3')
      }
    }

    const preview = (part: string) =>
      configurator.querySelector(`[data-testid="credit-preview-${part}"]`)?.textContent
    const packInput = (quantity: number) =>
      configurator.querySelector<HTMLInputElement>(`[data-testid="credit-pack-${quantity}"] input`)!

    // 100 credits is the default selection: 0 + 100 = 100.
    expect(packInput(100).checked).toBe(true)
    expect(preview('monthly')).toBe('0')
    expect(preview('extra')).toBe('100')
    expect(preview('available')).toBe('100')

    await act(async () => {
      packInput(250).click()
    })
    expect(packInput(250).checked).toBe(true)
    expect(packInput(100).checked).toBe(false)
    expect(preview('extra')).toBe('250')
    expect(preview('available')).toBe('250')

    await act(async () => {
      packInput(50).click()
    })
    expect(preview('extra')).toBe('50')
    expect(preview('available')).toBe('50')

    // Illustrative only: no purchase, no handoff, no navigation.
    expect(app.router.state.location.pathname).toBe('/pricing')
    expect(readSelectedPlanDraft()).toBeNull()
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
    expect(recommendation.textContent).toContain('Plan up to three personal or side projects.')
    expect(recommendation.textContent).toContain("What's included")
    expect(recommendation.textContent).toContain('Up to 3 projects')
    expect(recommendation.textContent).toContain('Preview changes before applying')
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
      'For high-volume planning with unlimited projects and AI Agent implementation.',
    )
    expect(recommendation.textContent).toContain('Unlimited projects')
    expect(recommendation.textContent).toContain('Implement with AI Agent')
    expect(recommendation.textContent).toContain('Extra credit purchases')
    expect(recommendation.textContent).not.toContain('Up to 3 projects')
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

    // FAQ accordion starts with all items collapsed; opening one collapses the other
    expect(app.container.textContent).not.toContain('edit your documents manually')
    const firstFaqTrigger = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes("What's included in the Free plan?"),
    )!
    await act(async () => {
      firstFaqTrigger.click()
    })
    expect(app.container.textContent).toContain(
      'request AI-assisted revisions within your allowance',
    )
    const secondFaqTrigger = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('How many projects can I create?'),
    )!
    await act(async () => {
      secondFaqTrigger.click()
    })
    expect(app.container.textContent).toContain(
      'Each project contains its own planning documents and implementation tasks.',
    )
    expect(app.container.textContent).not.toContain('edit your documents manually')

    // Toggle dark theme and confirm Yearly + expanded FAQ remain intact
    const themeToggle = app.container.querySelector(
      'header button[aria-label*="Switch to"]',
    ) as HTMLButtonElement
    await act(async () => {
      themeToggle.click()
    })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(app.container.textContent).toContain('Billed $50 yearly')
    expect(app.container.textContent).toContain(
      'Each project contains its own planning documents and implementation tasks.',
    )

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

  it('publishes approved plan benefits, project limits, and AI Agent access', () => {
    expect(PLAN_CATALOG.free.features).toEqual([
      '1 project',
      'Core planning artifacts',
      'AI-assisted revisions',
      'Markdown export',
    ])
    expect(PLAN_CATALOG.starter.features).toEqual([
      'Everything in Free',
      'Up to 3 projects',
      'AI-assisted revisions',
      'Preview changes before applying',
    ])
    expect(PLAN_CATALOG.pro.features).toEqual([
      'Everything in Starter',
      'Unlimited projects',
      'Implement with AI Agent (coming soon)',
      'Version history',
      'Extra AI usage purchases',
    ])
    expect(PLAN_CATALOG.max.features).toEqual([
      'Everything in Pro',
      'Unlimited projects',
      'Implement with AI Agent (coming soon)',
      'Higher monthly AI allowance',
      'Extra AI usage purchases',
    ])

    expect(PLAN_CATALOG.free.projectLimit).toBe(1)
    expect(PLAN_CATALOG.starter.projectLimit).toBe(3)
    expect(PLAN_CATALOG.pro.projectLimit).toBeNull()
    expect(PLAN_CATALOG.max.projectLimit).toBeNull()

    for (const planId of PLAN_ORDER) {
      const entry = PLAN_CATALOG[planId]
      expect(entry.aiRevisionsIncluded).toBe(true)
      expect(entry.previewChangesIncluded).toBe(true)
      expect(entry.aiAgentIncluded).toBe(planId === 'pro' || planId === 'max')
      expect(entry.extraUsageEligible).toBe(planId === 'pro' || planId === 'max')
      expect(entry.usageNote.length).toBeGreaterThan(0)
      expect(entry.usageNote.startsWith('—')).toBe(false)
      // No invented credit quantities or AI-usage amounts in plan benefit copy.
      expect(entry.features.join(' ')).not.toMatch(/\d+\s*(AI usage|credits|tokens)/i)
    }
  })
})
