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
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { useFeatureCanvasStore } from '@/features/feature-canvas/store/feature-canvas-store'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { ThemeProvider } from '@/lib/theme'
import { createEmptyAnswer } from '@/schemas/discovery'
import type { FeatureGenerationHandoff } from '@/schemas/tech-stack'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createMockTechStackService } from '@/services/mock/tech-stack'
import type { ProjectService } from '@/services/projects'
import type { TechStackService } from '@/services/tech-stack'
import { useSessionStore } from '@/stores/session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f12-persist',
  displayName: 'Tariq Hassan',
  email: 'tariq@example.com',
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

async function flushUi(rounds = 8) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function clickElement(el: HTMLElement | null) {
  if (!el) throw new Error('Target element is null')
  await act(async () => {
    el.click()
  })
}

async function clickButton(container: ParentNode, matchText: string) {
  const buttons = Array.from(container.querySelectorAll('button'))
  const btn =
    buttons.find((b) => b.textContent?.trim() === matchText) ??
    buttons.find((b) => b.textContent?.includes(matchText))
  if (!btn) {
    throw new Error(`Button "${matchText}" not found`)
  }
  await clickElement(btn)
}

describe('F12 Persistence, Requirements Revision & Feature Generation Handoff', () => {
  const cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: createMatchMediaMock(),
    })
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    }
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
    useFeatureCanvasStore.getState().resetCanvasStore()
    vi.restoreAllMocks()
  })

  async function seedSavedFintrack(projectService: ProjectService, projectId = 'proj_f12_save') {
    const ideaText = 'Personal finance web application for tracking expenses.'
    const created = await projectService.createDraftProject({
      ownerId: TEST_USER.id,
      projectId,
      name: 'Fintrack',
      description: ideaText,
      discoveryDraft: {
        ideaText,
        categoryKey: 'finance-fintrack',
        inferredName: 'Fintrack',
        analysisSummary: 'Summary.',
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
        updatedAt: '2026-11-29T10:00:00.000Z',
      },
    })

    const completed = await projectService.completeDiscovery({
      ownerId: TEST_USER.id,
      projectId: created.id,
      draft: created.discoveryDraft!,
    })
    const confirmed = completed.confirmedDiscovery
    if (!confirmed) {
      throw new Error('Expected canonical confirmed discovery')
    }
    const baseline = buildRecommendedBaseline({
      projectName: 'Fintrack',
      confirmedDiscovery: confirmed,
      mode: 'complete',
    })
    const stackDraft = createDraftFromBaseline({ projectId, baseline })

    return projectService.saveTechStackDraft({
      ownerId: TEST_USER.id,
      projectId: created.id,
      techStackDraft: stackDraft,
    })
  }

  async function mountRouter(options: {
    initialEntry: string
    projectService: ProjectService
    techStackService: TechStackService
  }) {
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
            projectId={params.projectId ?? ''}
            projectService={options.projectService}
            techStackService={options.techStackService}
          />
        )
      },
    })

    const featuresRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/features',
      component: () => {
        const params = useParams({ strict: false }) as { projectId?: string }
        return (
          <FeatureCanvasPage
            projectId={params.projectId ?? ''}
            projectService={options.projectService}
          />
        )
      },
    })

    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: () => <div>Discovery view</div>,
    })

    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div data-testid="app-library">All projects</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([techStackRoute, featuresRoute, discoveryRoute, appRoute]),
      history: createMemoryHistory({ initialEntries: [options.initialEntry] }),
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

    return { container, router }
  }

  it('handles save failure retry without falsely showing Saved, and Save & exit preserves stage', async () => {
    const baseService = createMockProjectService()
    const created = await seedSavedFintrack(baseService)

    let failSave = true
    const controlledService: ProjectService = {
      ...baseService,
      saveTechStackDraft: async (req) => {
        if (failSave) {
          throw new Error('Mock save failure')
        }
        return baseService.saveTechStackDraft(req)
      },
    }

    const { container, router } = await mountRouter({
      initialEntry: `/projects/${created.id}/tech-stack`,
      projectService: controlledService,
      techStackService: createMockTechStackService({ defaultDelayMs: 0 }),
    })

    // Switch Database -> MySQL triggering save failure
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Database"]'),
    )
    await flushUi(2)
    await clickButton(document.body, 'MySQL')
    await clickButton(document.body, 'Apply')
    await flushUi()

    expect(container.textContent).toContain('Save failed')
    expect(container.textContent).toContain("Couldn't save your tech stack. Please try again.")
    expect(container.textContent).toContain("Couldn't save")

    // Retry succeeds and persists MySQL cleanly
    failSave = false
    await clickButton(container, 'Retry')
    await flushUi()
    expect(container.textContent).toContain('Saved.')

    await clickButton(container, 'Save & exit')
    await flushUi()
    expect(router.state.location.pathname).toBe('/app')

    const persisted = await baseService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(persisted?.planningStage).toBe('tech-stack')
    expect(
      persisted?.techStackDraft?.selections.find((s) => s.categoryId === 'database')?.technologyId,
    ).toBe('mysql')
  })

  it('ignores project rename for revision matching, detects confirmed discovery changes, and preserves manual choices on refresh', async () => {
    const projectService = createMockProjectService()
    const created = await seedSavedFintrack(projectService, 'proj_req_rev')

    // Renaming project alone must NOT trigger Requirements changed
    await projectService.renameProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
      name: 'Fintrack Pro',
    })

    const renamedMount = await mountRouter({
      initialEntry: `/projects/${created.id}/tech-stack`,
      projectService,
      techStackService: createMockTechStackService({ defaultDelayMs: 0 }),
    })
    expect(renamedMount.container.textContent).not.toContain('Requirements changed')

    // Change a user stack selection (PostgreSQL -> MySQL) BEFORE discovery requirements change
    await clickElement(
      renamedMount.container.querySelector('button[aria-label="Change technology for Database"]'),
    )
    await flushUi(2)
    await clickButton(document.body, 'MySQL')
    await clickButton(document.body, 'Apply')
    await flushUi()

    // Now update a Discovery answer -> canonical confirmed content changes and
    // the Tech Stack page reports changed requirements.
    const latest = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    await projectService.completeDiscovery({
      ownerId: TEST_USER.id,
      projectId: created.id,
      draft: {
        ...latest!.discoveryDraft!,
        answers: {
          ...latest!.discoveryDraft!.answers,
          BL01: {
            ...createEmptyAnswer('BL01'),
            otherSelected: true,
            otherText: 'Households managing shared budgets and forecasting',
          },
        },
      },
    })

    const revisedMount = await mountRouter({
      initialEntry: `/projects/${created.id}/tech-stack`,
      projectService,
      techStackService: createMockTechStackService({ defaultDelayMs: 0 }),
    })
    expect(revisedMount.container.textContent).toContain('Requirements changed')

    await clickButton(revisedMount.container, 'Refresh recommendations')
    await flushUi()

    expect(revisedMount.container.textContent).not.toContain('Requirements changed')
    // User manual override MySQL is preserved conservatively across applicable category refresh
    expect(revisedMount.container.textContent).toContain('MySQL')
  })

  it('handles feature generation failure, cancellation stale guard, and F13 handoff route without creating PRD', async () => {
    const projectService = createMockProjectService()
    const created = await seedSavedFintrack(projectService, 'proj_gen_1')

    // 1. Cancellation guard
    let resolveDeferred: ((val: FeatureGenerationHandoff) => void) | null = null
    const delayedGenService: TechStackService = {
      ...createMockTechStackService({ defaultDelayMs: 0 }),
      generateFeatures: vi.fn(
        () =>
          new Promise<FeatureGenerationHandoff>((resolve) => {
            resolveDeferred = resolve
          }),
      ),
    }

    const cancelMount = await mountRouter({
      initialEntry: `/projects/${created.id}/tech-stack`,
      projectService,
      techStackService: delayedGenService,
    })

    await clickButton(cancelMount.container, 'Generate scope')
    await flushUi(2)
    // The full-page generation screen and its Cancel button are removed; the
    // Scope Workspace owns generation presentation on the server path.
    expect(
      cancelMount.container.querySelector('[data-testid="shared-generation-state"]'),
    ).toBeNull()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })
    expect(cancelMount.container.textContent).not.toContain('Generating your features')
    expect(
      Array.from(cancelMount.container.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Cancel',
      ),
    ).toBe(false)

    // Leaving the page detaches the UI. A late result must not commit.
    await clickButton(cancelMount.container, 'Save & exit')
    await flushUi()
    expect(cancelMount.router.state.location.pathname).toBe('/app')

    if (resolveDeferred) {
      await act(async () => {
        resolveDeferred!({
          operationId: 'late_op',
          projectId: created.id,
          projectName: 'Fintrack',
          discoveryRevision: 'disc_1',
          stackRevision: 'stk_1',
          status: 'ready',
          confirmedDiscovery: created.confirmedDiscovery!,
          categories: [],
          selections: [],
          customTechnologies: {},
          seedNodes: [],
          generatedAt: '2026-11-29T10:00:00.000Z',
        })
      })
    }
    await flushUi()
    const uncommitted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(uncommitted?.planningStage).toBe('tech-stack')

    // 2. Failure recovery -> Try again succeeds and transitions to /features cleanly
    let failGen = true
    const controlledGenService: TechStackService = {
      ...createMockTechStackService({ defaultDelayMs: 0 }),
      generateFeatures: async (req) => {
        if (failGen) {
          return createMockTechStackService({
            defaultDelayMs: 0,
            defaultGenerateOutcome: 'failed',
          }).generateFeatures(req)
        }
        return createMockTechStackService({ defaultDelayMs: 0 }).generateFeatures(req)
      },
    }

    const genMount = await mountRouter({
      initialEntry: `/projects/${created.id}/tech-stack`,
      projectService,
      techStackService: controlledGenService,
    })

    await clickButton(genMount.container, 'Generate scope')
    await flushUi()
    expect(genMount.container.textContent).toContain("Couldn't generate scope")

    failGen = false
    await clickButton(genMount.container, 'Try again')
    await flushUi()

    expect(genMount.router.state.location.pathname).toBe(`/projects/${created.id}/features`)
    expect(genMount.container.textContent).toContain('Generate Spec')
    expect(genMount.container.textContent).toContain('Accounts')

    const finalProject = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(finalProject?.planningStage).toBe('features')
    expect(finalProject?.mainPreview.kind).toBe('features')
  })
})
