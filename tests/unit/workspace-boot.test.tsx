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
import { GenerationStateScreen } from '@/components/brand'
import { ThemeProvider } from '@/lib/theme'
import { Route as UserLayoutRoute } from '@/routes/_user'
import type { SessionSnapshot } from '@/schemas/auth-onboarding'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { clearMockProjectLibrary, seedMockProjectLibrary } from '@/services/mock/projects'
import { useSessionBootstrap, useSessionStore } from '@/stores/session'

const serverSession = vi.hoisted(() => ({
  snapshot: null as import('@/schemas/auth-onboarding').SessionSnapshot | null,
}))

vi.mock('@/services/auth-functions', () => ({
  // Mirrors a server-validated session resolved from the request cookie.
  fetchSessionSnapshot: () => Promise.resolve(serverSession.snapshot),
  fetchAccountProfile: () => Promise.resolve({ ok: false, reason: 'session' }),
  saveAccountProfileFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  commitOnboardingFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  fetchAdminAccessFn: () => Promise.resolve('unauthenticated'),
  fetchAccountRestrictionFn: () => Promise.resolve(null),
}))

vi.mock('@/services/project-client', async () => {
  const { createMockProjectService } = await import('@/services/mock/projects')
  return { serverProjectService: createMockProjectService() }
})

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
}

const TEST_USER_SNAPSHOT: SessionSnapshot = {
  user: {
    ...TEST_USER,
    avatar: null,
    providerAccountId: `google:${TEST_USER.id}`,
    providerUsername: null,
    profileUpdatedAt: '2024-01-01T00:00:00.000Z',
    profileRevision: 0,
    isAdmin: false,
  },
  onboardingStatus: 'completed',
  committedPreferences: null,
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
    // The server owns the session; a page refresh resolves it through bootstrap.
    serverSession.snapshot = TEST_USER_SNAPSHOT
    useSessionStore.getState().resetForTests()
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
    function TestRoot() {
      // Mirrors the application root: session bootstrap happens once, here.
      useSessionBootstrap()
      return (
        <ThemeProvider defaultPreference="light">
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        </ThemeProvider>
      )
    }

    const rootRoute = createRootRoute({ component: TestRoot })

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

  it('renders the animated generation loader with a visible page label', async () => {
    await act(async () => {
      root.render(<GenerationStateScreen label="Loading Specenter" />)
    })

    // Generation-style loader: animated loop mark, visible label, shared progress bar.
    expect(container.querySelector('.sp-loop')).not.toBeNull()
    expect(container.querySelector('.sp-wordmark')).toBeNull()
    const progress = container.querySelector('[role="progressbar"]')
    expect(progress?.getAttribute('aria-label')).toBe('Loading progress')
    expect(progress?.querySelector('.generation-progress-indicator')).not.toBeNull()
    expect(progress?.hasAttribute('aria-valuenow')).toBe(false)
    expect(container.querySelector('[data-testid="shared-generation-state"]')).not.toBeNull()
    const caption = container.querySelector('[role="status"] p')
    expect(caption?.textContent).toBe('Loading Specenter')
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
    // hydration, with the visible "Loading Specenter" label.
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
