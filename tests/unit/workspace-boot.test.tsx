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
import { ToastProvider } from '@/components/ui/toast'
import { ProjectWorkspaceHandoffPage } from '@/features/discovery/project-resume-router'
import { WorkspaceBootScreen } from '@/features/workspace-boot/workspace-boot-screen'
import { ThemeProvider } from '@/lib/theme'
import { Route as UserLayoutRoute } from '@/routes/_user'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { clearMockProjectLibrary, seedMockProjectLibrary } from '@/services/mock/projects'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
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

async function flushUi(rounds = 20) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

describe('workspace boot continuity', () => {
  let container: HTMLElement
  let root: Root
  const mounted: Array<() => Promise<void>> = []

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    clearMockProjectLibrary()
    useMockSessionStore.getState().resetForTests()
    useMockSessionStore.getState().signInMock(TEST_USER, { onboardingStatus: 'completed' })
    // Return to the pre-hydration state while keeping the persisted session, so
    // the boot sequence starts exactly as a page refresh does.
    useMockSessionStore.getState().resetForTests(false)
    vi.stubGlobal('matchMedia', createMatchMediaMock())
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    while (mounted.length > 0) {
      await mounted.pop()?.()
    }
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function mount(initialEntry: string) {
    const rootRoute = createRootRoute({
      component: () => (
        <ThemeProvider defaultPreference="light">
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        </ThemeProvider>
      ),
    })

    const userRoute = createRoute({
      getParentRoute: () => rootRoute,
      id: '/_user',
      component: UserLayoutRoute.options.component,
    })

    const projectRoute = createRoute({
      getParentRoute: () => userRoute,
      path: '/projects/$projectId',
      component: () => {
        const { projectId } = projectRoute.useParams()
        return <ProjectWorkspaceHandoffPage projectId={projectId} />
      },
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([userRoute.addChildren([projectRoute])]),
      history: createMemoryHistory({ initialEntries: [initialEntry] }),
    })

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    mounted.push(async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    })

    return {
      render: async () => {
        await act(async () => {
          root.render(
            <QueryClientProvider client={queryClient}>
              <RouterProvider router={router} />
            </QueryClientProvider>,
          )
        })
      },
    }
  }

  it('renders the branded workspace loader without a visible caption', async () => {
    await act(async () => {
      root.render(<WorkspaceBootScreen />)
    })

    expect(container.querySelector('.sp-logo')).not.toBeNull()
    // Approved loader: static mark with the shared generation progress bar
    // beneath it — never the pulsating standalone logo loop or a wordmark.
    expect(container.querySelector('.sp-loop')).toBeNull()
    expect(container.querySelector('.sp-wordmark')).toBeNull()
    const progress = container.querySelector('[role="progressbar"]')
    expect(progress?.querySelector('.generation-progress-indicator')).not.toBeNull()
    expect(progress?.hasAttribute('aria-valuenow')).toBe(false)
    const caption = container.querySelector('[role="status"] > span')
    expect(caption?.textContent).toBe('Loading Specenter')
    // Screen-reader only: the caption must not occupy visible space below the logo.
    expect(caption?.className).toContain('sp-visually-hidden')
    expect(caption?.className).not.toContain('sp-logo-status-label')
  })

  function observeLoaderAdds() {
    const loaderAdds: Element[] = []
    const rejectedAdds: string[] = []
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) {
            return
          }
          const status = node.matches('[role="status"]')
            ? node
            : node.querySelector('[role="status"]')
          if (status) {
            loaderAdds.push(status)
          }
          const text = node.textContent ?? ''
          if (text.includes('Loading project') || text.includes('Checking account access')) {
            rejectedAdds.push(text.slice(0, 60))
          }
        })
      }
    })
    observer.observe(container, { childList: true, subtree: true })
    return { loaderAdds, rejectedAdds, stop: () => observer.disconnect() }
  }

  it('uses exactly one branded loader mount for the whole project boot', async () => {
    const fixtures = createSourceProjectFixtures(TEST_USER.id)
    const booknest = fixtures.find((project) => project.name === 'Booknest')
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: fixtures })

    const observed = observeLoaderAdds()
    const { render } = mount(`/projects/${booknest?.id}`)
    await render()
    await flushUi()
    observed.stop()

    // One branded loader, mounted once for session init + access check + record
    // hydration, labelled "Loading Specenter" (screen-reader only).
    expect(observed.loaderAdds).toHaveLength(1)
    expect(observed.loaderAdds[0]?.textContent).toContain('Loading Specenter')
    expect(observed.loaderAdds[0]?.querySelector('svg')).not.toBeNull()
    // No generic full-page spinner in any frame of the boot.
    expect(observed.rejectedAdds).toEqual([])
    // The loader is gone once the workspace content is ready.
    expect(container.querySelector('[role="status"]')).toBeNull()
    expect(container.textContent).toContain('Booknest')
  })

  it('does not turn a missing project into an indefinite loader', async () => {
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: createSourceProjectFixtures(TEST_USER.id),
    })

    const { render } = mount('/projects/does-not-exist')
    await render()
    await flushUi()

    expect(container.querySelector('[role="status"]')).toBeNull()
    expect(container.textContent).toContain('Project not found')
  })
})
