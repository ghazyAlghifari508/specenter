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
import { OnboardingPage } from '@/features/onboarding/onboarding-page'
import { ProjectLibraryPage } from '@/features/projects/project-library-page'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import {
  parseOnboardingStepParam,
  sanitizeInternalRedirect,
  type AuthOutcome,
} from '@/schemas/auth-onboarding'
import { LEGACY_MOCK_SESSION_STORAGE_KEY } from '@/lib/legacy-storage'
import type { AuthService, SignInWithProviderResult } from '@/services/auth'
import { useSessionBootstrap, useSessionStore } from '@/stores/session'

vi.mock('@/services/auth-functions', () => ({
  fetchSessionSnapshot: () => Promise.resolve(null),
  fetchAccountProfile: () => Promise.resolve({ ok: false, reason: 'session' }),
  saveAccountProfileFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  commitOnboardingFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  fetchAdminAccessFn: () => Promise.resolve('unauthenticated'),
  fetchAccountRestrictionFn: () => Promise.resolve(null),
}))

const TEST_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
}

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
  router: ReturnType<typeof createAuthTestRouter>
  unmount: () => Promise<void>
}

function createAuthTestRouter({
  initialEntry = '/login',
  authService,
  outcomeOverride,
}: {
  initialEntry?: string
  authService?: AuthService
  outcomeOverride?: AuthOutcome
} = {}) {
  function TestRoot() {
    // Mirrors the application root: session bootstrap happens once, here.
    useSessionBootstrap()
    return (
      <ThemeProvider defaultPreference="light">
        <Outlet />
      </ThemeProvider>
    )
  }

  const rootRoute = createRootRoute({ component: TestRoot })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: (search: Record<string, unknown>): { redirect?: string; error?: string } => ({
      ...(typeof search.redirect === 'string' && search.redirect.length > 0
        ? { redirect: search.redirect }
        : {}),
      ...(typeof search.error === 'string' && search.error.length > 0
        ? { error: search.error }
        : {}),
    }),
    component: () => {
      const { redirect } = loginRoute.useSearch()
      return (
        <AuthPage
          mode="login"
          redirectParam={redirect}
          authService={authService}
          outcomeOverride={outcomeOverride}
        />
      )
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
      return (
        <AuthPage
          mode="register"
          redirectParam={redirect}
          authService={authService}
          outcomeOverride={outcomeOverride}
        />
      )
    },
  })

  const onboardingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/onboarding',
    validateSearch: (search: Record<string, unknown>) => ({
      step: parseOnboardingStepParam(search.step),
      redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
    }),
    component: () => {
      const { step, redirect } = onboardingRoute.useSearch()
      return <OnboardingPage stepParam={step} redirectParam={redirect} />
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

  const contactRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/contact',
    component: () => <div>Contact support destination</div>,
  })

  const helpRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/help',
    component: () => <div>Help center destination</div>,
  })

  const privacyRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/privacy',
    component: () => <div>Privacy destination</div>,
  })

  const termsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/terms',
    component: () => <div>Terms destination</div>,
  })

  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <div>Public landing destination</div>,
  })

  const routeTree = rootRoute.addChildren([
    homeRoute,
    loginRoute,
    registerRoute,
    onboardingRoute,
    appRoute,
    contactRoute,
    helpRoute,
    privacyRoute,
    termsRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function mountAuthApp(options?: {
  initialEntry?: string
  authService?: AuthService
  outcomeOverride?: AuthOutcome
}): Promise<MountedApp> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createAuthTestRouter(options)

  await act(async () => {
    await router.load()
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })

  await flushMicrotasks(8)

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
  // Let query observers settle on a macrotask boundary.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

describe('F09 Authentication & Mock Session', () => {
  const mountedApps: MountedApp[] = []

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    useSessionStore.getState().resetForTests()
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

  it('renders standalone /login and /register without public navbar or password fields', async () => {
    const loginApp = await mountAuthApp({ initialEntry: '/login' })
    mountedApps.push(loginApp)

    expect(loginApp.container.textContent).toContain('Sign in to Specenter')
    expect(loginApp.container.textContent).toContain('Continue with Google')
    expect(loginApp.container.textContent).toContain('Continue with GitHub')
    expect(loginApp.container.querySelectorAll('input[type="password"]')).toHaveLength(0)
    expect(loginApp.container.querySelectorAll('input[type="email"]')).toHaveLength(0)
    expect(loginApp.container.querySelector('a[href="/features"]')).toBeNull()
    expect(loginApp.container.querySelector('a[href="/pricing"]')).toBeNull()
    expect(loginApp.container.querySelector('a[href="/register"]')?.textContent).toContain(
      'Sign up',
    )
    expect(loginApp.container.querySelector('a[href="/terms"]')).not.toBeNull()
    expect(loginApp.container.querySelector('a[href="/privacy"]')).not.toBeNull()
    expect(loginApp.container.querySelector('a[href="/help"]')).not.toBeNull()

    const registerApp = await mountAuthApp({ initialEntry: '/register' })
    mountedApps.push(registerApp)

    expect(registerApp.container.textContent).toContain('Create your account')
    expect(registerApp.container.querySelector('a[href="/login"]')?.textContent).toContain('Log in')
  })

  it('blocks duplicate provider requests while loading and never fabricates a session on success', async () => {
    let resolveAuth!: (result: SignInWithProviderResult) => void
    const authSpy = vi.fn().mockImplementation(
      () =>
        new Promise<SignInWithProviderResult>((resolve) => {
          resolveAuth = resolve
        }),
    )

    const app = await mountAuthApp({
      initialEntry: '/login',
      authService: { signInWithProvider: authSpy },
    })
    mountedApps.push(app)

    const buttons = Array.from(app.container.querySelectorAll('button'))
    const googleBtn = buttons.find((btn) =>
      btn.textContent?.includes('Google'),
    ) as HTMLButtonElement
    const githubBtn = buttons.find((btn) =>
      btn.textContent?.includes('GitHub'),
    ) as HTMLButtonElement

    await act(async () => {
      googleBtn.click()
    })

    expect(authSpy).toHaveBeenCalledTimes(1)
    expect(googleBtn.textContent).toContain('Connecting to Google...')
    expect(googleBtn.getAttribute('aria-busy')).toBe('true')
    expect(googleBtn.disabled).toBe(true)
    expect(githubBtn.disabled).toBe(true)

    await act(async () => {
      googleBtn.click()
      githubBtn.click()
    })
    expect(authSpy).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveAuth({ ok: true })
    })
    await flushMicrotasks()

    // The browser was handed to the provider; no client-side session exists
    // until the server validates the callback.
    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(app.router.state.location.pathname).toBe('/login')

    // A server-validated snapshot is what routes the account onward.
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'not-started' })
    await flushMicrotasks()
    expect(app.router.state.location.pathname).toBe('/onboarding')
  })

  it('shows an OAuth callback error and still allows a fresh sign-in attempt', async () => {
    const authSpy = vi.fn(async () => ({ ok: true as const }))
    const app = await mountAuthApp({
      initialEntry: '/login?error=1',
      authService: { signInWithProvider: authSpy },
    })
    mountedApps.push(app)

    expect(app.container.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't sign in. Please try again.",
    )
    const googleBtn = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Google'),
    ) as HTMLButtonElement
    await act(async () => {
      googleBtn.click()
    })
    await flushMicrotasks()
    expect(authSpy).toHaveBeenCalledTimes(1)
  })

  it('ignores stale pending auth resolution if user switches from Login to Register mid-flight', async () => {
    let resolveStaleAuth!: (result: SignInWithProviderResult) => void

    const authService: AuthService = {
      signInWithProvider: () =>
        new Promise((resolve) => {
          resolveStaleAuth = resolve
        }),
    }

    const app = await mountAuthApp({
      initialEntry: '/login',
      authService,
    })
    mountedApps.push(app)

    const githubBtn = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('GitHub'),
    ) as HTMLButtonElement

    await act(async () => {
      githubBtn.click()
    })
    expect(githubBtn.textContent).toContain('Connecting to GitHub...')

    const signUpLink = app.container.querySelector('a[href="/register"]') as HTMLAnchorElement
    await act(async () => {
      signUpLink.click()
    })
    await flushMicrotasks()

    expect(app.router.state.location.pathname).toBe('/register')

    await act(async () => {
      resolveStaleAuth({ ok: true })
    })
    await flushMicrotasks()

    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(app.router.state.location.pathname).toBe('/register')
  })

  it('displays distinct auth and network error messages without creating a session, and allows recovery', async () => {
    let nextOutcome: AuthOutcome = 'authentication-error'
    const dynamicService: AuthService = {
      signInWithProvider: () =>
        Promise.resolve(
          nextOutcome === 'success'
            ? { ok: true }
            : {
                ok: false,
                outcome: nextOutcome,
                message:
                  nextOutcome === 'network-error'
                    ? "Couldn't connect. Check your connection and try again."
                    : "Couldn't sign in. Please try again.",
              },
        ),
    }

    const app = await mountAuthApp({
      initialEntry: '/login',
      authService: dynamicService,
    })
    mountedApps.push(app)

    const googleBtn = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Google'),
    ) as HTMLButtonElement

    await act(async () => {
      googleBtn.click()
    })
    await flushMicrotasks()

    expect(app.container.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't sign in. Please try again.",
    )
    expect(useSessionStore.getState().status).toBe('unauthenticated')

    nextOutcome = 'network-error'
    await act(async () => {
      googleBtn.click()
    })
    await flushMicrotasks()

    expect(app.container.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't connect. Check your connection and try again.",
    )

    nextOutcome = 'success'
    await act(async () => {
      googleBtn.click()
    })
    await flushMicrotasks()

    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(app.container.querySelector('[role="alert"]')).toBeNull()
  })

  it('renders dedicated Account Conflict screen with Contact support link and Back to sign in recovery', async () => {
    const conflictService: AuthService = {
      signInWithProvider: () =>
        Promise.resolve({
          ok: false,
          outcome: 'account-conflict',
          message: 'An account already exists',
        }),
    }

    const app = await mountAuthApp({
      initialEntry: '/register',
      authService: conflictService,
    })
    mountedApps.push(app)

    const googleBtn = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Google'),
    ) as HTMLButtonElement

    await act(async () => {
      googleBtn.click()
    })
    await flushMicrotasks()

    expect(app.container.textContent).toContain('An account already exists')
    expect(app.container.textContent).toContain(
      'Try signing in with the provider you originally used, or contact support.',
    )
    expect(useSessionStore.getState().status).toBe('unauthenticated')

    const contactLink = app.container.querySelector('a[href*="/contact"]') as HTMLAnchorElement
    expect(contactLink).not.toBeNull()
    expect(contactLink.getAttribute('href')).toContain('topic=account')

    const backBtn = Array.from(app.container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Back to sign in'),
    ) as HTMLButtonElement
    await act(async () => {
      backBtn.click()
    })
    await flushMicrotasks()

    expect(app.router.state.location.pathname).toBe('/login')
    expect(app.container.textContent).toContain('Sign in to Specenter')
  })

  it('sanitizes internal redirect paths safely and rejects external/unsafe URLs', () => {
    expect(sanitizeInternalRedirect('/app')).toBe('/app')
    expect(sanitizeInternalRedirect('/pricing?billing=yearly#compare')).toBe(
      '/pricing?billing=yearly#compare',
    )
    expect(sanitizeInternalRedirect('https://evil.example/phish')).toBeNull()
    expect(sanitizeInternalRedirect('//evil.example/phish')).toBeNull()
    expect(sanitizeInternalRedirect('/\\evil.example')).toBeNull()
    expect(sanitizeInternalRedirect('javascript:alert(1)')).toBeNull()
    expect(sanitizeInternalRedirect('/login')).toBeNull()
    expect(sanitizeInternalRedirect('/onboarding')).toBeNull()
  })

  it('purges obsolete mock session storage and scopes signOut away from theme storage', async () => {
    window.localStorage.setItem(LEGACY_MOCK_SESSION_STORAGE_KEY, '{corrupt-json')
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')

    const returningApp = await mountAuthApp({ initialEntry: '/login' })
    mountedApps.push(returningApp)
    await flushMicrotasks()

    // Legacy prototype auth data is never read as identity, and is removed.
    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(window.localStorage.getItem(LEGACY_MOCK_SESSION_STORAGE_KEY)).toBeNull()

    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })
    await flushMicrotasks()
    expect(returningApp.router.state.location.pathname).toBe('/app')

    await useSessionStore.getState().clearSession()
    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('does not redirect prematurely while session status is initializing', async () => {
    const app = await mountAuthApp({ initialEntry: '/onboarding' })
    mountedApps.push(app)

    expect(useSessionStore.getState().status).not.toBe('initializing')
    // Before hydration resolves cleanly in tests where storage is empty, unauthenticated users go to /login
    expect(app.router.state.location.pathname).toBe('/login')
  })
})
