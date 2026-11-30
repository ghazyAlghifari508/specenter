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
import { createAdminDataset } from '@/features/admin/fixtures/admin-fixtures'
import { AdminPlansPage } from '@/features/admin/plans/admin-plans-page'
import { AdminTransactionDetailPage } from '@/features/admin/transactions/admin-transaction-detail-page'
import { AdminTransactionsPage } from '@/features/admin/transactions/admin-transactions-page'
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
      path: '/admin/transactions',
      component: () => <AdminTransactionsPage adminService={adminService} />,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/transactions-pending',
      component: () => (
        <AdminTransactionsPage adminService={adminService} initialFilter={{ status: 'pending' }} />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/transactions/$transactionId',
      component: () => (
        <AdminTransactionDetailPage
          transactionId={useTrailingSegment()}
          adminService={adminService}
        />
      ),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/admin/plans',
      component: () => <AdminPlansPage adminService={adminService} />,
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

function setNativeValue(element: HTMLInputElement | null, value: string) {
  if (!element) throw new Error('Expected an input')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

async function typeInto(element: HTMLInputElement | null, value: string) {
  await act(async () => {
    setNativeValue(element, value)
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

describe('F23 transactions UI', () => {
  it('lists transactions and consumes the pending filter intent', async () => {
    await mount(service(), '/admin/transactions')
    expect(document.body.textContent).toContain('transactions')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(25)

    await mounted?.unmount()
    await mount(service(), '/admin/transactions-pending')
    expect(document.body.textContent).toContain('3 matching transactions')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(3)
    expect(document.body.textContent).toContain('Pending')
  })

  it('retries activation from the reconciliation detail', async () => {
    const unapplied = dataset.transactions.find(
      (transaction) => transaction.status === 'paid' && transaction.fulfillmentStatus !== 'applied',
    )
    expect(unapplied).toBeDefined()
    if (!unapplied) return

    await mount(service(), `/admin/transactions/${unapplied.id}`)

    let text = document.body.textContent ?? ''
    expect(text).toContain('Activation mismatch detected')
    expect(text).toContain('Retry activation without charging the user again.')
    expect(text).toContain(unapplied.providerReference)
    expect(text).toContain('Amount')

    const retry = findButton('Retry activation')
    expect(retry?.disabled).toBe(false)
    await click(retry)

    text = document.body.textContent ?? ''
    expect(text).toContain('Activation retried')
    expect(text).not.toContain('Activation mismatch detected')
    expect(text).toContain('Applied')
  })
})

describe('F23 plans & pricing UI', () => {
  it('reviews and confirms a plan price change', async () => {
    await mount(service(), '/admin/plans')

    let text = document.body.textContent ?? ''
    expect(text).toContain('Plans & Pricing')
    expect(text).toContain('Free')
    expect(text).toContain('$19.00')
    expect(text).toContain('100 / mo — Extra usage: Enabled')
    expect(text).toContain('Create plan')

    const editButtons = Array.from(document.querySelectorAll('button')).filter(
      (button) => button.textContent?.trim() === 'Edit',
    )
    expect(editButtons).toHaveLength(3)
    await click(editButtons[1] ?? null)

    expect(document.body.textContent).toContain('Edit plan — Pro')
    await typeInto(document.querySelector<HTMLInputElement>('input[type="number"]'), '25.00')
    await click(findButton('Review changes'))

    text = document.body.textContent ?? ''
    expect(text).toContain('Review plan changes')
    expect(text).toContain('$19.00 → $25.00')
    expect(text).toContain('Affected subscriptions')
    expect(text).toContain('Next billing period')

    await click(findButton('Confirm changes'))
    text = document.body.textContent ?? ''
    expect(text).toContain('Plan updated')
    expect(text).toContain('$25.00')
  })

  it('shows extra usage packages within the Plans surface', async () => {
    await mount(service(), '/admin/plans')

    await click(findButton('Extra usage packages'))
    const text = document.body.textContent ?? ''
    expect(text).toContain('50 AI usage')
    expect(text).toContain('$9.00')
    expect(text).toContain('Pro, Max — One-time')
    expect(text).toContain('Create package')

    await click(findButton('Create package'))
    expect(document.body.textContent).toContain('Create package')
    expect(document.body.textContent).toContain('Eligible plans')
  })
})
