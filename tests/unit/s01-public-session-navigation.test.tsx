// @vitest-environment jsdom
/**
 * S01 — session-aware public navigation.
 *
 * Verifies that the public chrome renders the authenticated action set from the
 * server-resolved session (one Workspace button) and the unauthenticated set
 * otherwise, across desktop and mobile, without a wrong-state flash.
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
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicLayout } from '@/components/layout/public/public-layout'
import { PUBLIC_WORKSPACE_DESTINATION } from '@/components/layout/public/public-session-actions'
import { IdeaComposer } from '@/features/landing/components/idea-composer'
import { readPendingIdeaDraft } from '@/lib/pending-idea'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import type { SessionSnapshot } from '@/schemas/auth-onboarding'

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

function buildSnapshot(): SessionSnapshot {
  return {
    user: {
      id: 'account-1',
      displayName: 'Goji',
      email: 'owner@example.com',
      provider: 'google',
      avatar: null,
      providerAccountId: 'google:1',
      providerUsername: null,
      profileUpdatedAt: '2026-01-01T00:00:00.000Z',
      profileRevision: 0,
      isAdmin: true,
    },
    onboardingStatus: 'completed',
    committedPreferences: null,
  }
}

/** The only router surface these tests assert on: the current location. */
interface TestRouterLocation {
  state: { location: { pathname: string } }
}

interface MountedApp {
  container: HTMLElement
  router: TestRouterLocation
  unmount: () => Promise<void>
}

function buildRouter(sessionSnapshot: SessionSnapshot | null | undefined, initialEntry = '/') {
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
      <PublicLayout sessionSnapshot={sessionSnapshot}>
        <Outlet />
      </PublicLayout>
    ),
  })

  const homeRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/',
    component: () => <div>Home</div>,
  })
  const pricingRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/pricing',
    component: () => <div>Pricing</div>,
  })
  const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/app',
    component: () => <div data-testid="route-app">Workspace</div>,
  })
  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/register',
    component: () => <div data-testid="route-register">Register</div>,
  })
  const newProjectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/new',
    component: () => <div data-testid="route-new-project">New project</div>,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([
      publicLayoutRoute.addChildren([homeRoute, pricingRoute]),
      appRoute,
      registerRoute,
      newProjectRoute,
    ]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function mountApp(
  sessionSnapshot: SessionSnapshot | null | undefined,
  initialEntry = '/',
): Promise<MountedApp> {
  const router = buildRouter(sessionSnapshot, initialEntry)
  await router.load()

  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)

  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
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

function actionsText(container: HTMLElement, selector: string): string[] {
  return Array.from(container.querySelectorAll(`${selector} a`)).map(
    (anchor) => anchor.textContent?.trim() ?? '',
  )
}

describe('session-aware public navigation', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', createMatchMediaMock())
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    window.sessionStorage.clear()
    window.localStorage.removeItem(THEME_STORAGE_KEY)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders Log in and Get started for an unauthenticated visitor', async () => {
    const app = await mountApp(null)
    const desktopActions = actionsText(app.container, 'div.hidden.items-center.gap-2.md\\:flex')

    expect(desktopActions).toEqual(['Log in', 'Get started'])
    expect(app.container.querySelector('nav[aria-label="Main navigation"]')).toBeTruthy()
    await app.unmount()
  })

  it('replaces both actions with one Workspace button for an authenticated visitor', async () => {
    const app = await mountApp(buildSnapshot())
    const desktopActions = actionsText(app.container, 'div.hidden.items-center.gap-2.md\\:flex')

    expect(desktopActions).toEqual(['Workspace'])
    expect(app.container.textContent).not.toContain('Get started')

    const workspaceLink = Array.from(app.container.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Workspace',
    )!
    expect(workspaceLink.getAttribute('href')).toBe(PUBLIC_WORKSPACE_DESTINATION)
    // Existing primary button styling is preserved.
    expect(workspaceLink.className).toContain('bg-accent')

    await act(async () => {
      workspaceLink.click()
    })
    expect(app.router.state.location.pathname).toBe('/app')

    await app.unmount()
  })

  it('keeps the mobile navigation session-aware', async () => {
    const authenticated = await mountApp(buildSnapshot())
    const toggle = authenticated.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open navigation menu"]',
    )!
    await act(async () => {
      toggle.click()
    })

    const panel = authenticated.container.querySelector('#public-mobile-navigation-panel')!
    expect(panel.textContent).toContain('Workspace')
    expect(panel.textContent).not.toContain('Get started')

    const mobileWorkspace = Array.from(panel.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Workspace',
    )!
    await act(async () => {
      mobileWorkspace.click()
    })
    expect(authenticated.router.state.location.pathname).toBe('/app')
    await authenticated.unmount()

    const anonymous = await mountApp(null)
    const anonToggle = anonymous.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open navigation menu"]',
    )!
    await act(async () => {
      anonToggle.click()
    })
    const anonPanel = anonymous.container.querySelector('#public-mobile-navigation-panel')!
    expect(anonPanel.textContent).toContain('Log in')
    expect(anonPanel.textContent).toContain('Get started')
    await anonymous.unmount()
  })

  it('renders the same actions the server-resolved snapshot describes', async () => {
    // The `_public` loader always supplies a resolved snapshot (null when
    // signed out), so the server-rendered markup and the hydration render agree.
    const anonymous = await mountApp(null)
    expect(actionsText(anonymous.container, 'div.hidden.items-center.gap-2.md\\:flex')).toEqual([
      'Log in',
      'Get started',
    ])
    await anonymous.unmount()

    const authenticated = await mountApp(buildSnapshot())
    expect(actionsText(authenticated.container, 'div.hidden.items-center.gap-2.md\\:flex')).toEqual(
      ['Workspace'],
    )
    await authenticated.unmount()
  })
})

describe('authentication-aware composer submit', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', createMatchMediaMock())
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    window.sessionStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function mountComposer(sessionSnapshot: SessionSnapshot | null) {
    const rootRoute = createRootRoute({
      component: () => (
        <ThemeProvider defaultPreference="light">
          <PublicLayout sessionSnapshot={sessionSnapshot}>
            <Outlet />
          </PublicLayout>
        </ThemeProvider>
      ),
    })
    const homeRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/',
      component: () => <IdeaComposer testId="composer" />,
    })
    const registerRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/register',
      component: () => <div>Register</div>,
    })
    const newProjectRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/new',
      component: () => <div>New project</div>,
    })

    return createRouter({
      routeTree: rootRoute.addChildren([homeRoute, registerRoute, newProjectRoute]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
  }

  async function submitComposer(sessionSnapshot: SessionSnapshot | null) {
    vi.useFakeTimers()
    const router = mountComposer(sessionSnapshot)
    await router.load()

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })

    const form = container.querySelector('[data-testid="composer"]') as HTMLFormElement
    const textarea = form.querySelector('textarea')!
    const descriptor = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      'value',
    )
    await act(async () => {
      descriptor?.set?.call(textarea, 'A budgeting app')
      textarea.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(220)
    })

    const pathname = router.state.location.pathname
    vi.useRealTimers()
    await act(async () => {
      root.unmount()
    })
    container.remove()
    return pathname
  }

  it('sends an authenticated visitor straight to the workspace composer', async () => {
    expect(await submitComposer(buildSnapshot())).toBe('/projects/new')
  })

  it('sends an unauthenticated visitor through registration, keeping the draft', async () => {
    expect(await submitComposer(null)).toBe('/register')
    expect(readPendingIdeaDraft()?.idea).toBe('A budgeting app')
  })
})
