// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as UserRoute } from '@/routes/_user'
import { useSessionStore } from '@/stores/session'

describe('signed-out visit to a protected page', () => {
  let root: Root | null = null

  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    useSessionStore.getState().resetForTests()
  })

  afterEach(async () => {
    await act(async () => root?.unmount())
    root = null
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('asks to sign in and keeps the requested page as the destination', async () => {
    const rootRoute = createRootRoute()
    const userRoute = createRoute({
      getParentRoute: () => rootRoute,
      id: '_user',
      component: UserRoute.options.component,
    })
    const historyRoute = createRoute({
      getParentRoute: () => userRoute,
      path: '/settings/billing/history',
    })
    const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login' })
    const router = createRouter({
      routeTree: rootRoute.addChildren([userRoute.addChildren([historyRoute]), loginRoute]),
      history: createMemoryHistory({ initialEntries: ['/settings/billing/history?page=2'] }),
    })
    const container = document.body.appendChild(document.createElement('div'))
    root = createRoot(container)
    await act(async () => {
      await router.load()
      root!.render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })

    await act(async () => useSessionStore.getState().applySnapshot(null))
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({
      redirect: '/settings/billing/history?page=2',
    })
  })
})
