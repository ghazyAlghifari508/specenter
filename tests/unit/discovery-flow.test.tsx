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
import { DiscoveryPage } from '@/features/discovery/discovery-page'
import { classifyIdea } from '@/features/discovery/content/discovery-fixtures'
import { ThemeProvider } from '@/lib/theme'
import type { DiscoveryService } from '@/services/discovery'
import { createMockDiscoveryService } from '@/services/mock/discovery'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f11-dq',
  displayName: 'Samira Chen',
  email: 'samira@example.com',
  provider: 'github' as const,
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
  if (!el) {
    throw new Error('Target element is null')
  }
  await act(async () => {
    el.click()
  })
}

async function clickButtonContaining(container: HTMLElement, text: string) {
  const match = Array.from(container.querySelectorAll('button')).find((b) =>
    b.textContent?.includes(text),
  )
  if (!match) {
    throw new Error(`Button containing "${text}" not found`)
  }
  await clickElement(match)
}

async function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype =
      input instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
    descriptor?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('F11 Discovery Question Engine, Validation & Recovery', () => {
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
    useMockSessionStore.getState().resetForTests(true)
    useMockSessionStore.getState().signInMock(TEST_USER, { onboardingStatus: 'completed' })
  })

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()
      if (fn) {
        await fn()
      }
    }
    vi.restoreAllMocks()
  })

  async function seedFintrackProject(projectService: ProjectService) {
    const ideaText =
      'I want to build a personal finance web application where users can track daily expenses, categorize transactions, set monthly budgets, and view spending reports.'
    const analysis = classifyIdea(ideaText)
    return projectService.createDraftProject({
      ownerId: TEST_USER.id,
      name: analysis.inferredName,
      description: ideaText,
      discoveryDraft: {
        ideaText,
        categoryKey: analysis.categoryKey,
        inferredName: analysis.inferredName,
        analysisSummary: analysis.analysisSummary,
        currentQuestionIndex: 0,
        viewMode: 'questions',
        questions: analysis.questions,
        answers: {},
        updatedAt: new Date().toISOString(),
      },
    })
  }

  async function mountDiscovery({
    projectId,
    projectService,
    discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 }),
  }: {
    projectId: string
    projectService: ProjectService
    discoveryService?: DiscoveryService
  }) {
    const rootRoute = createRootRoute({
      component: () => (
        <ThemeProvider>
          <Outlet />
        </ThemeProvider>
      ),
    })
    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: () => {
        const params = useParams({ strict: false }) as { projectId?: string }
        return (
          <DiscoveryPage
            projectId={params.projectId ?? ''}
            projectService={projectService}
            discoveryService={discoveryService}
          />
        )
      },
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div data-testid="app-library">All projects</div>,
    })
    const techStackRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/tech-stack',
      component: () => <div data-testid="tech-stack-handoff">Tech stack</div>,
    })
    const newProjectRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/new',
      component: () => <div>Composer</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([discoveryRoute, appRoute, techStackRoute, newProjectRoute]),
      history: createMemoryHistory({
        initialEntries: [`/projects/${projectId}/discovery`],
      }),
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

  it('walks through DQ01-DQ06 supporting custom Other, + Add another feature, Not sure yet, and Nothing else for now', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const { container } = await mountDiscovery({ projectId: created.id, projectService })

    // DQ01: Illustrated single select
    expect(container.textContent).toContain('Question 1 of 6')
    expect(container.textContent).toContain('What would you like Fintrack to focus on?')
    const nextBtn = () =>
      Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.includes('Next') || b.textContent?.includes('Review'),
      ) as HTMLButtonElement
    expect(nextBtn().disabled).toBe(true)

    await clickButtonContaining(container, 'Expense tracking and budgeting')
    expect(nextBtn().disabled).toBe(false)
    await clickElement(nextBtn())
    await flushUi()

    // DQ02: Multi-select rows + Not sure yet
    expect(container.textContent).toContain('Question 2 of 6')
    expect(container.textContent).toContain('Who will use Fintrack?')
    await clickButtonContaining(container, 'Not sure yet')
    await flushUi()

    // DQ03: Checklist + Add another feature with validation
    expect(container.textContent).toContain('Question 3 of 6')
    const categorizeLabel = Array.from(container.querySelectorAll('label')).find((l) =>
      l.textContent?.includes('Categorize transactions'),
    ) as HTMLLabelElement
    await clickElement(categorizeLabel)
    await clickButtonContaining(container, '+ Add another feature')

    const featureInput = container.querySelector('#add-custom-feature-input') as HTMLInputElement
    await setInputValue(featureInput, '   ')
    await clickButtonContaining(container, 'Add')
    expect(container.textContent).toContain('Enter a feature name before adding.')

    await setInputValue(featureInput, 'Receipt photo capture')
    await clickButtonContaining(container, 'Add')
    expect(container.textContent).toContain('Receipt photo capture')

    await clickElement(nextBtn())
    await flushUi()

    // DQ04: + Other custom option
    expect(container.textContent).toContain('Question 4 of 6')
    await clickButtonContaining(container, '+ Other')
    const otherInput = container.querySelector('#discovery-other-input') as HTMLInputElement
    await setInputValue(otherInput, 'Shared household accountant view')
    await clickElement(nextBtn())
    await flushUi()

    // DQ05: Chips
    expect(container.textContent).toContain('Question 5 of 6')
    await clickButtonContaining(container, 'Fast expense recording')
    await clickButtonContaining(container, 'Data privacy')
    await clickElement(nextBtn())
    await flushUi()

    // DQ06: Optional free-text + Nothing else for now
    expect(container.textContent).toContain('Question 6 of 6')
    const notesBox = container.querySelector('#question-textarea-DQ06') as HTMLTextAreaElement
    await setInputValue(notesBox, 'Support multi-currency')
    await clickButtonContaining(container, 'Nothing else for now')
    await flushUi()

    // Arrived at Review
    expect(container.textContent).toContain('Review your project details')
    expect(container.textContent).toContain('Not decided yet')
    expect(container.textContent).toContain('Categorize transactions, Receipt photo capture')
    expect(container.textContent).toContain('Shared household accountant view')
    expect(container.textContent).toContain('Nothing else for now')
  })

  it('uses distinct domain-relevant questions for non-Fintrack ideas', () => {
    const learning = classifyIdea(
      'I want to build an online learning platform where instructors publish video courses.',
    )
    expect(learning.categoryKey).toBe('learning')
    expect(learning.inferredName).not.toBe('Fintrack')
    expect(learning.questions.map((q) => q.prompt).join(' ')).not.toContain('Fintrack')
    expect(learning.questions.map((q) => q.prompt).join(' ')).toContain('course')
  })

  it('shows Follow-up Question Loading state while preparing subsequent question', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)

    let releaseFollowUp: (() => void) | null = null
    const slowFollowUpDiscovery: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      prepareFollowUp: () =>
        new Promise((resolve) => {
          releaseFollowUp = resolve
        }),
    }

    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService: slowFollowUpDiscovery,
    })

    await clickButtonContaining(container, 'Personal expense tracking')
    await clickButtonContaining(container, 'Next')
    await flushUi(2)

    expect(container.textContent).toContain('Preparing follow-up question...')
    expect(container.textContent).toContain('Adapting next question based on your answers...')

    if (releaseFollowUp) {
      await act(async () => {
        releaseFollowUp!()
      })
    }
    await flushUi()

    expect(container.textContent).toContain('Question 2 of 6')
  })

  it('handles save errors, offline interruption, Save & exit persistence, and deleted draft recovery', async () => {
    const baseService = createMockProjectService()
    const created = await seedFintrackProject(baseService)
    let failSave = true
    const controlledService: ProjectService = {
      ...baseService,
      saveDiscoveryDraft: async (req) => {
        if (failSave) {
          throw new Error('Save failed')
        }
        return baseService.saveDiscoveryDraft(req)
      },
    }

    const { container, router } = await mountDiscovery({
      projectId: created.id,
      projectService: controlledService,
    })

    await clickButtonContaining(container, 'Budget management')
    await clickButtonContaining(container, 'Next')
    await flushUi()

    expect(container.textContent).toContain("Couldn't save")
    expect(container.textContent).toContain("Couldn't save your answer. Try again.")

    // Simulate offline event then online recovery
    await act(async () => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
      window.dispatchEvent(new Event('offline'))
    })
    await flushUi(2)
    expect(container.textContent).toContain('Offline')
    expect(container.textContent).toContain('Connection lost. Your unsaved changes are still here.')

    failSave = false
    await act(async () => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
      window.dispatchEvent(new Event('online'))
    })
    await clickButtonContaining(container, 'Retry')
    await flushUi()

    expect(container.textContent).toContain('Saved.')
    expect(container.textContent).toContain('Question 2 of 6')

    // Save & exit persists progress cleanly without completing discovery
    await clickButtonContaining(container, 'Save & exit')
    await flushUi()

    expect(router.state.location.pathname).toBe('/app')
    const saved = await baseService.getProject({ ownerId: TEST_USER.id, projectId: created.id })
    expect(saved?.planningStage).toBe('discovery')
    expect(saved?.discoveryDraft?.currentQuestionIndex).toBe(1)

    // Missing/deleted draft recovery
    const missing = await mountDiscovery({
      projectId: 'proj_deleted_999',
      projectService: baseService,
    })
    expect(missing.container.textContent).toContain('Project not found')
    expect(missing.container.querySelector('a[href="/app"]')).not.toBeNull()
  })
})
