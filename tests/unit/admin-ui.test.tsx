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
import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { AdminAccessBoundary } from '@/features/admin/access/admin-access-boundary'
import {
  createAdminDataset,
  createEmptyAdminDataset,
} from '@/features/admin/fixtures/admin-fixtures'
import type { AdminOverviewReader } from '@/features/admin/hooks/use-admin-overview'
import { AdminOverviewPage } from '@/features/admin/overview/admin-overview-page'
import { RevenueChart } from '@/features/admin/overview/revenue-chart'
import { buildAdminOverviewSnapshot } from '@/features/admin/overview/overview-selectors'
import { AdminDataTable } from '@/features/admin/shared/admin-data-table'
import { AdminBulkSelectionBar } from '@/features/admin/shared/bulk-selection-bar'
import { AdminCursorPagination } from '@/features/admin/shared/cursor-pagination'
import { AdminNumberedPagination } from '@/features/admin/shared/numbered-pagination'
import { useCurrentPageSelection } from '@/features/admin/shared/selection'
import {
  ADMIN_SIDEBAR_STORAGE_KEY,
  readAdminSidebarPreference,
} from '@/features/admin/shell/sidebar-preference'
import { AdminShell } from '@/features/admin/shell/admin-shell'
import { ThemeProvider } from '@/lib/theme'
import { AdminReadError } from '@/services/admin'
import { createMockAdminService } from '@/services/mock/admin'
import { useSessionStore } from '@/stores/session'

const adminAccess = vi.hoisted(() => ({
  value: 'unauthenticated' as 'unauthenticated' | 'denied' | 'allowed',
}))

vi.mock('@/services/auth-functions', () => ({
  // Mirrors the server-authoritative access decision for the seeded identity.
  fetchAdminAccessFn: () => Promise.resolve(adminAccess.value),
  fetchAccountRestrictionFn: () => Promise.resolve(null),
  fetchSessionSnapshot: () => Promise.resolve(null),
  fetchAccountProfile: () => Promise.resolve({ ok: false, reason: 'session' }),
  saveAccountProfileFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  commitOnboardingFn: () => Promise.resolve({ ok: false, reason: 'session' }),
}))

vi.mock('@/lib/auth-client', () => ({
  authClient: { signOut: vi.fn(() => Promise.resolve()) },
}))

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

const ORDINARY_USER = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github' as const,
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}

const dataset = createAdminDataset()

interface Mounted {
  container: HTMLElement
  router: AnyRouter
  unmount: () => Promise<void>
}

let mounted: Mounted | null = null

function AdminShellPage({ label }: { label: string }) {
  return (
    <AdminAccessBoundary>
      <AdminShell>
        <div>{label} boundary</div>
      </AdminShell>
    </AdminAccessBoundary>
  )
}

function buildRouter(adminService: AdminOverviewReader, initialEntry = '/admin') {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    ),
  })

  const overviewRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin',
    component: () => (
      <AdminAccessBoundary>
        <AdminShell>
          <AdminOverviewPage adminService={adminService} />
        </AdminShell>
      </AdminAccessBoundary>
    ),
  })

  const stubPaths = [
    ['/admin/users', 'Users'],
    ['/admin/subscriptions', 'Subscriptions'],
    ['/admin/transactions', 'Transactions'],
    ['/admin/plans', 'Plans'],
    ['/admin/ai-operations', 'AI Operations'],
    ['/admin/system-health', 'System Health'],
    ['/admin/audit-logs', 'Audit Logs'],
  ] as const

  const stubs = stubPaths.map(([path, label]) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      component: () => <AdminShellPage label={label} />,
    }),
  )

  const userDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin/users/$userId',
    component: () => <AdminShellPage label="User detail" />,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Sign in</div>,
  })
  const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/app',
    component: () => <div>App</div>,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([
      overviewRoute,
      ...stubs,
      userDetailRoute,
      loginRoute,
      appRoute,
    ]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function flushUi(rounds = 8) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mount({
  adminService = createMockAdminService({ dataset, delayMs: 0 }),
  initialEntry = '/admin',
}: {
  adminService?: AdminOverviewReader
  initialEntry?: string
} = {}) {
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

function signIn(user: typeof ADMIN_USER | typeof ORDINARY_USER) {
  adminAccess.value = user === ADMIN_USER ? 'allowed' : 'denied'
  act(() => {
    useSessionStore
      .getState()
      .signInForTests({ ...user }, { onboardingStatus: 'completed', isAdmin: user === ADMIN_USER })
  })
}

beforeEach(() => {
  vi.restoreAllMocks()
  adminAccess.value = 'unauthenticated'
  useSessionStore.getState().resetForTests()
  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.classList.remove('dark')
  document.documentElement.style.colorScheme = ''
})

afterEach(async () => {
  if (mounted) await mounted.unmount()
  document.body.innerHTML = ''
})

describe('F21 admin shell and access boundary', () => {
  it('renders Overview for the configured administrative mock identity', async () => {
    signIn(ADMIN_USER)
    await mount()

    const text = document.body.textContent ?? ''
    expect(text).toContain('Admin')
    expect(text).toContain('Overview')
    expect(text).toContain('Total users')
    expect(text).toContain('1,248')
    expect(text).toContain('Active paid subscribers')
    expect(text).toContain('64')
    expect(text).toContain('Revenue')
    expect(text).toContain('Needs attention')
    expect(text).toContain('Recent transactions')
    expect(text).toContain('Jamie Wilson')
    expect(text).toContain('View all transactions')
    expect(text).toContain('Administrator')
    expect(text).toContain('Open Specenter')
    expect(text).not.toContain('Alex Morgan')

    const accountTrigger = document.querySelector(
      '[aria-label="Admin account menu for Jordan Lee"]',
    )
    expect(accountTrigger?.textContent).toContain('Jordan Lee')
    expect(accountTrigger?.textContent).toContain('Administrator')

    const openSpecenter = Array.from(document.querySelectorAll('a')).find((anchor) =>
      anchor.textContent?.includes('Open Specenter'),
    )
    expect(openSpecenter?.getAttribute('href')).toBe('/app')

    const viewAll = Array.from(document.querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'View all transactions',
    )
    expect(viewAll?.getAttribute('href')).toBe('/admin/transactions')
    expect(text).not.toContain('Pricing')

    const nav = document.querySelector('nav[aria-label="Administrative navigation"]')
    const labels = Array.from(nav?.querySelectorAll('a') ?? []).map((anchor) =>
      anchor.textContent?.trim(),
    )
    expect(labels).toEqual([
      'Overview',
      'Users',
      'Subscriptions',
      'Transactions',
      'Plans',
      'AI Operations',
      'System Health',
      'Audit Logs',
    ])
  })

  it('denies an ordinary authenticated mock user without loading or mounting admin data', async () => {
    signIn(ORDINARY_USER)
    const getOverview = vi.fn<AdminOverviewReader['getOverview']>()
    await mount({ adminService: { getOverview } })

    const text = document.body.textContent ?? ''
    expect(text).toContain('Access denied')
    expect(text).toContain("You don't have permission to access this page.")
    expect(text).toContain('Back to Specenter')
    expect(text).not.toContain('Total users')
    expect(text).not.toContain('Audit Logs')
    expect(getOverview).not.toHaveBeenCalled()
  })

  it('applies the same boundary to nested administrative routes', async () => {
    signIn(ORDINARY_USER)
    const { router } = await mount({ initialEntry: '/admin/users' })

    expect(router.state.location.pathname).toBe('/admin/users')
    expect(document.body.textContent).toContain('Access denied')
    expect(document.body.textContent).not.toContain('Users boundary')
  })

  it('sends an unauthenticated administrative visit through F09 login recovery', async () => {
    // Bootstrap resolves the server snapshot; here the resolved state is no session.
    useSessionStore.setState({ status: 'unauthenticated' })
    const { router } = await mount({ initialEntry: '/admin/users' })

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toMatchObject({ redirect: '/admin/users' })
    expect(document.body.textContent).toContain('Sign in')
  })

  it('does not mount administrative content while access is still resolving', async () => {
    signIn(ADMIN_USER)
    act(() => {
      useSessionStore.setState({ status: 'initializing' })
    })
    await mount()

    const text = document.body.textContent ?? ''
    // Shared generation-style loader with a visible page label.
    expect(text).toContain('Checking your access')
    expect(text).not.toContain('Resolving administrative access')
    expect(text).not.toContain('Total users')
    expect(text).not.toContain('Audit Logs')
  })

  it('does not grant administrative access through query parameters', async () => {
    signIn(ORDINARY_USER)
    await mount({
      adminService: createMockAdminService({ dataset, delayMs: 0 }),
      initialEntry: '/admin?admin=true&role=administrator',
    })

    expect(document.body.textContent).toContain('Access denied')
    expect(document.body.textContent).not.toContain('Total users')
  })

  it('ends the session on logout and returns to login', async () => {
    signIn(ADMIN_USER)
    const { router } = await mount()

    const trigger = document.querySelector('[aria-label="Admin account menu for Jordan Lee"]')
    await click(trigger)
    const logoutItem = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.includes('Log out'),
    )
    await click(logoutItem ?? null)

    expect(router.state.location.pathname).toBe('/login')
    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(useSessionStore.getState().user).toBeNull()
  })

  it('keeps the parent section active on nested detail routes', async () => {
    signIn(ADMIN_USER)
    await mount({ initialEntry: '/admin/users/admin-user-0001' })

    const header = document.querySelector('header')
    expect(header?.textContent).toContain('Users')
    const nav = document.querySelector('nav[aria-label="Administrative navigation"]')
    expect(nav?.querySelector('a[href="/admin/users"]')?.getAttribute('aria-current')).toBe('page')
    expect(nav?.querySelector('a[href="/admin"]')?.getAttribute('aria-current')).toBeNull()
    expect(document.body.textContent).toContain('User detail boundary')
  })

  it('derives topbar labels and active navigation from nested routes', async () => {
    signIn(ADMIN_USER)
    const { router } = await mount({ initialEntry: '/admin/users' })

    const header = document.querySelector('header')
    expect(header?.textContent).toContain('Users')

    const nav = document.querySelector('nav[aria-label="Administrative navigation"]')
    expect(nav?.querySelector('a[href="/admin/users"]')?.getAttribute('aria-current')).toBe('page')
    expect(nav?.querySelector('a[href="/admin"]')?.getAttribute('aria-current')).toBeNull()

    await act(async () => {
      await router.navigate({ to: '/admin/transactions' })
    })
    await flushUi()
    expect(document.querySelector('header')?.textContent).toContain('Transactions')
  })

  it('collapses and expands the Desktop sidebar without losing page state', async () => {
    signIn(ADMIN_USER)
    await mount()

    await click(document.querySelector('button[aria-label="Collapse navigation"]'))
    const aside = document.querySelector('aside[aria-label="Admin sidebar"]')
    expect(aside?.className).toContain('w-16')
    expect(readAdminSidebarPreference()).toBe('collapsed')
    expect(window.localStorage.getItem(ADMIN_SIDEBAR_STORAGE_KEY)).toBe('collapsed')
    expect(document.body.textContent).toContain('Recent transactions')

    await click(document.querySelector('button[aria-label="Expand navigation"]'))
    expect(aside?.className).toContain('w-60')
    expect(readAdminSidebarPreference()).toBe('expanded')
    expect(document.body.textContent).toContain('Total users')
  })

  it('keeps valid overview data across an Appearance change', async () => {
    signIn(ADMIN_USER)
    await mount()
    expect(document.body.textContent).toContain('1,248')

    await act(async () => {
      document.documentElement.classList.add('dark')
    })
    await flushUi(2)

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.body.textContent).toContain('1,248')
    expect(document.body.textContent).toContain('Recent transactions')
  })
})

describe('F21 overview states', () => {
  it('retries the actual administrative read after retrieval failure', async () => {
    signIn(ADMIN_USER)
    let calls = 0
    const flakyService: AdminOverviewReader = {
      async getOverview(request) {
        calls += 1
        if (calls === 1) {
          throw new AdminReadError('unavailable')
        }
        return buildAdminOverviewSnapshot({
          dataset,
          accountId: request.accountId,
          period: request.period,
        })
      },
    }

    await mount({ adminService: flakyService })
    expect(document.body.textContent).toContain("Couldn't load overview metrics.")
    expect(document.body.textContent).toContain(
      'Check your connection and retry loading platform metrics.',
    )
    expect(document.body.textContent).not.toContain('Total users')

    await click(findButton('Try again'))
    expect(calls).toBe(2)
    expect(document.body.textContent).toContain('Total users')
    expect(document.body.textContent).toContain('1,248')
  })

  it('shows Empty Platform only for an entirely empty dataset', async () => {
    signIn(ADMIN_USER)
    await mount({
      adminService: createMockAdminService({
        dataset: createEmptyAdminDataset(),
        delayMs: 0,
      }),
    })

    const text = document.body.textContent ?? ''
    expect(text).toContain('Empty Platform')
    expect(text).toContain('No platform activity yet.')
    expect(text).not.toContain('Total users')
    expect(text).not.toContain('Recent transactions')
  })

  it('reports genuine zero period activity without claiming the platform is empty', async () => {
    signIn(ADMIN_USER)
    const snapshot = buildAdminOverviewSnapshot({
      dataset,
      accountId: ADMIN_USER.id,
      period: 'this-month',
    })
    await mount({
      adminService: {
        async getOverview() {
          return { ...snapshot, newUsers: 0, revenue: { amountMinor: 0, currency: 'USD' } }
        },
      },
    })

    const text = document.body.textContent ?? ''
    expect(text).toContain('New users')
    expect(text).toContain('$0')
    expect(text).not.toContain('Empty Platform')
  })
})

interface HarnessRow {
  id: string
  name: string
}

function SelectionHarness() {
  const rows: HarnessRow[] = [
    { id: 'a', name: 'Alpha' },
    { id: 'b', name: 'Beta' },
    { id: 'c', name: 'Gamma' },
  ]
  const selection = useCurrentPageSelection(rows.map((row) => row.id))

  return (
    <div>
      <AdminDataTable
        columns={[{ id: 'name', header: 'Name', cell: (row: HarnessRow) => row.name }]}
        rows={rows}
        getRowId={(row) => row.id}
        selection={{
          selectedIds: selection.selectedIds,
          onToggleRow: selection.toggleRow,
          onToggleAll: selection.toggleAll,
          allVisibleSelected: selection.allVisibleSelected,
          someVisibleSelected: selection.someVisibleSelected,
        }}
      />
      <AdminBulkSelectionBar selectedCount={selection.selectedIds.size} onClear={selection.clear} />
    </div>
  )
}

function PaginationHarness({ initialPage = 99 }: { initialPage?: number }) {
  const [page, setPage] = useState(initialPage)

  return (
    <AdminNumberedPagination page={page} pageSize={25} totalItems={1_248} onPageChange={setPage} />
  )
}

async function mountPlain(element: ReactNode) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  await act(async () => root.render(element))
  await flushUi(2)
  return {
    container,
    unmount: async () => {
      await act(async () => root.unmount())
      container.remove()
    },
  }
}

describe('F21 shared administrative data components', () => {
  it('supports select-all, indeterminate state, and clear with actual IDs', async () => {
    await mountPlain(<SelectionHarness />)

    const header = document.querySelector<HTMLElement>(
      '[aria-label="Select all rows on this page"]',
    )
    expect(header?.getAttribute('aria-checked')).toBe('false')
    await click(header)
    expect(header?.getAttribute('aria-checked')).toBe('true')
    expect(document.body.textContent).toContain('3 selected')

    await click(document.querySelector('[aria-label="Select record b"]'))
    expect(document.body.textContent).toContain('2 selected')
    expect(header?.getAttribute('aria-checked')).toBe('mixed')

    await click(findButton('Clear'))
    expect(document.body.textContent).toContain('0 selected')
    expect(header?.getAttribute('aria-checked')).toBe('false')
  })

  it('reconciles an out-of-range numbered page to the last valid page', async () => {
    const mountedPlain = await mountPlain(<PaginationHarness />)

    expect(document.body.textContent).toContain('Showing 1,226–1,248 of 1,248')
    expect(document.querySelector('[aria-current="page"]')?.textContent).toBe('50')
    await mountedPlain.unmount()
  })

  it('reflects actual numbered pagination boundaries', async () => {
    const first = await mountPlain(<PaginationHarness initialPage={1} />)
    const firstPrevious = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Previous page"]',
    )
    const firstNext = document.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')
    expect(firstPrevious?.disabled).toBe(true)
    expect(firstNext?.disabled).toBe(false)
    await first.unmount()

    await mountPlain(<PaginationHarness initialPage={50} />)
    const lastPrevious = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Previous page"]',
    )
    const lastNext = document.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')
    expect(lastPrevious?.disabled).toBe(false)
    expect(lastNext?.disabled).toBe(true)
  })

  it('renders a genuine zero revenue series without invalid arithmetic', async () => {
    const buckets = ['Aug', 'Sep', 'Oct', 'Nov'].map((label, index) => ({
      monthKey: `2026-${String(index + 8).padStart(2, '0')}`,
      label,
      amount: { amountMinor: 0, currency: 'USD' },
    }))
    await mountPlain(<RevenueChart buckets={buckets} />)

    expect(document.body.textContent).toContain('$0')
    expect(document.querySelectorAll('[style*="height: 0%"]').length).toBe(4)
  })

  it('does not fabricate cursor totals and disables unavailable directions', async () => {
    await mountPlain(
      <AdminCursorPagination
        recordCount={25}
        pageSize={25}
        hasPrevious={false}
        hasNext={false}
        onPrevious={() => undefined}
        onNext={() => undefined}
      />,
    )

    expect(document.body.textContent).toContain('Showing 25 records')
    expect(document.body.textContent).not.toContain('of 1,248')
    const previous = findButton('Previous')
    const next = findButton('Next')
    expect(previous?.disabled).toBe(true)
    expect(next?.disabled).toBe(true)
  })
})
