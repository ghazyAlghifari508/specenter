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
import {
  buildAdaptiveFollowUpQuestionFixtures,
  classifyIdea,
} from '@/features/discovery/content/discovery-fixtures'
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

async function finishDetailsWithUncertainty(container: HTMLElement) {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    if (container.textContent?.includes('Review your project details')) {
      return
    }
    await clickButtonContaining(container, 'Not sure yet')
    const forwardButton = Array.from(container.querySelectorAll('button')).find((button) => {
      const label = button.textContent?.trim() ?? ''
      return label.includes('Next') || label.includes('Review answers')
    })
    if (!forwardButton) {
      throw new Error('Discovery forward action not found')
    }
    await clickElement(forwardButton)
    await flushUi(3)
  }
  throw new Error('Discovery details did not reach review')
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

  it('keeps an uncertain answer on the current question until Next is selected', async () => {
    const projectService = createMockProjectService()
    const ideaText = 'An appointment booking app for independent salons.'
    const analysis = classifyIdea(ideaText)
    const created = await projectService.createDraftProject({
      ownerId: TEST_USER.id,
      name: analysis.inferredName,
      description: ideaText,
      discoveryDraft: {
        ideaText,
        categoryKey: analysis.categoryKey,
        inferredName: analysis.inferredName,
        analysisSummary: analysis.analysisSummary,
        currentQuestionIndex: 0,
        currentSection: 'details',
        viewMode: 'questions',
        questions: analysis.questions,
        answers: {},
        updatedAt: new Date().toISOString(),
      },
    })
    const { container } = await mountDiscovery({ projectId: created.id, projectService })
    const firstQuestion = analysis.questions[0]!

    expect(container.textContent).toContain('Question 1 of')
    expect(container.textContent).toContain(firstQuestion.prompt)
    await clickButtonContaining(container, 'Not sure yet')

    expect(container.textContent).toContain('Question 1 of')
    expect(container.textContent).toContain(firstQuestion.prompt)
    expect(container.textContent).toContain('Not decided yet')

    await clickButtonContaining(container, firstQuestion.options[0]!.label)
    expect(container.textContent).not.toContain('Not decided yet')
    expect(container.textContent).toContain('Question 1 of')

    await clickButtonContaining(container, 'Not sure yet')
    expect(container.textContent).toContain('Not decided yet')

    await clickButtonContaining(container, 'Next')
    expect(container.textContent).toContain('Question 2 of')
    expect(container.textContent).not.toContain(firstQuestion.prompt)
  })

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

  it('collects fixed answers with Other and editable capabilities before reviewing adaptive details', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const { container } = await mountDiscovery({ projectId: created.id, projectService })

    expect(container.textContent).toContain('Question 1 of 6')
    await setInputValue(
      container.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Who are you building this for, and what problem do they face?"]',
      )!,
      'Families need a shared view of household spending.',
    )
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain('Question 2 of 6')
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[aria-label="Custom answer"]')!,
      'A shared household ledger',
    )
    await clickButtonContaining(container, 'Back')
    const firstQuestionInput = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Who are you building this for, and what problem do they face?"]',
    )!
    expect(firstQuestionInput.value).toBe('Families need a shared view of household spending.')
    await clickButtonContaining(container, 'Next')
    expect(container.textContent).toContain('Question 2 of 6')
    expect(
      (container.querySelector('input[aria-label="Custom answer"]') as HTMLInputElement).value,
    ).toBe('A shared household ledger')
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain('Question 3 of 6')
    await clickButtonContaining(container, 'Reduce mistakes')
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain('Question 4 of 6')
    await clickButtonContaining(container, 'Add another feature')
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[aria-label="Capability 1"]')!,
      'Shared household ledger',
    )
    await clickButtonContaining(container, 'Add another feature')
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[aria-label="Capability 2"]')!,
      'Monthly spending reports',
    )
    await clickElement(
      container.querySelector('button[aria-label="Remove capability 1"]') as HTMLElement,
    )
    expect(
      (container.querySelector('input[aria-label="Capability 1"]') as HTMLInputElement).value,
    ).toBe('Monthly spending reports')
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain('Question 5 of 6')
    await clickButtonContaining(container, 'Ease of use')
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[aria-label="Custom answer"]')!,
      'Works well for families',
    )
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain('Question 6 of 6')
    const notesBox = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Are there any additional requirements or constraints?"]',
    )!
    await setInputValue(notesBox, 'Support multiple currencies.')
    await clickButtonContaining(container, 'Continue')
    await flushUi()

    expect(container.textContent).toContain('Project details')
    await finishDetailsWithUncertainty(container)

    expect(container.textContent).toContain('Review your project details')
    expect(container.textContent).toContain('Project basics')
    expect(container.textContent).toContain('Project details')
    expect(container.textContent).toContain('A shared household ledger')
    expect(container.textContent).toContain('Monthly spending reports')
    expect(container.textContent).toContain('Works well for families')
    expect(container.textContent).toContain('Support multiple currencies.')
    expect(container.textContent).toContain('Not decided yet')
  })

  it('completes Project basics before generating contextual Project details and reviews both sections', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const generateAdaptiveQuestions = vi.spyOn(discoveryService, 'generateAdaptiveQuestions')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    expect(container.textContent).toContain('Project basics')
    expect(container.textContent).toContain('Question 1 of 6')
    expect(container.textContent).toContain(
      'Who are you building this for, and what problem do they face?',
    )
    await setInputValue(
      container.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Who are you building this for, and what problem do they face?"]',
      )!,
      'Freelancers need a simpler view of their monthly budget.',
    )
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Using spreadsheets or documents')
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Save users time')
    await clickButtonContaining(container, 'Next')

    const firstCapability = container.querySelector<HTMLInputElement>(
      'input[aria-label="Capability 1"]',
    )
    expect(firstCapability).not.toBeNull()
    await setInputValue(firstCapability!, 'Export monthly reports')
    await clickButtonContaining(container, 'Add another feature')
    const secondCapability = container.querySelector<HTMLInputElement>(
      'input[aria-label="Capability 2"]',
    )
    expect(secondCapability).not.toBeNull()
    await setInputValue(secondCapability!, 'Import bank transactions')
    expect(generateAdaptiveQuestions).not.toHaveBeenCalled()
    await clickButtonContaining(container, 'Next')

    await clickButtonContaining(container, 'Privacy')
    await clickButtonContaining(container, 'Next')
    expect(container.textContent).toContain('Question 6 of 6')
    expect(
      Array.from(container.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Nothing else for now'),
      ),
    ).toBe(false)
    await clickButtonContaining(container, 'Continue')
    await flushUi()

    expect(generateAdaptiveQuestions).toHaveBeenCalledOnce()
    expect(generateAdaptiveQuestions.mock.calls[0]?.[0].baselineAnswers.BL01?.freeText).toContain(
      'Freelancers',
    )
    expect(generateAdaptiveQuestions.mock.calls[0]?.[0].baselineAnswers.BL04?.customItems).toEqual([
      'Export monthly reports',
      'Import bank transactions',
    ])
    expect(container.textContent).toContain('Project details')
    expect(container.textContent).toContain('Question 1 of')
    expect(container.textContent).toContain('How should users manage their financial records?')

    await finishDetailsWithUncertainty(container)

    expect(container.textContent).toContain('Review your project details')
    expect(container.textContent).toContain('Project basics')
    expect(container.textContent).toContain('Project details')
    expect(container.textContent).toContain('Export monthly reports, Import bank transactions')
    expect(container.textContent).toContain('No additional details provided')
    expect(container.textContent).toContain(
      'Freelancers need a simpler view of their monthly budget.',
    )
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

  it('shows the shared loader only after adaptive question preparation remains pending', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)

    let releaseFollowUp:
      | ((
          questions: Awaited<
            ReturnType<NonNullable<DiscoveryService['generateAdaptiveQuestions']>>
          >,
        ) => void)
      | null = null
    const slowFollowUpDiscovery: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateAdaptiveQuestions: () =>
        new Promise((resolve) => {
          releaseFollowUp = resolve
        }),
    }

    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService: slowFollowUpDiscovery,
    })

    await setInputValue(
      container.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Who are you building this for, and what problem do they face?"]',
      )!,
      'Households want to monitor expenses.',
    )
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Using an existing application')
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Save users time')
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Add another feature')
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[aria-label="Capability 1"]')!,
      'Track expenses',
    )
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Ease of use')
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Continue')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })

    expect(container.querySelector('[data-testid="shared-generation-state"]')).not.toBeNull()
    expect(container.textContent).toContain('Preparing your questions')

    if (releaseFollowUp) {
      const adaptiveQuestions = classifyIdea('A personal finance app').questions
      await act(async () => {
        releaseFollowUp!(adaptiveQuestions)
      })
      await flushUi()
      expect(container.textContent).toContain(`Question 1 of ${adaptiveQuestions.length}`)
    }
    await flushUi()

    expect(container.textContent).toContain('Project details')
    expect(container.textContent).toMatch(/Question 1 of \d+/)
  })

  it('keeps ordinary detail navigation available while adaptive follow-ups are prepared', async () => {
    const projectService = createMockProjectService()
    const ideaText = 'An appointment booking app for independent salons.'
    const analysis = classifyIdea(ideaText)
    const paymentIndex = analysis.questions.findIndex(
      (question) => question.id === 'BOOKING-PAYMENTS',
    )
    expect(paymentIndex).toBeGreaterThan(0)

    const currentQuestion = analysis.questions[paymentIndex - 1]!
    const created = await projectService.createDraftProject({
      ownerId: TEST_USER.id,
      name: analysis.inferredName,
      description: ideaText,
      discoveryDraft: {
        ideaText,
        categoryKey: analysis.categoryKey,
        inferredName: analysis.inferredName,
        analysisSummary: analysis.analysisSummary,
        currentQuestionIndex: paymentIndex - 1,
        currentSection: 'details',
        viewMode: 'questions',
        questions: analysis.questions,
        answers: {
          [currentQuestion.id]: {
            questionId: currentQuestion.id,
            selectedIds: [],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: true,
            optionalDeclined: false,
          },
          'BOOKING-PAYMENTS': {
            questionId: 'BOOKING-PAYMENTS',
            selectedIds: ['deposit'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
        },
        updatedAt: new Date().toISOString(),
      },
    })

    let releaseFollowUps:
      | ((
          questions: Awaited<
            ReturnType<NonNullable<DiscoveryService['generateAdaptiveFollowUpQuestions']>>
          >,
        ) => void)
      | null = null
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateAdaptiveFollowUpQuestions: () =>
        new Promise((resolve) => {
          releaseFollowUps = resolve
        }),
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Next')
    await flushUi()
    expect(container.textContent).toContain(analysis.questions[paymentIndex]!.prompt)
    expect(container.querySelector('[data-testid="shared-generation-state"]')).toBeNull()

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })
    expect(container.textContent).toContain(analysis.questions[paymentIndex]!.prompt)
    expect(container.querySelector('[data-testid="shared-generation-state"]')).toBeNull()

    const followUps = buildAdaptiveFollowUpQuestionFixtures({
      questions: analysis.questions,
      answers: {
        'BOOKING-PAYMENTS': {
          questionId: 'BOOKING-PAYMENTS',
          selectedIds: ['deposit'],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: '',
          uncertain: false,
          optionalDeclined: false,
        },
      },
    })
    expect(followUps.map((question) => question.id)).toContain('BOOKING-DEPOSIT-CANCELLATION')
    await act(async () => {
      releaseFollowUps?.(followUps)
    })
    await flushUi()

    await clickButtonContaining(container, 'Next')
    await flushUi()
    expect(container.textContent).toContain(
      'What should happen to an appointment deposit when a booking is cancelled?',
    )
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

    await setInputValue(
      container.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Who are you building this for, and what problem do they face?"]',
      )!,
      'Families need to track expenses.',
    )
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
