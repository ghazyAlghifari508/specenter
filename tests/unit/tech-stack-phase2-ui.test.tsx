// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  useParams,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { ThemeProvider } from '@/lib/theme'
import { createEmptyAnswer } from '@/schemas/discovery'
import { computeStackRevision } from '@/schemas/tech-stack'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createMockTechStackService } from '@/services/mock/tech-stack'
import type { TechStackService } from '@/services/tech-stack'
import { useSessionStore } from '@/stores/session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-p2-ui',
  displayName: 'Nadia Putri',
  email: 'nadia@example.com',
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

async function flushUi(rounds = 6) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function clickElement(el: HTMLElement | null) {
  if (!el) throw new Error('Target element not found')
  await act(async () => {
    el.click()
  })
}

async function clickButton(container: ParentNode, matchText: string) {
  const buttons = Array.from(container.querySelectorAll('button'))
  const match =
    buttons.find((b) => b.textContent?.trim() === matchText) ??
    buttons.find((b) => b.textContent?.includes(matchText))
  if (!match) throw new Error(`Button "${matchText}" not found`)
  await clickElement(match)
}

describe('Phase 02 Tech Stack interactive UI contracts', () => {
  const cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: createMatchMediaMock(),
    })
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    })
    window.localStorage.clear()
    clearMockProjectLibrary()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [] })
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })
  })

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()
      if (fn) await fn()
    }
    vi.restoreAllMocks()
  })

  async function mountSeeded(options: {
    projectId: string
    projectName: string
    ideaText: string
    platform: 'web' | 'mobile'
    categoryKey?: 'finance-fintrack' | 'generic'
    techStackService?: TechStackService
    storedMobileFramework?: string
  }) {
    const projectService = createMockProjectService()
    const recommendSpy = vi.fn(createMockTechStackService({ defaultDelayMs: 0 }).recommendStack)
    const techStackService: TechStackService = options.techStackService ?? {
      ...createMockTechStackService({ defaultDelayMs: 0 }),
      recommendStack: recommendSpy,
    }

    const created = await projectService.createDraftProject({
      ownerId: TEST_USER.id,
      projectId: options.projectId,
      name: options.projectName,
      description: options.ideaText,
      platform: options.platform,
      discoveryDraft: {
        ideaText: options.ideaText,
        categoryKey: options.categoryKey ?? 'generic',
        inferredName: options.projectName,
        analysisSummary: options.ideaText,
        currentQuestionIndex: 0,
        viewMode: 'review',
        questions: [
          {
            id: 'DQ01',
            code: 'DQ01',
            sectionTitle: 'Primary focus',
            prompt: 'Focus?',
            helperText: '',
            type: 'free-text',
            presentation: 'rows',
            required: false,
            allowOther: false,
            allowAddFeature: false,
            allowNotSureYet: false,
            allowNothingElse: true,
            options: [],
          },
        ],
        answers: {},
        updatedAt: '2026-12-29T00:00:00.000Z',
      },
    })
    const completed = await projectService.completeDiscovery({
      ownerId: TEST_USER.id,
      projectId: created.id,
      draft: created.discoveryDraft!,
    })
    const baseline = buildRecommendedBaseline({
      projectName: options.projectName,
      confirmedDiscovery: completed.confirmedDiscovery!,
      platform: options.platform,
      mode: 'complete',
    })
    const initialDraft = createDraftFromBaseline({
      projectId: created.id,
      baseline,
    })
    // A draft saved with a selection change but the compatibility result of the old selection.
    const selections = initialDraft.selections.map((selection) =>
      selection.categoryId === 'mobile-framework' && options.storedMobileFramework
        ? { ...selection, technologyId: options.storedMobileFramework }
        : selection,
    )
    const stackRevision = computeStackRevision({
      architectureMode: initialDraft.architectureMode,
      categories: initialDraft.categories,
      selections,
      customTechnologies: initialDraft.customTechnologies,
    })
    await projectService.saveTechStackDraft({
      ownerId: TEST_USER.id,
      projectId: created.id,
      techStackDraft: {
        ...initialDraft,
        selections,
        stackRevision,
        compatibility: { ...initialDraft.compatibility, stackRevision },
      },
    })

    const rootRoute = createRootRoute({
      component: () => (
        <ThemeProvider>
          <Outlet />
        </ThemeProvider>
      ),
    })
    const techStackRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/tech-stack',
      component: () => {
        const params = useParams({ strict: false }) as { projectId?: string }
        return (
          <TechStackPage
            projectId={params.projectId ?? created.id}
            projectService={projectService}
            techStackService={techStackService}
          />
        )
      },
    })
    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: () => <div>Discovery</div>,
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div>Library</div>,
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([techStackRoute, discoveryRoute, appRoute]),
      history: createMemoryHistory({ initialEntries: [`/projects/${created.id}/tech-stack`] }),
    })

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root: Root = createRoot(container)
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    await act(async () => {
      await router.load()
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })
    await flushUi()

    cleanups.push(async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    })

    return { container, projectService, recommendSpy }
  }

  it('switches architecture without AI regeneration, surfaces BaaS coverage, clears optional selection, and toggles Show all', async () => {
    const { container, projectService, recommendSpy } = await mountSeeded({
      projectId: 'proj_p2_web_ui',
      projectName: 'Fintrack',
      ideaText: 'Personal finance web application with budgets.',
      platform: 'web',
      categoryKey: 'finance-fintrack',
    })

    // 1. Switch architecture -> Separate frontend & backend without calling AI
    await clickButton(container, 'Separate frontend & backend')
    await flushUi()
    expect(recommendSpy).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Removed incompatible selections: Framework.')
    expect(container.textContent).toContain('Backend framework')

    const afterSwitch = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_p2_web_ui',
    })
    expect(afterSwitch?.techStackDraft?.architectureMode).toBe('separate-frontend-backend')
    expect(
      afterSwitch?.techStackDraft?.selections.some((sel) => sel.categoryId === 'framework'),
    ).toBe(false)

    // 2. Select Supabase in Backend-as-a-Service -> Authentication shows Provided by Supabase
    await clickElement(
      container.querySelector('button[aria-label="Choose technology for Backend-as-a-Service"]'),
    )
    await flushUi(2)
    await clickButton(document.body, 'Supabase')
    await clickButton(document.body, 'Apply')
    await flushUi()
    expect(container.textContent).toContain('Provided by Supabase')

    // 3. Clear optional selection cleanly via card Clear button
    await clickElement(
      container.querySelector('button[aria-label="Clear Backend-as-a-Service selection"]'),
    )
    await flushUi()
    expect(container.textContent).not.toContain('Provided by Supabase')

    // 4. Context filtering + Show all toggle in UI component library
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Frontend"]'),
    )
    await flushUi(2)
    await clickButton(document.body, 'Vue.js')
    await clickButton(document.body, 'Apply')
    await flushUi()

    await clickElement(
      container.querySelector('button[aria-label="Choose technology for UI component library"]'),
    )
    await flushUi(2)
    expect(document.body.textContent).toContain('Vuetify')
    expect(document.body.textContent).not.toContain('shadcn/ui')
    await clickButton(document.body, 'Show all')
    await flushUi(2)
    expect(document.body.textContent).toContain('shadcn/ui')
    await clickButton(document.body, 'Show compatible only')
    await flushUi(2)
    expect(document.body.textContent).not.toContain('shadcn/ui')
    await clickButton(document.body, 'Cancel')
    await flushUi()
  }, 15_000)

  it('re-checks a saved stack on load and persists the offered language switch', async () => {
    const { container, projectService } = await mountSeeded({
      projectId: 'proj_p2_stale_compat',
      projectName: 'Pocket App',
      ideaText: 'Mobile expense tracker application.',
      platform: 'mobile',
      storedMobileFramework: 'expo',
    })
    expect(container.textContent).toContain('Dart is not used by Expo.')

    await clickButton(container, 'Review choices')
    await flushUi(2)
    await clickButton(document.body, 'Switch language to TypeScript')
    await clickButton(document.body, 'Apply')
    await flushUi()
    expect(container.textContent).not.toContain('Dart is not used by Expo.')

    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_p2_stale_compat',
    })
    expect(
      saved?.techStackDraft?.selections.find(
        (selection) => selection.categoryId === 'programming-language',
      )?.technologyId,
    ).toBe('typescript')
  })

  it('offers native styling for Flutter, surfaces companion Frontend for Capacitor, and keeps valid draft on refresh failure', async () => {
    const failingRefreshService: TechStackService = {
      ...createMockTechStackService({ defaultDelayMs: 0 }),
      recommendStack: vi.fn(async () => {
        throw new Error('Provider unavailable')
      }),
    }
    const { container, projectService } = await mountSeeded({
      projectId: 'proj_p2_mobile_ui',
      projectName: 'Pocket App',
      ideaText: 'Mobile expense tracker application.',
      platform: 'mobile',
      techStackService: failingRefreshService,
    })

    // Flutter mobile styling dialog is populated (Material 3 / Cupertino), not empty
    await clickElement(
      container.querySelector('button[aria-label="Choose technology for Styling"]'),
    )
    await flushUi(2)
    expect(document.body.textContent).toContain('Material 3 (Flutter Theme)')
    expect(document.body.textContent).toContain('Cupertino Widgets')
    await clickButton(document.body, 'Cancel')
    await flushUi()

    // Selecting Capacitor surfaces optional Frontend slot + bridge note
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Mobile framework"]'),
    )
    await flushUi(2)
    await clickButton(document.body, 'Capacitor')
    await clickButton(document.body, 'Apply')
    await flushUi()
    expect(container.textContent).toContain('web-to-native runtime bridge')
    expect(
      container.querySelector('button[aria-label="Choose technology for Frontend"]'),
    ).not.toBeNull()

    // Trigger requirements change, re-mount, and click Refresh recommendations -> failed refresh preserves Capacitor stack
    const latest = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_p2_mobile_ui',
    })
    await projectService.completeDiscovery({
      ownerId: TEST_USER.id,
      projectId: 'proj_p2_mobile_ui',
      draft: {
        ...latest!.discoveryDraft!,
        answers: {
          ...latest!.discoveryDraft!.answers,
          BL01: {
            ...createEmptyAnswer('BL01'),
            otherSelected: true,
            otherText: 'Frequent travelers tracking offline expenses',
          },
        },
      },
    })

    const rootRoute = createRootRoute({
      component: () => (
        <ThemeProvider>
          <Outlet />
        </ThemeProvider>
      ),
    })
    const techStackRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/tech-stack',
      component: () => (
        <TechStackPage
          projectId="proj_p2_mobile_ui"
          projectService={projectService}
          techStackService={failingRefreshService}
        />
      ),
    })
    const refreshRouter = createRouter({
      routeTree: rootRoute.addChildren([techStackRoute]),
      history: createMemoryHistory({
        initialEntries: ['/projects/proj_p2_mobile_ui/tech-stack'],
      }),
    })
    const refreshContainer = document.createElement('div')
    document.body.appendChild(refreshContainer)
    const refreshRoot: Root = createRoot(refreshContainer)
    const refreshQuery = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    await act(async () => {
      await refreshRouter.load()
      refreshRoot.render(
        <QueryClientProvider client={refreshQuery}>
          <RouterProvider router={refreshRouter} />
        </QueryClientProvider>,
      )
    })
    await flushUi()
    cleanups.push(async () => {
      await act(async () => {
        refreshRoot.unmount()
      })
      refreshContainer.remove()
    })

    expect(refreshContainer.textContent).toContain('Requirements changed')
    await clickButton(refreshContainer, 'Refresh recommendations')
    await flushUi()

    expect(refreshContainer.textContent).toContain(
      "Couldn't refresh recommendations right now. Your saved stack is intact.",
    )
    expect(refreshContainer.textContent).toContain('Capacitor')
    const afterFailedRefresh = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_p2_mobile_ui',
    })
    expect(
      afterFailedRefresh?.techStackDraft?.selections.find(
        (sel) => sel.categoryId === 'mobile-framework',
      )?.technologyId,
    ).toBe('capacitor')
  }, 15_000)
})
