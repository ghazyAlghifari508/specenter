// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicLayout } from '@/components/layout/public/public-layout'
import {
  FOOTER_COLUMNS,
  RESOURCES_DROPDOWN_ITEMS,
  TOP_LEVEL_AUTH_ACTIONS,
  isFaqActive,
  isHomeActive,
  isPricingActive,
  isResourceItemActive,
  isResourcesActive,
} from '@/components/layout/public/public-navigation'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import { routeTree as appRouteTree } from '@/routeTree.gen'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createTestRouter(initialEntry: string) {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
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
    component: () => <div>Home placeholder</div>,
  })
  const pricingRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/pricing',
    component: () => <div>Pricing placeholder</div>,
  })
  const helpRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help',
    component: () => <div>Help placeholder</div>,
  })
  const helpArticleRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help/$slug',
    component: () => <div>Article placeholder</div>,
  })
  const changelogRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/changelog',
    component: () => <div>Changelog placeholder</div>,
  })
  const contactRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/contact',
    component: () => <div>Contact placeholder</div>,
  })
  const privacyRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/privacy',
    component: () => <div>Privacy placeholder</div>,
  })
  const termsRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/terms',
    component: () => <div>Terms placeholder</div>,
  })
  const refundRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/refund',
    component: () => <div>Refund placeholder</div>,
  })
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Standalone login</div>,
  })
  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/register',
    component: () => <div>Standalone register</div>,
  })

  const testTree = rootRoute.addChildren([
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
    routeTree: testTree,
    history,
  })
}

async function renderPublicAppAt(initialEntry: string) {
  const router = createTestRouter(initialEntry)
  await router.load()

  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)

  await act(async () => {
    root.render(
      <ThemeProvider defaultPreference="light">
        <RouterProvider router={router} />
      </ThemeProvider>,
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

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15))
  })
}

describe('public shell navigation & layout', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    document.documentElement.style.colorScheme = ''
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers every confirmed public and auth destination in routeTree.gen.ts', () => {
    const appRouter = createRouter({
      routeTree: appRouteTree,
      history: createMemoryHistory({ initialEntries: ['/'] }),
      context: { queryClient: new QueryClient() },
    })
    const registeredPaths = new Set(Object.keys(appRouter.routesByPath))

    const allDestinations = [
      ...RESOURCES_DROPDOWN_ITEMS.map((i) => i.to),
      TOP_LEVEL_AUTH_ACTIONS.login.to,
      TOP_LEVEL_AUTH_ACTIONS.getStarted.to,
      ...FOOTER_COLUMNS.flatMap((c) => c.links.map((l) => l.to)),
    ]

    for (const dest of allDestinations) {
      expect(registeredPaths.has(dest)).toBe(true)
    }

    expect(isHomeActive('/', '')).toBe(true)
    expect(isHomeActive('/', '#faq')).toBe(false)
    expect(isHomeActive('/pricing', '')).toBe(false)
    expect(isPricingActive('/')).toBe(false)
    expect(isPricingActive('/pricing')).toBe(true)
    expect(isResourcesActive('/help/getting-started')).toBe(true)
    expect(isResourcesActive('/changelog')).toBe(true)
    expect(isResourcesActive('/contact')).toBe(true)
    expect(isResourcesActive('/pricing')).toBe(false)
    expect(isResourceItemActive('help', '/help/getting-started')).toBe(true)
    expect(isFaqActive('/', '')).toBe(false)
    expect(isFaqActive('/', '#faq')).toBe(true)
    expect(isFaqActive('/pricing', '#faq')).toBe(false)
  })

  it('renders public navbar and dark footer with active-route matching and zero href="#"', async () => {
    const app = await renderPublicAppAt('/pricing')

    const header = app.container.querySelector('header')!
    expect(header.className).toContain('sticky')
    expect(header.className).toContain('top-0')
    expect(header.className).toContain('z-40')
    expect(header.className).toContain('bg-background')
    expect(header.className).not.toContain('border-b')

    const main = app.container.querySelector('main#main-content')!
    expect(main.className).toContain('scroll-mt-16')
    expect(main.className).toContain('md:scroll-mt-[68px]')
    expect(main.className).toContain('lg:scroll-mt-[72px]')

    const nav = app.container.querySelector('nav[aria-label="Main navigation"]')!
    expect(nav).toBeTruthy()

    const homeLink = Array.from(nav.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Home',
    )!
    expect(homeLink.getAttribute('href')).toBe('/')
    expect(homeLink.getAttribute('aria-current')).toBeNull()
    expect(
      Array.from(nav.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Product'),
      ),
    ).toBe(false)

    const pricingLink = Array.from(nav.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Pricing',
    )!
    expect(pricingLink.getAttribute('aria-current')).toBe('page')

    const faqLink = Array.from(nav.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'FAQ',
    )!
    expect(faqLink.getAttribute('aria-current')).toBeNull()

    const footer = app.container.querySelector('footer')!
    expect(footer.textContent).toContain(
      'Planning and specification for apps you have not started yet.',
    )
    expect(footer.textContent).toContain('© 2026 Specenter. All rights reserved.')
    expect(footer.textContent).toContain('English')

    for (const anchor of document.querySelectorAll('a')) {
      expect(anchor.getAttribute('href')).not.toBe('#')
    }

    await app.unmount()
  })

  it('keeps Resources dropdown functional and dismissible without a Product dropdown', async () => {
    const app = await renderPublicAppAt('/help/getting-started')

    const nav = app.container.querySelector('nav[aria-label="Main navigation"]')!
    const buttons = Array.from(nav.querySelectorAll('button'))
    expect(buttons.some((button) => button.textContent?.includes('Product'))).toBe(false)

    const resourcesTrigger = buttons.find((btn) => btn.textContent?.includes('Resources'))!
    expect(resourcesTrigger.className).toContain('text-accent-text')
    expect(resourcesTrigger.getAttribute('aria-expanded')).toBe('false')

    await act(async () => {
      resourcesTrigger.click()
    })
    await flush()
    expect(resourcesTrigger.getAttribute('aria-expanded')).toBe('true')
    const helpItem = Array.from(document.body.querySelectorAll('a')).find((anchor) =>
      anchor.textContent?.includes('Guides for using Specenter.'),
    )!
    expect(helpItem.getAttribute('aria-current')).toBe('page')

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await flush()
    expect(resourcesTrigger.getAttribute('aria-expanded')).toBe('false')

    await app.unmount()
  })

  it('handles mobile Home, Resources, Escape focus restoration, and closes on navigation', async () => {
    const app = await renderPublicAppAt('/')

    const desktopNav = app.container.querySelector('nav[aria-label="Main navigation"]')!
    const desktopHome = Array.from(desktopNav.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Home',
    )!
    expect(desktopHome.getAttribute('aria-current')).toBe('page')
    expect(desktopHome.className).toContain('text-accent-text')

    const toggleBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open navigation menu"]',
    )!
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false')

    await act(async () => {
      toggleBtn.click()
    })
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true')

    const mobilePanel = app.container.querySelector('#public-mobile-navigation-panel')!
    expect(mobilePanel.className).toContain('max-h-[calc(100dvh-4rem)]')
    expect(mobilePanel.className).toContain('overflow-y-auto')
    expect(mobilePanel.className).not.toContain('border-b')

    const mobileNav = app.container.querySelector('nav[aria-label="Mobile navigation"]')!
    expect(
      Array.from(mobileNav.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Product'),
      ),
    ).toBe(false)

    const mobileHome = Array.from(mobileNav.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Home',
    )!
    expect(mobileHome.getAttribute('href')).toBe('/')
    expect(mobileHome.getAttribute('aria-current')).toBe('page')

    const mobileResourcesBtn = Array.from(mobileNav.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Resources'),
    )!
    await act(async () => {
      mobileResourcesBtn.click()
    })
    expect(mobileResourcesBtn.getAttribute('aria-expanded')).toBe('true')
    expect(mobileNav.textContent).toContain('Help center')

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggleBtn)

    await act(async () => {
      toggleBtn.click()
    })
    const reopenedHomeLink = Array.from(
      app.container.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Mobile navigation"] a'),
    ).find((a) => a.textContent?.trim() === 'Home')!
    await act(async () => {
      reopenedHomeLink.click()
    })
    await flush()
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false')
    expect(app.router.state.location.pathname).toBe('/')

    await act(async () => {
      toggleBtn.click()
    })
    const mobilePricingLink = Array.from(
      app.container.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Mobile navigation"] a'),
    ).find((a) => a.textContent?.trim() === 'Pricing')!
    await act(async () => {
      mobilePricingLink.click()
    })
    await flush()
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false')
    expect(app.router.state.location.pathname).toBe('/pricing')

    await app.unmount()
  })

  it('does not show Home and FAQ as competing active items on the FAQ anchor', async () => {
    const app = await renderPublicAppAt('/#faq')

    const nav = app.container.querySelector('nav[aria-label="Main navigation"]')!
    const homeLink = Array.from(nav.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Home',
    )!
    const faqLink = Array.from(nav.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'FAQ',
    )!

    expect(homeLink.getAttribute('aria-current')).toBeNull()
    expect(homeLink.className).not.toContain('text-accent-text')
    expect(faqLink.getAttribute('aria-current')).toBe('page')
    expect(faqLink.className).toContain('text-accent-text')

    await app.unmount()
  })

  it('toggles theme inside PublicNavbar without route reload and excludes public chrome on /login', async () => {
    const app = await renderPublicAppAt('/pricing')

    const themeButtons = app.container.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="Switch to dark theme"]',
    )
    expect(themeButtons.length).toBeGreaterThan(0)

    await act(async () => {
      themeButtons[0]!.click()
    })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(app.router.state.location.pathname).toBe('/pricing')

    await app.unmount()

    const authApp = await renderPublicAppAt('/login')
    expect(authApp.container.querySelector('nav[aria-label="Main navigation"]')).toBeNull()
    expect(authApp.container.querySelector('footer')).toBeNull()
    expect(authApp.container.textContent).toContain('Standalone login')
    await authApp.unmount()
  })
})
