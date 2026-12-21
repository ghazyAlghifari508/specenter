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
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { createAdminDataset } from '@/features/admin/fixtures/admin-fixtures'
import { AccountRestrictionGate } from '@/features/admin/restriction/account-restriction-gate'
import { AdminSubscriptionDetailPage } from '@/features/admin/subscriptions/admin-subscription-detail-page'
import { AdminSubscriptionsPage } from '@/features/admin/subscriptions/admin-subscriptions-page'
import { AdminUserDetailPage } from '@/features/admin/users/admin-user-detail-page'
import { AdminUsersPage } from '@/features/admin/users/admin-users-page'
import { RestrictionDialog } from '@/features/admin/users/user-restriction-dialog'
import { ThemeProvider } from '@/lib/theme'
import type { AdminService } from '@/services/admin'
import { createInMemoryAdminStorage } from '@/services/mock/admin-store'
import { createMockAdminService } from '@/services/mock/admin'
import { useSessionStore } from '@/stores/session'

const restrictionResponse = vi.hoisted(() => ({
  current: null as { kind: 'suspended' | 'banned'; reason: string; endsAt: string | null } | null,
}))

vi.mock('@/services/auth-functions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/auth-functions')>()
  return { ...actual, fetchAccountRestrictionFn: async () => restrictionResponse.current }
})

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
  container: HTMLElement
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
      path: '/admin/users',
      component: () => <AdminUsersPage adminService={adminService} />,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/users/$userId',
      component: () => (
        <AdminUserDetailPage userId={useTrailingSegment()} adminService={adminService} />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/subscriptions',
      component: () => <AdminSubscriptionsPage adminService={adminService} />,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/subscriptions-ending',
      component: () => (
        <AdminSubscriptionsPage adminService={adminService} initialFilter={{ status: 'ending' }} />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/subscriptions/$subscriptionId',
      component: () => (
        <AdminSubscriptionDetailPage
          subscriptionId={useTrailingSegment()}
          adminService={adminService}
        />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/restricted',
      component: () => (
        <AccountRestrictionGate accountId="mock-user-github-01">
          <div>User app content</div>
        </AccountRestrictionGate>
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/contact',
      component: () => <div>Contact support page</div>,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/login',
      component: () => <div>Sign in</div>,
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

async function mountPlain(element: ReactNode) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  await act(async () =>
    root.render(<QueryClientProvider client={queryClient}>{element}</QueryClientProvider>),
  )
  await flushUi(2)
  return {
    unmount: async () => {
      await act(async () => root.unmount())
      container.remove()
    },
  }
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

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement | null, value: string) {
  if (!element) throw new Error('Expected a form control')
  const prototype =
    element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  setter?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

async function typeInto(element: HTMLInputElement | HTMLTextAreaElement | null, value: string) {
  await act(async () => {
    setNativeValue(element, value)
  })
  await flushUi()
}

beforeEach(() => {
  vi.restoreAllMocks()
  restrictionResponse.current = null
  useSessionStore.getState().resetForTests()
  window.localStorage.clear()
  window.sessionStorage.clear()
  act(() => {
    useSessionStore.getState().signInForTests({ ...ADMIN_USER }, { onboardingStatus: 'completed' })
  })
})

afterEach(async () => {
  if (mounted) await mounted.unmount()
  document.body.innerHTML = ''
})

describe('F22 users management UI', () => {
  it('renders users, searches, and supports current-page selection', async () => {
    await mount(service(), '/admin/users')

    expect(document.body.textContent).toContain('1,248 users')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(25)

    const search = document.querySelector<HTMLInputElement>('input[aria-label="Search users"]')
    await typeInto(search, 'jamie.wilson@example.com')

    expect(document.body.textContent).toContain('1 matching users')
    expect(document.body.textContent).toContain('Jamie Wilson')
    expect(document.body.textContent).toContain('jamie.wilson@example.com')

    await click(document.querySelector('[aria-label="Select all rows on this page"]'))
    expect(document.body.textContent).toContain('1 selected')
    expect(document.body.textContent).toContain('Bulk actions')
    expect(document.body.textContent).toContain('Clear')
  })

  it('renders user detail tabs and synthesized account history', async () => {
    await mount(service(), '/admin/users/admin-user-0001')

    const text = document.body.textContent ?? ''
    expect(text).toContain('Jamie Wilson')
    expect(text).toContain('jamie.wilson@example.com')
    expect(text).toContain('usr_1042')
    expect(text).toContain('Account information')
    expect(text).toContain('Sign-in provider')
    expect(text).toContain('Current subscription')
    expect(text).toContain('Pro — Monthly')
    expect(text).toContain('42 / 100')

    await click(findButton('Account history'))
    expect(document.body.textContent).toContain('Payment confirmed')

    await click(findButton('Subscription'))
    expect(document.body.textContent).toContain('Open subscription detail')
  })
})

describe('F22 subscriptions management UI', () => {
  it('consumes the ending-subscription filter intent', async () => {
    await mount(service(), '/admin/subscriptions-ending')

    expect(document.body.textContent).toContain('8 matching subscriptions')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(8)
    expect(document.body.textContent).toContain('Ending')
  })

  it('renders subscription detail and represents unavailable commercial actions honestly', async () => {
    await mount(service(), '/admin/subscriptions/sub_2041')

    const text = document.body.textContent ?? ''
    expect(text).toContain('sub_2041 — Jamie Wilson')
    expect(text).toContain('Pro (Monthly)')
    expect(text).toContain('Linked transaction')
    expect(text).toContain('TX-')
    expect(text).toContain('42%')
    expect(text).toContain('unavailable until commercial policy is approved')

    const correctUsage = findButton('Correct usage')
    expect(correctUsage?.disabled).toBe(true)
    expect(findButton('Revoke')?.disabled).toBe(true)
    expect(findButton('Change plan')?.disabled).toBe(true)
  })
})

describe('F22 restriction flows', () => {
  it('suspends an account through the approved dialog and persists the restriction', async () => {
    const admin = service()
    const onClose = vi.fn()
    const plain = await mountPlain(
      <ToastProvider>
        <RestrictionDialog
          action="suspend"
          adminAccountId={ADMIN_USER.id}
          adminService={admin}
          onClose={onClose}
          targets={[
            {
              id: 'mock-user-github-01',
              displayName: 'Alex Rivera',
              email: 'alex.rivera@example.com',
              accountStatus: 'active',
              restriction: null,
            },
          ]}
        />
      </ToastProvider>,
    )

    await click(findButton('Suspend account'))
    expect(document.body.textContent).toContain('Provide a short reason')
    expect(onClose).not.toHaveBeenCalled()

    await typeInto(document.querySelector<HTMLTextAreaElement>('textarea'), 'Policy violation')
    await click(findButton('Suspend account'))

    expect(onClose).toHaveBeenCalledTimes(1)
    const restriction = await admin.getAccountRestriction({
      accountId: 'mock-user-github-01',
      delayMs: 0,
    })
    expect(restriction?.kind).toBe('suspended')
    expect(restriction?.reason).toBe('Policy violation')
    await plain.unmount()
  })

  it('blocks the user application for a suspended signed-in account', async () => {
    restrictionResponse.current = {
      kind: 'suspended',
      reason: 'Violation of platform usage policy',
      endsAt: '2026-12-07T12:00:00.000Z',
    }

    await mount(service(), '/restricted')

    const text = document.body.textContent ?? ''
    expect(text).toContain('Account suspended')
    expect(text).toContain('Suspension ends: Dec 7, 2026.')
    expect(text).toContain('Contact support')
    expect(text).toContain('Log out')
    expect(text).not.toContain('User app content')
  })

  it('renders the banned restricted state without a suspension end date', async () => {
    restrictionResponse.current = {
      kind: 'banned',
      reason: 'Repeated abuse',
      endsAt: null,
    }

    await mount(service(), '/restricted')

    const text = document.body.textContent ?? ''
    expect(text).toContain('Account restricted')
    expect(text).toContain('You no longer have access to Specenter.')
    expect(text).not.toContain('Suspension ends')
    expect(text).not.toContain('User app content')
  })
})
