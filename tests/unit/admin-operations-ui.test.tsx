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
import { AdminAuditLogsPage } from '@/features/admin/audit/admin-audit-logs-page'
import { createAdminDataset } from '@/features/admin/fixtures/admin-fixtures'
import { AdminSystemHealthPage } from '@/features/admin/health/admin-system-health-page'
import { AdminOperationDetailPage } from '@/features/admin/operations/admin-operation-detail-page'
import { AdminOperationsPage } from '@/features/admin/operations/admin-operations-page'
import { ThemeProvider } from '@/lib/theme'
import type { AdminService } from '@/services/admin'
import { createInMemoryAdminStorage } from '@/services/mock/admin-store'
import { createMockAdminService } from '@/services/mock/admin'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const ADMIN_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}

const dataset = createAdminDataset()

interface Mounted {
  router: AnyRouter
  unmount: () => Promise<void>
}

let mounted: Mounted | null = null

function useTrailingSegment(): string {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  return pathname.split('/').filter(Boolean).pop() ?? ''
}

function buildRouter(adminService: AdminService, initialEntry: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    ),
  })

  const routes = [
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/ai-operations',
      component: () => <AdminOperationsPage adminService={adminService} />,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/ai-operations-failed',
      component: () => (
        <AdminOperationsPage adminService={adminService} initialFilter={{ status: 'failed' }} />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/ai-operations/$operationId',
      component: () => (
        <AdminOperationDetailPage operationId={useTrailingSegment()} adminService={adminService} />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/system-health',
      component: () => <AdminSystemHealthPage adminService={adminService} />,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/system-health-cli',
      component: () => (
        <AdminSystemHealthPage adminService={adminService} initialIssue="cli-sync" />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/audit-logs',
      component: () => <AdminAuditLogsPage adminService={adminService} />,
    }),
  ]

  return createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

function service(): AdminService {
  return createMockAdminService({
    dataset,
    delayMs: 0,
    storage: createInMemoryAdminStorage(),
  })
}

async function flushUi(rounds = 8) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mount(adminService: AdminService, initialEntry: string) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = buildRouter(adminService, initialEntry)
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

async function click(element: Element | null) {
  if (!element) throw new Error('Expected element to click')
  await act(async () => {
    ;(element as HTMLElement).click()
  })
  await flushUi()
}

beforeEach(() => {
  vi.restoreAllMocks()
  useMockSessionStore.getState().resetForTests(true)
  window.localStorage.clear()
  window.sessionStorage.clear()
  act(() => {
    useMockSessionStore.getState().signInMock({ ...ADMIN_USER }, { onboardingStatus: 'completed' })
  })
})

afterEach(async () => {
  if (mounted) await mounted.unmount()
  document.body.innerHTML = ''
})

describe('F24 AI operations UI', () => {
  it('shows period metrics and consumes the failed-generation filter', async () => {
    await mount(service(), '/admin/ai-operations')

    let text = document.body.textContent ?? ''
    expect(text).toContain('AI Operations')
    expect(text).toContain('Operations')
    expect(text).toContain('Average duration')
    expect(text).toContain('48s')
    expect(text).toContain('Showing 5 records')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(5)
    expect(text).toContain('Completed')
    expect(text).toContain('Failed')

    await mounted?.unmount()
    await mount(service(), '/admin/ai-operations-failed')
    text = document.body.textContent ?? ''
    expect(document.querySelectorAll('tbody tr')).toHaveLength(3)
    expect(text).toContain('Showing 3 records')
  })

  it('reviews usage and requests a retry from the failure investigation', async () => {
    await mount(service(), '/admin/ai-operations/admin-ai-failed-1')

    let text = document.body.textContent ?? ''
    expect(text).toContain('OP-1001 — Discovery analysis')
    expect(text).toContain('Provider timeout (sanitized)')
    expect(text).toContain('Requires review')
    expect(text).toContain('Usage accounting requires review')

    await click(findButton('Review usage'))
    text = document.body.textContent ?? ''
    expect(text).toContain('Usage accounting reviewed')
    expect(text).toContain('Applied')

    await click(findButton('Retry operation'))
    text = document.body.textContent ?? ''
    expect(text).toContain('Retry requested')
    const retry = findButton('Retry operation')
    expect(retry?.disabled).toBe(true)
  })
})

describe('F24 system health and audit UI', () => {
  it('renders simulated services, CLI issues, and incident detail', async () => {
    await mount(service(), '/admin/system-health')

    const text = document.body.textContent ?? ''
    expect(text).toContain('System Health')
    expect(text).toContain('Application API')
    expect(text).toContain('AI provider')
    expect(text).toContain('Degraded')
    expect(text).toContain('Queued: 4')
    expect(text).toContain('CLI synchronization issues')
    expect(text).toContain('2 unresolved')
    expect(text).toContain('Incident history')

    await click(findButton('View'))
    expect(document.body.textContent).toContain('Elevated generation failures')
    expect(document.body.textContent).toContain('Investigating')
  })

  it('consumes the CLI sync issue filter intent', async () => {
    await mount(service(), '/admin/system-health-cli')
    expect(document.body.textContent).toContain('Filtered to CLI synchronization failures')
    expect(findButton('Clear filter')).not.toBeNull()
  })

  it('renders audit entries with a detail dialog', async () => {
    await mount(service(), '/admin/audit-logs')

    const text = document.body.textContent ?? ''
    expect(text).toContain('Audit Logs')
    expect(text).toContain('Account banned')
    expect(text).toContain('Performed by')
    expect(text).toContain('Showing 25 records')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(25)

    await click(findButton('View'))
    expect(document.body.textContent).toContain('Success')
    expect(document.body.textContent).toContain('Simulated')
  })
})
