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
  buildContextualDefaultQuestions,
  classifyIdea,
} from '@/features/discovery/content/discovery-fixtures'
import { createEmptyAnswer, type DiscoveryAnswer } from '@/schemas/discovery'
import { ThemeProvider } from '@/lib/theme'
import type { DiscoveryService } from '@/services/discovery'
import { createMockDiscoveryService } from '@/services/mock/discovery'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'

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
    if (container.textContent?.includes('Discovery answers')) {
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
      input.tagName.toLowerCase() === 'textarea'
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
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })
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

  async function seedReviewProject(projectService: ProjectService, ideaText: string) {
    const analysis = classifyIdea(ideaText)
    const defaultQuestions = buildContextualDefaultQuestions({ ideaText, answers: {} })
    const answers: Record<string, DiscoveryAnswer> = Object.fromEntries(
      [...defaultQuestions, ...analysis.questions].map((question) => [
        question.id,
        createEmptyAnswer(question.id),
      ]),
    )
    answers.BL01 = {
      ...createEmptyAnswer('BL01'),
      selectedIds: [defaultQuestions[0]!.options[0]!.id],
    }
    answers.BL02 = { ...createEmptyAnswer('BL02'), selectedIds: ['manual-process'] }
    answers.BL03 = { ...createEmptyAnswer('BL03'), selectedIds: ['save-time'] }
    answers.BL04 = {
      ...createEmptyAnswer('BL04'),
      selectedIds: [defaultQuestions[3]!.options[0]!.id],
      otherSelected: true,
      otherText: 'Export custom reports',
    }
    answers.BL05 = { ...createEmptyAnswer('BL05'), selectedIds: ['ease-of-use'] }
    answers.BL06 = {
      ...createEmptyAnswer('BL06'),
      selectedIds: ideaText.includes('supports recurring transactions')
        ? ['finance-no-recurring-transactions']
        : ['no-additional-requirements'],
    }
    for (const question of analysis.questions) {
      answers[question.id] =
        question.id === 'FIN-RECURRING-TRANSACTIONS'
          ? { ...createEmptyAnswer(question.id), selectedIds: ['no'] }
          : { ...createEmptyAnswer(question.id), uncertain: true }
    }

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
        currentSection: 'details',
        viewMode: 'review',
        questions: analysis.questions,
        answers,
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

    // Legacy section-relative position maps onto the unified sequence (§9).
    expect(container.textContent).toContain('Question 7 of')
    expect(container.textContent).toContain(firstQuestion.prompt)
    await clickButtonContaining(container, 'Not sure yet')

    expect(container.textContent).toContain('Question 7 of')
    expect(container.textContent).toContain(firstQuestion.prompt)
    expect(container.textContent).toContain('Not decided yet')

    await clickButtonContaining(container, firstQuestion.options[0]!.label)
    expect(container.textContent).not.toContain('Not decided yet')
    expect(container.textContent).toContain('Question 7 of')

    await clickButtonContaining(container, 'Not sure yet')
    expect(container.textContent).toContain('Not decided yet')

    await clickButtonContaining(container, 'Next')
    expect(container.textContent).toContain('Question 8 of')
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

    const firstTotal = container.textContent?.match(/Question 1 of (\d+)/)?.[1]
    expect(firstTotal).toBeDefined()
    expect(Number(firstTotal)).toBeGreaterThan(6)
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLTextAreaElement | HTMLInputElement>(
        '[aria-label="Custom answer"]',
      )!,
      'Families need a shared view of household spending.',
    )
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain(`Question 2 of ${firstTotal}`)
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[aria-label="Custom answer"]')!,
      'A shared household ledger',
    )
    await clickButtonContaining(container, 'Back')
    const firstQuestionInput = container.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '[aria-label="Custom answer"]',
    )!
    expect(firstQuestionInput.value).toBe('Families need a shared view of household spending.')
    await clickButtonContaining(container, 'Next')
    expect(container.textContent).toContain(`Question 2 of ${firstTotal}`)
    expect(
      (container.querySelector('input[aria-label="Custom answer"]') as HTMLInputElement).value,
    ).toBe('A shared household ledger')
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain(`Question 3 of ${firstTotal}`)
    await clickButtonContaining(container, 'Reduce mistakes')
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain(`Question 4 of ${firstTotal}`)
    await clickButtonContaining(container, 'Income and expense tracking')
    await clickButtonContaining(container, 'Monthly budgets')
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLTextAreaElement | HTMLInputElement>(
        '[aria-label="Custom answer"]',
      )!,
      'Shared household ledger\nMonthly spending reports',
    )
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain(`Question 5 of ${firstTotal}`)
    await clickButtonContaining(container, 'Ease of use')
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[aria-label="Custom answer"]')!,
      'Works well for families',
    )
    await clickButtonContaining(container, 'Next')

    expect(container.textContent).toContain(`Question 6 of ${firstTotal}`)
    await clickButtonContaining(container, 'Other')
    const notesBox = container.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '[aria-label="Custom answer"]',
    )!
    await setInputValue(notesBox, 'Support multiple currencies.')
    await clickButtonContaining(container, 'Next')
    await flushUi()

    expect(container.textContent).toContain(`Question 7 of ${firstTotal}`)
    await finishDetailsWithUncertainty(container)

    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).not.toContain('Project brief')
    expect(container.textContent).toContain('Project idea')
    expect(container.textContent).toContain('A shared household ledger')
    expect(container.textContent).toContain('Monthly spending reports')
    expect(container.textContent).toContain('Works well for families')
    expect(container.textContent).toContain('Support multiple currencies.')
    expect(container.textContent).toContain('Not decided yet')
  })

  it('applies a recommendation without advancing and confirms it through Next', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const recommendAnswer = vi.spyOn(discoveryService, 'recommendAnswer')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend for me')
    await flushUi()

    expect(recommendAnswer).toHaveBeenCalledOnce()
    const recommendationTotal = container.textContent?.match(/Question 1 of (\d+)/)?.[1]
    expect(recommendationTotal).toBeDefined()
    const recommended = container.querySelector<HTMLButtonElement>(
      'button[role="radio"][aria-checked="true"]',
    )
    expect(recommended).not.toBeNull()
    const recommendedLabel = recommended!.textContent

    await clickButtonContaining(container, 'Next')
    await flushUi()
    const saved = await projectService.getProject({ ownerId: TEST_USER.id, projectId: created.id })
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('recommended')
    expect(saved?.discoveryDraft?.answers.BL01?.recommendationConfirmed).toBe(true)
    expect(container.textContent).toContain(`Question 2 of ${recommendationTotal}`)

    await clickButtonContaining(container, 'Back')
    expect(container.querySelector('button[role="radio"][aria-checked="true"]')?.textContent).toBe(
      recommendedLabel,
    )
  })

  it('keeps the current answer when recommendation preparation fails', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    vi.spyOn(discoveryService, 'recommendAnswer').mockRejectedValue(new Error('offline'))
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickElement(container.querySelector('button[role="radio"]'))
    const selectedLabel = container.querySelector<HTMLButtonElement>(
      'button[role="radio"][aria-checked="true"]',
    )?.textContent
    await clickButtonContaining(container, 'Recommend for me')
    await flushUi()

    expect(container.textContent).toContain(
      'Could not prepare a recommendation. Your answer is unchanged.',
    )
    expect(container.textContent).toMatch(/Question 1 of \d+/)
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe(selectedLabel)
  })

  it('offers contextual recommendations for adaptive questions too', async () => {
    const projectService = createMockProjectService()
    const ideaText = 'A personal finance app for individual accounts only.'
    const analysis = classifyIdea(ideaText)
    const privacyQuestionIndex = analysis.questions.findIndex((question) => question.id === 'DQ04')
    const created = await projectService.createDraftProject({
      ownerId: TEST_USER.id,
      name: analysis.inferredName,
      description: ideaText,
      discoveryDraft: {
        ideaText,
        categoryKey: analysis.categoryKey,
        inferredName: analysis.inferredName,
        analysisSummary: analysis.analysisSummary,
        currentSection: 'details',
        currentQuestionIndex: privacyQuestionIndex,
        viewMode: 'questions',
        questions: analysis.questions,
        answers: {},
        updatedAt: new Date().toISOString(),
      },
    })
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const recommendAnswer = vi.spyOn(discoveryService, 'recommendAnswer')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    expect(container.textContent).toContain('How should users manage their financial records?')
    await clickButtonContaining(container, 'Recommend for me')
    await flushUi()

    expect(recommendAnswer).toHaveBeenCalledOnce()
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toContain('Each user manages their own private records')
  })

  it('supports independent capability bubbles, validates Other, and enforces the exclusive no-requirements option', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const { container } = await mountDiscovery({ projectId: created.id, projectService })

    await clickElement(container.querySelector('button[role="radio"]'))
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Using an existing application')
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Save users time')
    await clickButtonContaining(container, 'Next')

    await clickButtonContaining(container, 'Income and expense tracking')
    await clickButtonContaining(container, 'Monthly budgets')
    expect(
      Array.from(container.querySelectorAll('button[role="checkbox"][aria-checked="true"]'))
        .map((button) => button.textContent)
        .join(' '),
    ).toContain('Income and expense tracking')
    expect(
      Array.from(container.querySelectorAll('button[role="checkbox"][aria-checked="true"]'))
        .map((button) => button.textContent)
        .join(' '),
    ).toContain('Monthly budgets')

    await clickElement(
      Array.from(container.querySelectorAll<HTMLButtonElement>('button[role="checkbox"]')).find(
        (button) => button.textContent?.trim() === 'Other',
      ) ?? null,
    )
    const nextButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.trim().includes('Next'),
    )!
    expect(
      Array.from(container.querySelectorAll('button[role="checkbox"]'))
        .find((button) => button.textContent?.trim() === 'Other')
        ?.getAttribute('aria-checked'),
    ).toBe('true')
    expect(
      container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Custom answer"]')?.value,
    ).toBe('')
    expect(nextButton.disabled).toBe(true)
    await setInputValue(
      container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Custom answer"]')!,
      'Export monthly reports',
    )
    expect(nextButton.disabled).toBe(false)
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Ease of use')
    await clickButtonContaining(container, 'Next')

    await clickButtonContaining(container, 'No additional requirements')
    expect(
      Array.from(container.querySelectorAll('button[role="checkbox"]'))
        .find((button) => button.textContent?.includes('No additional requirements'))
        ?.getAttribute('aria-checked'),
    ).toBe('true')
    await clickButtonContaining(container, 'No bank synchronization')
    expect(
      Array.from(container.querySelectorAll('button[role="checkbox"]'))
        .find((button) => button.textContent?.includes('No additional requirements'))
        ?.getAttribute('aria-checked'),
    ).toBe('false')
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Custom answer"]')!,
      'Offline access',
    )
    await clickButtonContaining(container, 'No additional requirements')
    expect(
      Array.from(container.querySelectorAll('button[role="checkbox"]'))
        .find((button) => button.textContent?.trim() === 'Other')
        ?.getAttribute('aria-checked'),
    ).toBe('false')
    expect(
      Array.from(container.querySelectorAll('button[role="checkbox"]'))
        .find((button) => button.textContent?.includes('No bank synchronization'))
        ?.getAttribute('aria-checked'),
    ).toBe('false')
    await clickButtonContaining(container, 'Next')
    expect(container.textContent).toMatch(/Question 7 of \d+/)
  })

  it('keeps Review edits cancellable, saves bubble answers, and uses plain contextual icons', async () => {
    const projectService = createMockProjectService()
    const created = await seedReviewProject(
      projectService,
      'A personal finance app for university students to track expenses and budgets.',
    )
    const { container } = await mountDiscovery({ projectId: created.id, projectService })
    const getCapabilityCard = () =>
      Array.from(container.querySelectorAll('article')).find((article) =>
        article.textContent?.includes('Which capabilities are essential for your first release?'),
      )!

    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).not.toContain('Project brief')
    const icon = getCapabilityCard().querySelector('svg[aria-hidden="true"]')
    expect(icon?.getAttribute('class')).toContain('size-5')
    expect(icon?.parentElement?.getAttribute('class')).not.toMatch(/\bbg-|\bborder|\brounded-/)

    const editButtonSelector =
      'button[aria-label="Edit Which capabilities are essential for your first release?"]'
    await clickElement(container.querySelector(editButtonSelector))
    await clickButtonContaining(container, 'Spending reports')
    await clickButtonContaining(container, 'Cancel')
    expect(getCapabilityCard().textContent).not.toContain('Spending reports')
    expect(getCapabilityCard().textContent).toContain('Export custom reports')

    await clickElement(container.querySelector(editButtonSelector))
    await clickButtonContaining(container, 'Spending reports')
    await clickElement(
      Array.from(getCapabilityCard().querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Save',
      ) ?? null,
    )
    await flushUi()
    expect(container.textContent).toContain(
      'Which capabilities are essential for your first release?',
    )
    expect(getCapabilityCard().textContent).toContain('Income and expense tracking')
    expect(getCapabilityCard().textContent).toContain('Spending reports')
    expect(getCapabilityCard().textContent).toContain('Export custom reports')
  })

  it('keeps generated adaptive questions and answers when a baseline answer is edited', async () => {
    const projectService = createMockProjectService()
    const ideaText = 'A personal finance app for university students to track expenses and budgets.'
    const analysis = classifyIdea(ideaText)
    const defaultQuestions = buildContextualDefaultQuestions({ ideaText, answers: {} })
    const adaptiveQuestion = {
      id: 'AQ-ai-generated',
      code: 'AQ-ai-generated',
      sectionTitle: 'Project details',
      prompt: 'Should budgets roll over between months?',
      helperText: '',
      type: 'single-choice' as const,
      presentation: 'rows' as const,
      required: true,
      allowOther: false,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [
        { id: 'rollover', label: 'Roll unused budget over' },
        { id: 'reset', label: 'Reset each month' },
      ],
    }
    const answers: Record<string, DiscoveryAnswer> = {
      ...Object.fromEntries(
        [...defaultQuestions, adaptiveQuestion].map((question) => [
          question.id,
          createEmptyAnswer(question.id),
        ]),
      ),
      BL01: {
        ...createEmptyAnswer('BL01'),
        selectedIds: [defaultQuestions[0]!.options[0]!.id],
      },
      BL02: { ...createEmptyAnswer('BL02'), selectedIds: ['manual-process'] },
      BL03: { ...createEmptyAnswer('BL03'), selectedIds: ['save-time'] },
      BL04: {
        ...createEmptyAnswer('BL04'),
        selectedIds: [defaultQuestions[3]!.options[0]!.id],
        otherSelected: true,
        otherText: 'Export custom reports',
      },
      BL05: { ...createEmptyAnswer('BL05'), selectedIds: ['ease-of-use'] },
      BL06: { ...createEmptyAnswer('BL06'), selectedIds: ['no-additional-requirements'] },
      [adaptiveQuestion.id]: {
        ...createEmptyAnswer(adaptiveQuestion.id),
        selectedIds: ['rollover'],
      },
    }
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
        viewMode: 'review',
        questions: [adaptiveQuestion],
        answers,
        updatedAt: new Date().toISOString(),
      },
    })
    const { container } = await mountDiscovery({ projectId: created.id, projectService })
    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).toContain('Should budgets roll over between months?')

    const editButtonSelector =
      'button[aria-label="Edit Which capabilities are essential for your first release?"]'
    await clickElement(container.querySelector(editButtonSelector))
    await clickButtonContaining(container, 'Spending reports')
    await clickElement(
      Array.from(container.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Save',
      ) ?? null,
    )
    await flushUi()

    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    const savedQuestions = saved?.discoveryDraft?.questions ?? []
    expect(savedQuestions.map((question) => question.id)).toEqual([adaptiveQuestion.id])
    expect(saved?.discoveryDraft?.answers[adaptiveQuestion.id]?.selectedIds).toEqual(['rollover'])
    expect(container.textContent).toContain('Should budgets roll over between months?')
  })

  it('requires users to resolve a material scope conflict before completing Discovery', async () => {
    const projectService = createMockProjectService()
    const ideaText =
      'A finance app that supports recurring transactions for individual accounts only.'
    const created = await seedReviewProject(projectService, ideaText)
    const { container, router } = await mountDiscovery({ projectId: created.id, projectService })

    expect(container.textContent).toContain('Your original idea included recurring transactions.')
    expect(container.textContent).toContain('Your current answer excludes recurring transactions.')
    await clickButtonContaining(container, 'Continue to tech stack')
    expect(container.textContent).toContain('Confirm the updated requirement or revise the answer')
    expect(router.state.location.pathname).toBe(`/projects/${created.id}/discovery`)

    await clickButtonContaining(container, 'Continue with updated requirement')
    await flushUi()
    expect(container.textContent).not.toContain(
      'Your original idea included recurring transactions.',
    )
    await clickButtonContaining(container, 'Continue to tech stack')
    await flushUi()

    const completed = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(completed?.confirmedDiscovery?.resolvedConflictIds).toContain(
      'recurring-transactions-updated',
    )
  })

  it('collects one continuous Discovery sequence before reviewing the answers', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const generateAdaptiveQuestions = vi.spyOn(discoveryService, 'generateAdaptiveQuestions')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })
    await flushUi()

    // R38.39 §4: the sequence already covers baseline and project-specific
    // questions from the first question, without regenerating saved drafts.
    expect(generateAdaptiveQuestions).not.toHaveBeenCalled()
    const total = container.textContent?.match(/Question 1 of (\d+)/)?.[1]
    expect(total).toBeDefined()
    expect(Number(total)).toBeGreaterThan(6)
    expect(container.textContent).toContain('Discovery')
    expect(container.textContent).not.toContain('Project basics')
    expect(container.textContent).toContain(
      'Who are you building this for, and what problem do they face?',
    )
    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLTextAreaElement | HTMLInputElement>(
        '[aria-label="Custom answer"]',
      )!,
      'Freelancers need a simpler view of their monthly budget.',
    )
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Using spreadsheets or documents')
    await clickButtonContaining(container, 'Next')
    await clickButtonContaining(container, 'Save users time')
    await clickButtonContaining(container, 'Next')

    await clickButtonContaining(container, 'Other')
    const capabilityField = container.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '[aria-label="Custom answer"]',
    )
    expect(capabilityField).not.toBeNull()
    await setInputValue(capabilityField!, 'Export monthly reports\nImport bank transactions')
    await clickButtonContaining(container, 'Next')

    await clickButtonContaining(container, 'Privacy')
    await clickButtonContaining(container, 'Next')
    // Adaptive reconciliation may legitimately change the denominator (§4).
    const reconciledTotal = container.textContent?.match(/Question 6 of (\d+)/)?.[1]
    expect(reconciledTotal).toBeDefined()
    expect(Number(reconciledTotal)).toBeLessThanOrEqual(Number(total))
    expect(
      Array.from(container.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Nothing else for now'),
      ),
    ).toBe(false)
    await clickButtonContaining(container, 'Next')
    await flushUi()

    // The seventh question is the first project-specific question, in the
    // same session and with the same total.
    expect(container.textContent).toContain(`Question 7 of ${reconciledTotal}`)
    expect(container.textContent).toContain('How should users manage their financial records?')
    expect(generateAdaptiveQuestions).not.toHaveBeenCalled()

    await finishDetailsWithUncertainty(container)

    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).not.toContain('Project brief')
    expect(container.textContent).not.toContain('Project details')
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

  it('prepares the full sequence in the background without a second loading stage', async () => {
    const projectService = createMockProjectService()
    const ideaText =
      'I want to build a personal finance web application where users can track daily expenses, categorize transactions, set monthly budgets, and view spending reports.'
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
        viewMode: 'questions',
        questions: [],
        answers: {},
        updatedAt: new Date().toISOString(),
      },
    })

    let releaseAdaptive:
      | ((
          questions: Awaited<
            ReturnType<NonNullable<DiscoveryService['generateAdaptiveQuestions']>>
          >,
        ) => void)
      | null = null
    const slowDiscovery: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateAdaptiveQuestions: () =>
        new Promise((resolve) => {
          releaseAdaptive = resolve
        }),
    }

    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService: slowDiscovery,
    })
    await flushUi()

    // While preparation is pending the baseline question stays usable and no
    // separate Project Details loading stage appears (§4, §5).
    expect(container.textContent).toContain('Question 1 of 6')
    expect(container.querySelector('[data-testid="shared-generation-state"]')).toBeNull()
    expect(container.textContent).not.toContain('Project details')

    if (releaseAdaptive) {
      const adaptiveQuestions = classifyIdea('A personal finance app').questions
      await act(async () => {
        releaseAdaptive!(adaptiveQuestions)
      })
      await flushUi()
      expect(container.textContent).toContain(`Question 1 of ${6 + adaptiveQuestions.length}`)
    }
    await flushUi()

    expect(container.textContent).toContain('Discovery')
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

  it('recommends the whole sequence and opens Discovery review without confirming Discovery', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({
      defaultDelayMs: 0,
      recommendAllDelayMs: 0,
    })
    const recommendAll = vi.spyOn(discoveryService, 'recommendAllAnswers')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi()

    expect(recommendAll).toHaveBeenCalledOnce()
    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).not.toContain('Project brief')
    expect(container.textContent).not.toMatch(/Question 1 of \d+/)
    expect(container.textContent).toContain(
      'Who are you building this for, and what problem do they face?',
    )
    expect(container.textContent).toContain('Continue to tech stack')

    const saved = await projectService.getProject({ ownerId: TEST_USER.id, projectId: created.id })
    expect(saved?.planningStage).toBe('discovery')
    expect(saved?.discoveryDraft?.viewMode).toBe('review')
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('recommended')
    expect(saved?.discoveryDraft?.answers.BL01?.recommendationConfirmed).toBe(false)
    expect(saved?.confirmedDiscovery ?? null).toBeNull()
    const adaptiveIds = (saved?.discoveryDraft?.questions ?? []).map((question) => question.id)
    expect(new Set(adaptiveIds).size).toBe(adaptiveIds.length)
    const recommendedAdaptive = Object.entries(saved?.discoveryDraft?.answers ?? {}).filter(
      ([questionId, answer]) => questionId !== 'BL01' && answer.provenance === 'recommended',
    )
    expect(recommendedAdaptive.length).toBeGreaterThan(0)
  })

  it('waits for initial adaptive questions to be saved before requesting all recommendations', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const draft = created.discoveryDraft
    if (!draft || draft.questions.length === 0) throw new Error('Expected seed questions')
    await projectService.saveDiscoveryDraft({
      ownerId: TEST_USER.id,
      projectId: created.id,
      discoveryDraft: { ...draft, questions: [] },
    })

    const saveDraft = projectService.saveDiscoveryDraft.bind(projectService)
    let releaseSave: (() => void) | undefined
    const saveGate = new Promise<void>((resolve) => {
      releaseSave = resolve
    })
    vi.spyOn(projectService, 'saveDiscoveryDraft').mockImplementationOnce(async (request) => {
      await saveGate
      return saveDraft(request)
    })
    const discoveryService = createMockDiscoveryService({
      defaultDelayMs: 0,
      recommendAllDelayMs: 0,
    })
    let releaseAdaptive: (() => void) | undefined
    vi.spyOn(discoveryService, 'generateAdaptiveQuestions').mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseAdaptive = () => resolve(draft.questions)
        }),
    )
    const recommendAll = vi.spyOn(discoveryService, 'recommendAllAnswers')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    expect(recommendAll).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Preparing all answers')

    await act(async () => releaseAdaptive?.())
    await flushUi()
    expect(recommendAll).not.toHaveBeenCalled()

    await act(async () => releaseSave?.())
    await flushUi()
    expect(recommendAll).toHaveBeenCalledOnce()
    expect(recommendAll.mock.calls[0]?.[0].questions.map(({ id }) => id)).toEqual(
      expect.arrayContaining(draft.questions.map(({ id }) => id)),
    )
    const saved = await projectService.getProject({ ownerId: TEST_USER.id, projectId: created.id })
    expect(saved?.discoveryDraft?.viewMode).toBe('review')
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('recommended')
  })

  it('keeps manual answers when recommending all answers', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({
      defaultDelayMs: 0,
      recommendAllDelayMs: 0,
    })
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    const manualOption = container.querySelector<HTMLButtonElement>('button[role="radio"]')!
    const manualLabel = manualOption.textContent ?? ''
    await clickElement(manualOption)
    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi()

    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).toContain(manualLabel)
    const saved = await projectService.getProject({ ownerId: TEST_USER.id, projectId: created.id })
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('manual')
  })

  it('preserves already-confirmed recommendations when recommending all answers', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({
      defaultDelayMs: 0,
      recommendAllDelayMs: 0,
    })
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend for me')
    await flushUi()
    await clickButtonContaining(container, 'Next')
    await flushUi()
    const confirmed = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(confirmed?.discoveryDraft?.answers.BL01?.recommendationConfirmed).toBe(true)
    const confirmedAnswer = confirmed?.discoveryDraft?.answers.BL01

    await clickButtonContaining(container, 'Back')
    await flushUi()
    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi()

    expect(container.textContent).toContain('Discovery answers')
    const saved = await projectService.getProject({ ownerId: TEST_USER.id, projectId: created.id })
    expect(saved?.discoveryDraft?.answers.BL01).toEqual(confirmedAnswer)
    expect(saved?.discoveryDraft?.answers.BL01?.recommendationConfirmed).toBe(true)
  })

  it('stays on the question when recommending all answers cannot be saved', async () => {
    const baseService = createMockProjectService()
    const created = await seedFintrackProject(baseService)
    const discoveryService = createMockDiscoveryService({
      defaultDelayMs: 0,
      recommendAllDelayMs: 0,
    })
    const controlledService: ProjectService = {
      ...baseService,
      saveDiscoveryDraft: async () => {
        throw new Error('Save failed')
      },
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService: controlledService,
      discoveryService,
    })

    const manualOption = container.querySelector<HTMLButtonElement>('button[role="radio"]')!
    const manualLabel = manualOption.textContent
    await clickElement(manualOption)
    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi()

    expect(container.textContent).not.toContain('Discovery answers')
    expect(container.textContent).toMatch(/Question 1 of \d+/)
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe(manualLabel)
  })

  it('preserves answers when recommending all answers fails', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({
      defaultDelayMs: 0,
      recommendAllDelayMs: 0,
    })
    vi.spyOn(discoveryService, 'recommendAllAnswers').mockRejectedValue(new Error('offline'))
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    const manualOption = container.querySelector<HTMLButtonElement>('button[role="radio"]')!
    const manualLabel = manualOption.textContent
    await clickElement(manualOption)
    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi()

    expect(container.textContent).toContain(
      'Could not prepare recommendations. Your answers are unchanged.',
    )
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe(manualLabel)
  })

  it('ignores a stale recommend-all response after a newer manual edit', async () => {
    const projectService = createMockProjectService()
    const created = await seedFintrackProject(projectService)
    const discoveryService = createMockDiscoveryService({
      defaultDelayMs: 0,
      recommendAllDelayMs: 0,
    })
    const original = discoveryService.recommendAllAnswers!.bind(discoveryService)
    let release: (() => Promise<void>) | null = null
    vi.spyOn(discoveryService, 'recommendAllAnswers').mockImplementation(
      (request) =>
        new Promise((resolve, reject) => {
          release = async () => {
            try {
              resolve(await original(request))
            } catch (error) {
              reject(error)
            }
          }
        }),
    )
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    const options = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    )
    const newerChoice = options[options.length - 1]!
    const newerLabel = newerChoice.textContent
    await clickElement(newerChoice)
    expect(release).not.toBeNull()
    await act(async () => {
      await release!()
    })
    await flushUi()

    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe(newerLabel)
    expect(container.textContent).not.toContain('Discovery answers')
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

    await clickButtonContaining(container, 'Other')
    await setInputValue(
      container.querySelector<HTMLTextAreaElement | HTMLInputElement>(
        '[aria-label="Custom answer"]',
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
    expect(container.textContent).toMatch(/Question 2 of \d+/)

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
