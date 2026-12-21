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
import { DashboardLayout } from '@/components/layout/user/dashboard-layout'
import { ToastProvider } from '@/components/ui/toast'
import { AuthPage } from '@/features/auth/auth-page'
import { LandingPage } from '@/features/landing/landing-page'
import {
  PENDING_IDEA_STORAGE_KEY,
  readPendingIdeaDraft,
  savePendingIdeaDraft,
} from '@/lib/pending-idea'
import { OnboardingPage } from '@/features/onboarding/onboarding-page'
import {
  PLAN_SELECTION_STORAGE_KEY,
  readSelectedPlanDraft,
  saveSelectedPlanDraft,
} from '@/features/pricing/lib/plan-selection-handoff'
import { ProjectLibraryPage } from '@/features/projects/project-library-page'
import { IdeaComposerPage } from '@/features/discovery/idea-composer-page'
import { ThemeProvider } from '@/lib/theme'
import { parseOnboardingStepParam, type OnboardingStep } from '@/schemas/auth-onboarding'
import type { AuthService } from '@/services/auth'
import type { OnboardingService, SaveOnboardingResult } from '@/services/onboarding'
import { useSessionBootstrap, useSessionStore } from '@/stores/session'

const serverSession = vi.hoisted(() => ({
  snapshot: null as import('@/schemas/auth-onboarding').SessionSnapshot | null,
}))

vi.mock('@/services/auth-functions', () => ({
  // Mirrors a server-validated session: the snapshot reflects the account the
  // server would resolve from the request cookie, seeded by `seedSession`.
  fetchSessionSnapshot: () => Promise.resolve(serverSession.snapshot),
  fetchAccountProfile: () => Promise.resolve({ ok: false, reason: 'session' }),
  saveAccountProfileFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  commitOnboardingFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  fetchAdminAccessFn: () => Promise.resolve('unauthenticated'),
  fetchAccountRestrictionFn: () => Promise.resolve(null),
}))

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
  router: ReturnType<typeof createFlowRouter>
  unmount: () => Promise<void>
}

const testOnboardingService: OnboardingService = {
  savePreferences: (request) =>
    Promise.resolve<SaveOnboardingResult>({
      ok: true,
      onboardingStatus: request.skipped ? 'skipped' : 'completed',
      committedPreferences: request.preferences ?? null,
    }),
}

function createFlowRouter({
  initialEntry = '/onboarding',
  onboardingService,
}: {
  initialEntry?: string
  onboardingService?: OnboardingService
} = {}) {
  const instantAuthService: AuthService = {
    signInWithProvider: () => Promise.resolve({ ok: true }),
  }

  function TestRoot() {
    useSessionBootstrap()
    return (
      <ThemeProvider defaultPreference="light">
        <Outlet />
      </ThemeProvider>
    )
  }

  const rootRoute = createRootRoute({ component: TestRoot })

  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: LandingPage,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
      typeof search.redirect === 'string' && search.redirect.length > 0
        ? { redirect: search.redirect }
        : {},
    component: () => {
      const { redirect } = loginRoute.useSearch()
      return <AuthPage mode="login" redirectParam={redirect} authService={instantAuthService} />
    },
  })

  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/register',
    validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
      typeof search.redirect === 'string' && search.redirect.length > 0
        ? { redirect: search.redirect }
        : {},
    component: () => {
      const { redirect } = registerRoute.useSearch()
      return <AuthPage mode="register" redirectParam={redirect} authService={instantAuthService} />
    },
  })

  const onboardingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/onboarding',
    validateSearch: (
      search: Record<string, unknown>,
    ): { step?: OnboardingStep; redirect?: string } => {
      const parsedStep = parseOnboardingStepParam(search.step)
      const parsedRedirect =
        typeof search.redirect === 'string' && search.redirect.length > 0
          ? search.redirect
          : undefined
      return {
        ...(parsedStep !== undefined ? { step: parsedStep } : {}),
        ...(parsedRedirect !== undefined ? { redirect: parsedRedirect } : {}),
      }
    },
    component: () => {
      const { step, redirect } = onboardingRoute.useSearch()
      return (
        <OnboardingPage
          stepParam={step}
          redirectParam={redirect}
          onboardingService={onboardingService ?? testOnboardingService}
        />
      )
    },
  })

  const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/app',
    component: () => (
      <ToastProvider>
        <DashboardLayout>
          <ProjectLibraryPage mode="all" />
        </DashboardLayout>
      </ToastProvider>
    ),
  })

  const newProjectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/new',
    component: IdeaComposerPage,
  })

  const routeTree = rootRoute.addChildren([
    homeRoute,
    loginRoute,
    registerRoute,
    onboardingRoute,
    appRoute,
    newProjectRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function mountFlowApp(options?: {
  initialEntry?: string
  onboardingService?: OnboardingService
}): Promise<MountedApp> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createFlowRouter(options)

  await act(async () => {
    await router.load()
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })

  // Let the session bootstrap resolve before the test interacts.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  return {
    container,
    router,
    async unmount() {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

async function flushMicrotasks(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await Promise.resolve()
    })
  }
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

function findButtonByText(container: HTMLElement, text: string, exact = false): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find((btn) => {
    const content = btn.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    return exact ? content === text : content.includes(text)
  })
  if (!found) {
    throw new Error(`Button containing "${text}" not found`)
  }
  return found
}

function seedSession(
  user: Parameters<ReturnType<typeof useSessionStore.getState>['signInForTests']>[0],
  options?: Parameters<ReturnType<typeof useSessionStore.getState>['signInForTests']>[1],
): void {
  useSessionStore.getState().signInForTests(user, options)
  const state = useSessionStore.getState()
  if (state.user) {
    serverSession.snapshot = {
      user: state.user,
      onboardingStatus: state.onboardingStatus,
      committedPreferences: state.committedPreferences,
    }
  }
}

describe('F09 3-Step Onboarding & Cross-Page Handoffs', () => {
  const mountedApps: MountedApp[] = []

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    useSessionStore.getState().resetForTests()
    serverSession.snapshot = null
    vi.stubGlobal('matchMedia', createMatchMediaMock())
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  afterEach(async () => {
    while (mountedApps.length > 0) {
      const mounted = mountedApps.pop()
      if (mounted) {
        await mounted.unmount()
      }
    }
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('walks through all 3 onboarding steps, preserves answers across Back/Skip, and enforces None yet exclusivity', async () => {
    seedSession({
      id: 'mock-user-google-01',
      displayName: 'Jordan Lee',
      email: 'jordan.lee@example.com',
      provider: 'google',
    })

    const app = await mountFlowApp({ initialEntry: '/onboarding' })
    mountedApps.push(app)

    expect(app.container.textContent).toContain('Tell us about yourself')
    expect(app.container.querySelector('a[href="/pricing"]')).toBeNull()

    await act(async () => {
      findButtonByText(app.container, 'Vibe coder').click()
      findButtonByText(app.container, 'Intermediate').click()
    })

    expect(findButtonByText(app.container, 'Vibe coder').getAttribute('aria-checked')).toBe('true')
    expect(findButtonByText(app.container, 'Intermediate').getAttribute('aria-checked')).toBe(
      'true',
    )

    await act(async () => {
      findButtonByText(app.container, 'Continue').click()
    })
    await flushMicrotasks()

    expect(app.container.textContent).toContain('Your coding workflow')

    await act(async () => {
      findButtonByText(app.container, 'Claude Code').click()
      findButtonByText(app.container, 'Cursor').click()
      findButtonByText(app.container, 'Write prompts or notes').click()
    })

    expect(useSessionStore.getState().draftPreferences.codingTools).toEqual([
      'claude-code',
      'cursor',
    ])

    // Selecting None yet clears prior tool selections
    await act(async () => {
      findButtonByText(app.container, 'None yet').click()
    })
    expect(useSessionStore.getState().draftPreferences.codingTools).toEqual(['none-yet'])
    expect(findButtonByText(app.container, 'Claude Code').getAttribute('aria-checked')).toBe(
      'false',
    )

    // Re-selecting a tool removes None yet cleanly without duplicates
    await act(async () => {
      findButtonByText(app.container, 'Google Antigravity').click()
    })
    expect(useSessionStore.getState().draftPreferences.codingTools).toEqual(['google-antigravity'])
    expect(findButtonByText(app.container, 'None yet').getAttribute('aria-checked')).toBe('false')

    // Back to Step 1 preserves Step 1 & Step 2 answers
    await act(async () => {
      findButtonByText(app.container, 'Back').click()
    })
    await flushMicrotasks()
    expect(app.container.textContent).toContain('Tell us about yourself')
    expect(findButtonByText(app.container, 'Vibe coder').getAttribute('aria-checked')).toBe('true')

    // Per-step Skip advances while keeping Step 1 & Step 2 answers
    await act(async () => {
      findButtonByText(app.container, 'Skip', true).click()
    })
    await flushMicrotasks()
    expect(app.container.textContent).toContain('Your coding workflow')
    expect(findButtonByText(app.container, 'Google Antigravity').getAttribute('aria-checked')).toBe(
      'true',
    )

    await act(async () => {
      findButtonByText(app.container, 'Continue').click()
    })
    await flushMicrotasks()

    expect(app.container.textContent).toContain('Project preferences')

    await act(async () => {
      findButtonByText(app.container, 'SaaS products').click()
      findButtonByText(app.container, 'Define project requirements').click()
    })
    await act(async () => {
      findButtonByText(app.container, 'Get started').click()
    })
    await flushMicrotasks()

    expect(useSessionStore.getState().onboardingStatus).toBe('completed')
    expect(useSessionStore.getState().committedPreferences?.role).toBe('vibe-coder')
    expect(useSessionStore.getState().committedPreferences?.softwareTypes).toEqual([
      'saas-products',
    ])
    expect(app.router.state.location.pathname).toBe('/app')
  })

  it('shows Saving... lock on submit, preserves answers on save failure, and recovers on retry', async () => {
    seedSession({
      id: 'mock-user-google-01',
      displayName: 'Jordan Lee',
      email: 'jordan.lee@example.com',
      provider: 'google',
    })

    let resolveFirstSave!: (result: SaveOnboardingResult) => void
    const saveSpy = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstSave = resolve
          }),
      )
      .mockImplementationOnce((req) =>
        Promise.resolve<SaveOnboardingResult>({
          ok: true,
          onboardingStatus: req.skipped ? 'skipped' : 'completed',
          committedPreferences: req.preferences ?? null,
        }),
      )

    const app = await mountFlowApp({
      initialEntry: '/onboarding?step=3',
      onboardingService: { savePreferences: saveSpy },
    })
    mountedApps.push(app)

    await act(async () => {
      findButtonByText(app.container, 'Web applications').click()
    })

    const submitBtn = findButtonByText(app.container, 'Get started')
    await act(async () => {
      submitBtn.click()
    })

    expect(submitBtn.textContent).toContain('Saving...')
    expect(submitBtn.disabled).toBe(true)
    expect(findButtonByText(app.container, 'Back').disabled).toBe(true)
    expect(findButtonByText(app.container, 'Skip onboarding').disabled).toBe(true)

    await act(async () => {
      submitBtn.click()
    })
    expect(saveSpy).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveFirstSave({
        ok: false,
        message: "Couldn't save your preferences. Please try again.",
      })
    })
    await flushMicrotasks()

    expect(app.container.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't save your preferences. Please try again.",
    )
    expect(useSessionStore.getState().onboardingStatus).not.toBe('completed')
    expect(useSessionStore.getState().draftPreferences.softwareTypes).toEqual(['web-applications'])
    expect(findButtonByText(app.container, 'Web applications').getAttribute('aria-checked')).toBe(
      'true',
    )

    await act(async () => {
      findButtonByText(app.container, 'Get started').click()
    })
    await flushMicrotasks()

    expect(useSessionStore.getState().onboardingStatus).toBe('completed')
    expect(app.router.state.location.pathname).toBe('/app')
  })

  it('supports Skip onboarding without erasing partial answers and bypasses /onboarding afterwards', async () => {
    seedSession({
      id: 'mock-user-github-01',
      displayName: 'Alex Rivera',
      email: 'alex.rivera@example.com',
      provider: 'github',
    })

    const app = await mountFlowApp({ initialEntry: '/onboarding' })
    mountedApps.push(app)

    await act(async () => {
      findButtonByText(app.container, 'Software developer').click()
    })
    await act(async () => {
      findButtonByText(app.container, 'Skip onboarding').click()
    })
    await flushMicrotasks()

    expect(useSessionStore.getState().onboardingStatus).toBe('skipped')
    expect(useSessionStore.getState().draftPreferences.role).toBe('software-developer')
    expect(app.router.state.location.pathname).toBe('/app')

    // Re-mounting at /onboarding with a server-reported skipped status routes
    // back to /app. The browser holds no completion authority.
    useSessionStore.getState().resetForTests()
    seedSession(
      {
        id: 'mock-user-github-01',
        displayName: 'Alex Rivera',
        email: 'alex.rivera@example.com',
        provider: 'github',
      },
      { onboardingStatus: 'skipped' },
    )
    const reloaded = await mountFlowApp({ initialEntry: '/onboarding' })
    mountedApps.push(reloaded)
    await flushMicrotasks()
    expect(reloaded.router.state.location.pathname).toBe('/app')
  })

  it('preserves F04 landing idea draft and F05 pricing plan selection cleanly across auth, onboarding, and the composer without paid activation or query leakage', async () => {
    savePendingIdeaDraft('Build an automated onboarding and spec planner for indie devs.')
    saveSelectedPlanDraft('pro', 'yearly', 'pricing-cards')

    const app = await mountFlowApp({ initialEntry: '/register' })
    mountedApps.push(app)

    await act(async () => {
      findButtonByText(app.container, 'Continue with GitHub').click()
    })
    await flushMicrotasks()

    // The provider callback validated the account server-side; the client only
    // learns the result through a session snapshot.
    await act(async () => {
      seedSession(
        {
          id: 'mock-user-github-01',
          displayName: 'Alex Rivera',
          email: 'alex.rivera@example.com',
          provider: 'github',
        },
        { onboardingStatus: 'not-started' },
      )
    })
    await flushMicrotasks()

    expect(app.router.state.location.pathname).toBe('/onboarding')
    expect(app.router.state.location.href).not.toContain('indie')

    await act(async () => {
      findButtonByText(app.container, 'Continue').click()
    })
    await flushMicrotasks()
    await act(async () => {
      findButtonByText(app.container, 'Continue').click()
    })
    await flushMicrotasks()
    await act(async () => {
      findButtonByText(app.container, 'Get started').click()
    })
    await flushMicrotasks()

    // A carried-over landing idea lands directly in the Idea Composer.
    expect(app.router.state.location.pathname).toBe('/projects/new')
    expect(app.container.textContent).toContain('Idea carried over from landing page')
    expect(app.container.textContent).toContain(
      'Build an automated onboarding and spec planner for indie devs.',
    )
    expect(readPendingIdeaDraft()?.idea).toBe(
      'Build an automated onboarding and spec planner for indie devs.',
    )
    expect(readSelectedPlanDraft()?.planId).toBe('pro')

    // Invalid plan storage payload is safely rejected
    window.sessionStorage.setItem(
      PLAN_SELECTION_STORAGE_KEY,
      JSON.stringify({
        planId: 'invalid-plan',
        billingPeriod: 'yearly',
        source: 'pricing-cards',
        selectedAt: new Date().toISOString(),
      }),
    )
    expect(readSelectedPlanDraft()).toBeNull()

    // Sign out preserves pending F04 draft without throwing
    useSessionStore.getState().clearSession()
    await flushMicrotasks()
    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(window.sessionStorage.getItem(PENDING_IDEA_STORAGE_KEY)).not.toBeNull()
  })
})
