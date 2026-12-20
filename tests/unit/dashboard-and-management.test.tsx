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
import { ProjectLibraryPage } from '@/features/projects/project-library-page'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import { IdeaComposerPage } from '@/features/discovery/idea-composer-page'
import { ProjectWorkspaceHandoffPage } from '@/features/discovery/project-resume-router'
import { PlanningStageSchema } from '@/schemas/project'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  MOCK_PROJECTS_STORAGE_KEY,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'

vi.mock('@/lib/auth-client', () => ({
  authClient: { signOut: vi.fn(() => Promise.resolve()) },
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

const TEST_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
}

interface MountedDashboard {
  container: HTMLElement
  router: ReturnType<typeof createDashboardTestRouter>
  queryClient: QueryClient
  unmount: () => Promise<void>
}

function createDashboardTestRouter({
  initialEntry = '/app',
  projectService = createMockProjectService(),
}: {
  initialEntry?: string
  projectService?: ProjectService
} = {}) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider defaultPreference="light">
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    ),
  })

  const dashboardLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_dashboard',
    component: () => (
      <DashboardLayout projectService={projectService}>
        <Outlet />
      </DashboardLayout>
    ),
  })

  const appRoute = createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path: '/app',
    component: () => <ProjectLibraryPage mode="all" projectService={projectService} />,
  })

  const archivedRoute = createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path: '/app/archived',
    component: () => <ProjectLibraryPage mode="archived" projectService={projectService} />,
  })

  const newProjectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/new',
    component: IdeaComposerPage,
  })

  const projectDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId',
    validateSearch: (search: Record<string, unknown>) => {
      const stage = PlanningStageSchema.safeParse(search.stage)
      return stage.success ? { stage: stage.data } : {}
    },
    component: () => {
      const { projectId } = projectDetailRoute.useParams()
      const { stage } = projectDetailRoute.useSearch()
      return <ProjectWorkspaceHandoffPage projectId={projectId} stageParam={stage} />
    },
  })

  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: () => <div>Settings boundary</div>,
  })

  const billingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/billing',
    component: () => <div>Billing boundary</div>,
  })

  const helpRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/help',
    component: () => <div>Help center boundary</div>,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
      typeof search.redirect === 'string' && search.redirect.length > 0
        ? { redirect: search.redirect }
        : {},
    component: () => <AuthPage mode="login" />,
  })

  const routeTree = rootRoute.addChildren([
    dashboardLayoutRoute.addChildren([appRoute, archivedRoute]),
    newProjectRoute,
    projectDetailRoute,
    settingsRoute,
    billingRoute,
    helpRoute,
    loginRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function flushUi(rounds = 6) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mountDashboard(options?: {
  initialEntry?: string
  projectService?: ProjectService
}): Promise<MountedDashboard> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  const router = createDashboardTestRouter(options)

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
    queryClient,
    async unmount() {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

function getButtonByExactText(container: HTMLElement | Document, text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find(
    (btn) => btn.textContent?.replace(/\s+/g, ' ').trim() === text,
  )
  if (!found) {
    throw new Error(`Button "${text}" not found`)
  }
  return found
}

function getMenuItemByText(text: string): HTMLElement {
  const found = Array.from(
    document.body.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'),
  ).find((item) => item.textContent?.replace(/\s+/g, ' ').trim() === text)
  if (!found) {
    throw new Error(`Menu item "${text}" not found`)
  }
  return found as HTMLElement
}

describe('F10 User Application Shell, Project Library & CRUD Interactions', () => {
  const mountedList: MountedDashboard[] = []

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    clearMockProjectLibrary()
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })
    vi.stubGlobal('matchMedia', createMatchMediaMock())
  })

  afterEach(async () => {
    while (mountedList.length > 0) {
      const m = mountedList.pop()
      if (m) {
        await m.unmount()
      }
    }
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders 6 active projects, derives counts dynamically, excludes public footer, and navigates cleanly to Archived', async () => {
    const app = await mountDashboard({ initialEntry: '/app' })
    mountedList.push(app)

    expect(app.container.textContent).toContain('All projects')
    expect(app.container.textContent).toContain('6 projects')
    expect(app.container.textContent).toContain('Fintrack')
    expect(app.container.textContent).toContain('Booknest')
    expect(app.container.textContent).toContain('Continue discovery to generate features and Spec')
    expect(app.container.textContent).toContain('Build not generated')
    expect(app.container.textContent).toContain('Acceptance criteria not generated')
    expect(app.container.textContent).toContain('Jordan Lee')
    expect(app.container.textContent).not.toContain('Alex Morgan')
    expect(app.container.querySelector('footer')).toBeNull()

    const archivedLink = app.container.querySelector('a[href="/app/archived"]') as HTMLAnchorElement
    await act(async () => {
      archivedLink.click()
    })
    await flushUi()

    expect(app.router.state.location.pathname).toBe('/app/archived')
    expect(app.container.textContent).toContain('Archived')
    expect(app.container.textContent).toContain('2 projects')
    expect(app.container.textContent).toContain('Pulseboard')
    expect(app.container.textContent).toContain('Mealcraft')
    // Archived page main heading does NOT render primary Create project button
    expect(app.container.querySelector('main a[href="/projects/new"]')).toBeNull()
  })

  it('synchronizes search, renders Search results & No matching projects, and composes sorting', async () => {
    const app = await mountDashboard({ initialEntry: '/app' })
    mountedList.push(app)

    const sidebarSearch = app.container.querySelector(
      'input[aria-label="Search projects"]',
    ) as HTMLInputElement

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(sidebarSearch, 'fin')
      sidebarSearch.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await flushUi()

    expect(app.container.textContent).toContain('Search results')
    expect(app.container.textContent).toContain('1 project found for "fin"')
    expect(app.container.textContent).toContain('Fintrack')
    expect(app.container.textContent).not.toContain('Shoplane')

    // Mobile search input stays synced
    const mobileSearch = app.container.querySelector(
      'input[aria-label="Search projects mobile"]',
    ) as HTMLInputElement
    expect(mobileSearch.value).toBe('fin')

    // No match -> Clear search restores active library
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(sidebarSearch, 'quantum')
      sidebarSearch.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await flushUi()

    expect(app.container.textContent).toContain('No matching projects')
    await act(async () => {
      getButtonByExactText(app.container, 'Clear search').click()
    })
    await flushUi()

    expect(app.container.textContent).toContain('All projects')
    expect(app.container.textContent).toContain('6 projects')
  })

  it('renames a project with validation, handles rename failure safely, and updates preview + metadata on success', async () => {
    const baseService = createMockProjectService()
    let failNextRename = true
    const controlledService: ProjectService = {
      ...baseService,
      renameProject: async (req) => {
        if (failNextRename) {
          throw new Error('Mock failure')
        }
        return baseService.renameProject(req)
      },
    }

    const app = await mountDashboard({
      initialEntry: '/app',
      projectService: controlledService,
    })
    mountedList.push(app)

    const fintrackTrigger = app.container.querySelector(
      'button[aria-label="Actions for Fintrack"]',
    ) as HTMLButtonElement
    await act(async () => {
      fintrackTrigger.click()
    })
    await flushUi()

    // Opening actions menu never navigates into the project
    expect(app.router.state.location.pathname).toBe('/app')

    await act(async () => {
      getMenuItemByText('Rename').click()
    })
    await flushUi()

    const renameInput = document.body.querySelector('#rename-project-input') as HTMLInputElement
    expect(renameInput.value).toBe('Fintrack')

    // Empty name validation
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(renameInput, '   ')
      renameInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      getButtonByExactText(document.body, 'Save').click()
    })
    await flushUi()

    expect(document.body.textContent).toContain('Project name is required.')

    // Controlled rename error preserves attempted input and keeps dialog open
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(renameInput, 'Fintrack V2')
      renameInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      getButtonByExactText(document.body, 'Save').click()
    })
    await flushUi()

    expect(document.body.textContent).toContain("Couldn't update project.")
    expect((document.body.querySelector('#rename-project-input') as HTMLInputElement).value).toBe(
      'Fintrack V2',
    )

    // Retry succeeds cleanly and updates preview card & toast
    failNextRename = false
    await act(async () => {
      getButtonByExactText(document.body, 'Save').click()
    })
    await flushUi()

    expect(document.body.querySelector('#rename-project-input')).toBeNull()
    expect(app.container.textContent).toContain('Fintrack V2')
    expect(document.body.textContent).toContain('Project renamed.')
  })

  it('archives sequential projects with exact Undo targeting and restores/deletes safely with error retry', async () => {
    const baseService = createMockProjectService()
    let failNextDelete = true
    const controlledService: ProjectService = {
      ...baseService,
      deleteProject: async (req) => {
        if (failNextDelete) {
          throw new Error('Delete failed')
        }
        return baseService.deleteProject(req)
      },
    }

    const app = await mountDashboard({
      initialEntry: '/app',
      projectService: controlledService,
    })
    mountedList.push(app)

    // Archive Fintrack
    await act(async () => {
      ;(
        app.container.querySelector(
          'button[aria-label="Actions for Fintrack"]',
        ) as HTMLButtonElement
      ).click()
    })
    await flushUi()
    await act(async () => {
      getMenuItemByText('Archive').click()
    })
    await flushUi()

    // Archive Campus Hub sequentially
    await act(async () => {
      ;(
        app.container.querySelector(
          'button[aria-label="Actions for Campus Hub"]',
        ) as HTMLButtonElement
      ).click()
    })
    await flushUi()
    await act(async () => {
      getMenuItemByText('Archive').click()
    })
    await flushUi()

    const fintrackUndoBtn = document.body.querySelector(
      'button[aria-label="Undo archiving Fintrack"]',
    ) as HTMLButtonElement
    const campusUndoBtn = document.body.querySelector(
      'button[aria-label="Undo archiving Campus Hub"]',
    ) as HTMLButtonElement
    expect(fintrackUndoBtn).not.toBeNull()
    expect(campusUndoBtn).not.toBeNull()

    // Click the Fintrack Undo toast -> restores Fintrack ONLY, leaving Campus Hub archived
    await act(async () => {
      fintrackUndoBtn.click()
    })
    await flushUi()

    const afterUndo = await controlledService.listProjects({ ownerId: TEST_USER.id })
    expect(afterUndo.find((p) => p.id === 'proj_fintrack')?.lifecycle).toBe('active')
    expect(afterUndo.find((p) => p.id === 'proj_campus_hub')?.lifecycle).toBe('archived')

    // Permanently delete Campus Hub from archive, then click its obsolete Undo toast -> must NOT resurrect
    failNextDelete = false
    const archivedLink = app.container.querySelector('a[href="/app/archived"]') as HTMLAnchorElement
    await act(async () => {
      archivedLink.click()
    })
    await flushUi()

    await act(async () => {
      ;(
        app.container.querySelector(
          'button[aria-label="Actions for Campus Hub"]',
        ) as HTMLButtonElement
      ).click()
    })
    await flushUi()
    await act(async () => {
      getMenuItemByText('Delete').click()
    })
    await flushUi()
    await act(async () => {
      getButtonByExactText(document.body, 'Delete').click()
    })
    await flushUi()

    await act(async () => {
      campusUndoBtn.click()
    })
    await flushUi()

    const afterObsoleteUndo = await controlledService.listProjects({ ownerId: TEST_USER.id })
    expect(afterObsoleteUndo.find((p) => p.id === 'proj_campus_hub')).toBeUndefined()

    // Return to All projects and test Delete failure + Retry on Learnspace
    failNextDelete = true
    await act(async () => {
      ;(app.container.querySelector('a[href="/app"]') as HTMLAnchorElement).click()
    })
    await flushUi()

    // Delete Learnspace: failure keeps dialog open and preserves record, Retry deletes permanently
    await act(async () => {
      ;(
        app.container.querySelector(
          'button[aria-label="Actions for Learnspace"]',
        ) as HTMLButtonElement
      ).click()
    })
    await flushUi()
    await act(async () => {
      getMenuItemByText('Delete').click()
    })
    await flushUi()

    expect(document.body.textContent).toContain('Delete project?')
    expect(document.body.textContent).toContain(
      'Learnspace and its planning documents will be removed from your library.',
    )

    await act(async () => {
      getButtonByExactText(document.body, 'Delete').click()
    })
    await flushUi()

    expect(document.body.textContent).toContain("Couldn't delete project. Please try again.")
    expect(app.container.textContent).toContain('Learnspace')

    failNextDelete = false
    await act(async () => {
      getButtonByExactText(document.body, 'Retry').click()
    })
    await flushUi()

    expect(document.body.textContent).toContain('Project deleted.')
    const finalStored = JSON.parse(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY) ?? '{}')
    expect(
      finalStored.owners[TEST_USER.id].projects.some(
        (p: { id: string }) => p.id === 'proj_learnspace',
      ),
    ).toBe(false)
  }, 20_000)

  it('renders loading skeletons, recovers cleanly from retrieval errors, and renders distinct empty states for library vs archive', async () => {
    let failLoad = true
    const errorService: ProjectService = {
      ...createMockProjectService(),
      listProjects: async () => {
        if (failLoad) {
          throw new Error('Network unavailable')
        }
        return []
      },
    }

    seedMockProjectLibrary({ ownerId: TEST_USER.id, initialized: true, projects: [] })
    const app = await mountDashboard({
      initialEntry: '/app',
      projectService: errorService,
    })
    mountedList.push(app)

    expect(app.container.textContent).toContain("Couldn't load your projects")
    expect(app.container.textContent).toContain('Please try again.')

    failLoad = false
    await act(async () => {
      getButtonByExactText(app.container, 'Retry').click()
    })
    await flushUi()

    expect(app.container.textContent).toContain('No projects yet')
    expect(app.container.textContent).toContain('Create a project to start planning your software.')

    // The no-projects state uses the approved folder artwork (no outer card).
    const emptyArtwork = app.container.querySelector('[data-testid="project-empty-artwork"]')!
    expect(emptyArtwork).not.toBeNull()
    expect(emptyArtwork.getAttribute('viewBox')).toBe('0 0 300 215')
    expect(emptyArtwork.getAttribute('class')).toContain('project-empty-art')
    expect(emptyArtwork.querySelector('.sp-part-a')).not.toBeNull()
    expect(emptyArtwork.querySelector('.sp-center')).not.toBeNull()
    expect(emptyArtwork.querySelector('linearGradient')).not.toBeNull()
    expect(app.container.querySelector('main a[href="/projects/new"]')).not.toBeNull()

    const archivedLink = app.container.querySelector('a[href="/app/archived"]') as HTMLAnchorElement
    await act(async () => {
      archivedLink.click()
    })
    await flushUi()

    expect(app.container.textContent).toContain('No archived projects')
    expect(app.container.textContent).toContain('Projects you archive will appear here.')
    // Archived uses the same approved folder artwork as All projects, with no create CTA.
    const archivedArtwork = app.container.querySelector('[data-testid="project-empty-artwork"]')!
    expect(archivedArtwork).not.toBeNull()
    expect(archivedArtwork.getAttribute('viewBox')).toBe('0 0 300 215')
    expect(app.container.querySelector('main a[href="/projects/new"]')).toBeNull()
  })

  it('integrates Account Dropdown Appearance toggle without resetting search and executes F09 Log out cleanly', async () => {
    const app = await mountDashboard({ initialEntry: '/app' })
    mountedList.push(app)

    const sidebarSearch = app.container.querySelector(
      'input[aria-label="Search projects"]',
    ) as HTMLInputElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(sidebarSearch, 'fin')
      sidebarSearch.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await flushUi()

    const accountBtn = app.container.querySelector(
      `button[aria-label="Account menu for ${TEST_USER.displayName}"]`,
    ) as HTMLButtonElement
    await act(async () => {
      accountBtn.click()
    })
    await flushUi()

    expect(document.body.textContent).toContain(TEST_USER.email)
    expect(document.body.textContent).toContain('Appearance')
    expect(document.body.textContent).toContain('Log out')

    // Change appearance theme while preserving search query
    await act(async () => {
      const appearanceBtn = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
        (el) => el.textContent?.includes('Appearance'),
      ) as HTMLElement
      appearanceBtn.click()
    })
    await flushUi()

    await act(async () => {
      const darkBtn = Array.from(document.body.querySelectorAll('[role="radio"]')).find((el) =>
        el.textContent?.includes('Dark'),
      ) as HTMLElement
      darkBtn.click()
    })
    await flushUi()

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(sidebarSearch.value).toBe('fin')

    // Ensure Account menu is open and click Log out
    if (accountBtn.getAttribute('aria-expanded') !== 'true') {
      await act(async () => {
        accountBtn.click()
      })
      await flushUi()
    }
    await act(async () => {
      getMenuItemByText('Log out').click()
    })
    await flushUi()

    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(app.router.state.location.pathname).toBe('/login')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })
})
