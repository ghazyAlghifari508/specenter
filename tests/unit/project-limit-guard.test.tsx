// @vitest-environment jsdom
import { setTimeout as delay } from 'node:timers/promises'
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
import { createFreeBillingRecord } from '@/features/billing/domain/billing-fixtures'
import type {
  AccountBillingRecord,
  BillingSubscription,
} from '@/features/billing/domain/billing-schema'
import { IdeaComposerPage } from '@/features/discovery/idea-composer-page'
import { resolveProjectLimit } from '@/features/projects/domain/project-limit'
import { ProjectLibraryPage } from '@/features/projects/project-library-page'
import { ThemeProvider } from '@/lib/theme'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { writeBillingRecord } from '@/services/mock/billing-store'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'

vi.mock('@/lib/auth-client', () => ({
  authClient: { signOut: vi.fn(() => Promise.resolve()) },
}))

vi.mock('@/services/billing-client', async () => {
  const { createMockBillingService } = await import('@/services/mock/billing')
  return { serverBillingService: createMockBillingService({ requireSession: false }) }
})

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-limit-01',
  displayName: 'Limit Tester',
  email: 'limit@example.com',
  provider: 'google' as const,
}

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

function billingRecordForPlan(
  planId: BillingSubscription['planId'],
  status: BillingSubscription['status'],
): AccountBillingRecord {
  const record = createFreeBillingRecord(TEST_USER.id, '2026-12-28T00:00:00.000Z')
  return {
    ...record,
    subscription:
      status === 'free'
        ? record.subscription
        : {
            ...record.subscription,
            planId,
            status,
            billingInterval: 'monthly',
            periodStart: '2026-12-01T00:00:00.000Z',
            periodEnd: '2099-01-01T00:00:00.000Z',
            revision: 1,
          },
  }
}

function seedProjects(count: number): void {
  seedMockProjectLibrary({
    ownerId: TEST_USER.id,
    initialized: true,
    projects: createSourceProjectFixtures(TEST_USER.id).slice(0, count),
  })
}

function createLimitTestRouter({
  initialEntry,
  projectService,
}: {
  initialEntry: string
  projectService: ProjectService
}) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider defaultPreference="light">
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    ),
  })

  const dashboardRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_dashboard',
    component: () => (
      <DashboardLayout projectService={projectService}>
        <Outlet />
      </DashboardLayout>
    ),
  })

  const appRoute = createRoute({
    getParentRoute: () => dashboardRoute,
    path: '/app',
    component: () => <ProjectLibraryPage mode="all" projectService={projectService} />,
  })

  const newProjectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/new',
    component: () => <IdeaComposerPage projectService={projectService} />,
  })

  const billingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing',
    component: () => <div data-testid="billing-target">Plan &amp; billing</div>,
  })

  const routeTree = rootRoute.addChildren([
    dashboardRoute.addChildren([appRoute]),
    newProjectRoute,
    billingRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function flushUi(rounds = 8) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await delay(0)
    })
  }
}

async function mountAt(initialEntry: string) {
  const projectService = createMockProjectService()
  const router = createLimitTestRouter({ initialEntry, projectService })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)

  await act(async () => {
    await router.load()
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })
  await flushUi()

  return {
    container,
    router,
    projectService,
    async unmount() {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

function getCreateControls(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('main button, main a, aside button, aside a'),
  ).filter((el) => el.textContent?.includes('Create project'))
}

describe('project creation limit guard', () => {
  const mounted: Array<{ unmount: () => Promise<void> }> = []

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    clearMockProjectLibrary()
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })
    vi.stubGlobal('matchMedia', createMatchMediaMock())
  })

  afterEach(async () => {
    while (mounted.length > 0) {
      const app = mounted.pop()
      if (app) {
        await app.unmount()
      }
    }
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('blocks Free-plan creation controls at the limit and explains the limit without navigating', async () => {
    seedProjects(1)
    const app = await mountAt('/app')
    mounted.push(app)

    const controls = getCreateControls(app.container)
    expect(controls).toHaveLength(2)
    for (const control of controls) {
      expect(control.tagName).toBe('BUTTON')
      expect(control.getAttribute('aria-disabled')).toBe('true')
    }
    expect(app.container.querySelector('main a[href="/projects/new"]')).toBeNull()
    expect(app.container.querySelector('aside a[href="/projects/new"]')).toBeNull()

    const mainCreate = controls.find((control) => control.closest('main')) as HTMLButtonElement
    await act(async () => {
      mainCreate.click()
    })
    await flushUi()

    expect(app.router.state.location.pathname).toBe('/app')
    const dialog = document.body.querySelector('[role="alertdialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.textContent).toContain('Project limit reached')
    expect(dialog!.textContent).toContain(
      'Your Free plan allows 1 project. Delete a project or upgrade your plan to create another.',
    )

    const viewPlans = Array.from(dialog!.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'View plans',
    )
    expect(viewPlans).toBeDefined()
    await act(async () => {
      viewPlans!.click()
    })
    await flushUi()
    expect(app.router.state.location.pathname).toBe('/settings/billing')
  })

  it('keeps Starter below its 3-project limit actionable and blocks at the limit', async () => {
    writeBillingRecord(billingRecordForPlan('starter', 'active'))
    seedProjects(2)

    const below = await mountAt('/app')
    mounted.push(below)

    const availableLinks = below.container.querySelectorAll('a[href="/projects/new"]')
    expect(availableLinks.length).toBeGreaterThanOrEqual(2)
    const mainLink = below.container.querySelector(
      'main a[href="/projects/new"]',
    ) as HTMLAnchorElement
    await act(async () => {
      mainLink.click()
    })
    await flushUi()
    expect(below.router.state.location.pathname).toBe('/projects/new')
    expect(below.container.textContent).toContain('What are you building?')
    await below.unmount()
    mounted.pop()

    seedProjects(3)
    const atLimit = await mountAt('/app')
    mounted.push(atLimit)

    const controls = getCreateControls(atLimit.container)
    expect(controls).toHaveLength(2)
    expect(controls.every((control) => control.getAttribute('aria-disabled') === 'true')).toBe(true)
    await act(async () => {
      ;(controls.find((control) => control.closest('aside')) as HTMLButtonElement).click()
    })
    await flushUi()
    expect(atLimit.router.state.location.pathname).toBe('/app')
    const dialog = document.body.querySelector('[role="alertdialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.textContent).toContain(
      'Your Starter plan allows 3 projects. Delete a project or upgrade your plan to create another.',
    )
  })

  it('blocks direct /projects/new visits at the limit before showing the composer', async () => {
    seedProjects(1)
    const app = await mountAt('/projects/new')
    mounted.push(app)

    expect(app.container.querySelector('textarea')).toBeNull()
    const dialog = document.body.querySelector('[role="alertdialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.textContent).toContain('Project limit reached')
    expect(await app.projectService.listProjects({ ownerId: TEST_USER.id })).toHaveLength(1)

    const closeButton = Array.from(dialog!.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Close',
    )
    expect(closeButton).toBeDefined()
    await act(async () => {
      closeButton!.click()
    })
    await flushUi()
    expect(app.router.state.location.pathname).toBe('/app')
  })

  it('resolves Free, Starter, expired-paid, and unlimited plan limits consistently', () => {
    const free = billingRecordForPlan('free', 'free')
    const starter = billingRecordForPlan('starter', 'active')
    const expiredStarter = billingRecordForPlan('starter', 'expired')
    const max = billingRecordForPlan('max', 'active')

    expect(resolveProjectLimit(free, 0)).toMatchObject({ planId: 'free', limit: 1, reached: false })
    expect(resolveProjectLimit(free, 1)).toMatchObject({ planId: 'free', limit: 1, reached: true })
    expect(resolveProjectLimit(starter, 2)).toMatchObject({
      planId: 'starter',
      limit: 3,
      reached: false,
    })
    expect(resolveProjectLimit(starter, 3)).toMatchObject({
      planId: 'starter',
      limit: 3,
      reached: true,
    })
    expect(resolveProjectLimit(expiredStarter, 1)).toMatchObject({
      planId: 'free',
      limit: 1,
      reached: true,
    })
    expect(resolveProjectLimit(max, 99)).toBeNull()
  })
})
