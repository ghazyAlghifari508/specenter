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
import { StrictMode, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiscoveryPage } from '@/features/discovery/discovery-page'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import { computeFollowUpSourceFingerprint } from '@/features/discovery/domain/discovery-sequence'
import {
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { ThemeProvider } from '@/lib/theme'
import type {
  DiscoveryService,
  FollowUpQuestionsOperationState,
  GenerateFollowUpQuestionsRequest,
  RecommendAllDiscoveryAnswersRequest,
  RecommendAllDiscoveryAnswersResult,
} from '@/services/discovery'
import { createMockDiscoveryService } from './discovery-test-service'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-r01',
  displayName: 'Samira Chen',
  email: 'samira@example.com',
  provider: 'github' as const,
}

const IDEA_TEXT = 'A personal finance app for university students to track expenses and budgets.'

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
  if (!el) {
    throw new Error('Target element is null')
  }
  await act(async () => {
    el.click()
  })
}

async function clickButtonContaining(container: HTMLElement, text: string) {
  const match = Array.from(container.querySelectorAll('button')).find((button) =>
    button.textContent?.includes(text),
  )
  if (!match) {
    throw new Error(`Button containing "${text}" not found`)
  }
  await clickElement(match)
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeFollowUpQuestion(id: string, prompt: string): DiscoveryQuestion {
  return {
    id,
    code: id,
    sectionTitle: 'Follow-up questions',
    prompt,
    helperText: '',
    type: 'single-choice',
    presentation: 'rows',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [
      { id: `${id.toLowerCase()}-a`, label: 'Option A' },
      { id: `${id.toLowerCase()}-b`, label: 'Option B' },
    ],
  }
}

function baseDraft(overrides: Partial<DiscoveryDraft> = {}): DiscoveryDraft {
  return {
    ideaText: IDEA_TEXT,
    categoryKey: 'finance-fintrack',
    inferredName: 'Fintrack',
    analysisSummary: 'Finance planning.',
    currentQuestionIndex: 0,
    currentSection: 'basics',
    sequenceVersion: 3,
    phase: 'basic',
    viewMode: 'questions',
    questions: [],
    answers: {},
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

function answerFirstOption(question: DiscoveryQuestion): DiscoveryAnswer {
  if (question.type === 'single-choice' || question.type === 'multiple-choice') {
    const option = question.options[0]
    return option
      ? { ...createEmptyAnswer(question.id), selectedIds: [option.id], provenance: 'manual' }
      : {
          ...createEmptyAnswer(question.id),
          otherSelected: true,
          otherText: 'Manual answer',
          provenance: 'manual',
        }
  }
  return { ...createEmptyAnswer(question.id), freeText: 'Manual answer', provenance: 'manual' }
}

function completedBasicAnswers(): Record<string, DiscoveryAnswer> {
  const questions = buildContextualDefaultQuestions({
    ideaText: IDEA_TEXT,
    answers: {},
    platform: 'web',
  })
  return Object.fromEntries(questions.map((question) => [question.id, answerFirstOption(question)]))
}

describe('R01 Discovery two-phase lifecycle', () => {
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

  async function seedProject(projectService: ProjectService, draft: DiscoveryDraft) {
    return projectService.createDraftProject({
      ownerId: TEST_USER.id,
      name: 'Fintrack',
      description: IDEA_TEXT,
      discoveryDraft: draft,
    })
  }

  async function mountDiscovery({
    projectId,
    projectService,
    discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 }),
    strict = false,
  }: {
    projectId: string
    projectService: ProjectService
    discoveryService?: DiscoveryService
    /** Runs effects the way the development app does, mounting them twice. */
    strict?: boolean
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

    const router = createRouter({
      routeTree: rootRoute.addChildren([discoveryRoute, appRoute, techStackRoute]),
      history: createMemoryHistory({ initialEntries: [`/projects/${projectId}/discovery`] }),
    })

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root: Root = createRoot(container)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    await act(async () => {
      await router.load()
      const app = (
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      )
      root.render(strict ? <StrictMode>{app}</StrictMode> : app)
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

  async function answerCurrentWithFirstOption(container: HTMLElement) {
    const radio = container.querySelector<HTMLButtonElement>('button[role="radio"]')
    const checkbox = container.querySelector<HTMLButtonElement>('button[role="checkbox"]')
    await clickElement(radio ?? checkbox)
    const forward = Array.from(container.querySelectorAll('button')).find((button) => {
      const label = button.textContent?.trim() ?? ''
      return label.includes('Next') || label.includes('Review answers')
    })
    await clickElement(forward ?? null)
    await flushUi(6)
  }

  async function completeBasicQuestions(container: HTMLElement) {
    for (let index = 0; index < 6; index += 1) {
      await answerCurrentWithFirstOption(container)
    }
    await flushUi(8)
  }

  it('opens six basic questions with zero provider requests and navigates locally with persistence', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const generateFollowUps = vi.spyOn(discoveryService, 'generateFollowUpQuestions')
    const recommendAnswer = vi.spyOn(discoveryService, 'recommendAnswer')
    const recommendAll = vi.spyOn(discoveryService, 'recommendAllAnswers')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    expect(container.textContent).toContain('Basic questions')
    expect(container.textContent).toContain('Question 1 of 6')
    expect(container.textContent).toContain(
      'Who are you building this for, and what problem do they face?',
    )
    expect(generateFollowUps).not.toHaveBeenCalled()
    expect(recommendAnswer).not.toHaveBeenCalled()
    expect(recommendAll).not.toHaveBeenCalled()

    await answerCurrentWithFirstOption(container)
    expect(container.textContent).toContain('Question 2 of 6')
    expect(container.textContent).toContain('How do your users currently solve this problem?')

    await clickButtonContaining(container, 'Back')
    await flushUi()
    expect(container.textContent).toContain('Question 1 of 6')
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]'),
    ).not.toBeNull()

    await clickButtonContaining(container, 'Next')
    await flushUi()
    expect(container.textContent).toContain('Question 2 of 6')
    expect(generateFollowUps).not.toHaveBeenCalled()

    // Refresh restores the phase, position and saved answer.
    await cleanups.pop()?.()
    const remounted = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })
    expect(remounted.container.textContent).toContain('Question 2 of 6')
    await clickButtonContaining(remounted.container, 'Back')
    await flushUi()
    expect(
      remounted.container.querySelector<HTMLButtonElement>(
        'button[role="radio"][aria-checked="true"]',
      ),
    ).not.toBeNull()
  })

  it('generates one follow-up batch after the final basic answer is saved and keeps the count stable', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const followUps = [
      makeFollowUpQuestion('FQ-recurring', 'How should recurring expenses be handled?'),
      makeFollowUpQuestion('FQ-sharing', 'Should households share a budget?'),
    ]
    const generateFollowUps = vi.fn(async (_request: GenerateFollowUpQuestionsRequest) => followUps)
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await completeBasicQuestions(container)

    expect(generateFollowUps).toHaveBeenCalledTimes(1)
    const request = generateFollowUps.mock.calls[0]?.[0]
    expect(request?.basicQuestions).toHaveLength(6)
    expect(Object.keys(request?.answers ?? {})).toEqual(
      expect.arrayContaining(['BL01', 'BL02', 'BL03', 'BL04', 'BL05', 'BL06']),
    )
    expect(container.textContent).toContain('Follow-up questions')
    expect(container.textContent).toContain('Question 1 of 2')
    expect(container.textContent).toContain('How should recurring expenses be handled?')

    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.phase).toBe('follow-up')
    expect(saved?.discoveryDraft?.questions.map((question) => question.id)).toEqual([
      'FQ-recurring',
      'FQ-sharing',
    ])
    expect(saved?.discoveryDraft?.followUpGeneration ?? null).toBeNull()

    await answerCurrentWithFirstOption(container)
    expect(container.textContent).toContain('Question 2 of 2')
    await clickButtonContaining(container, 'Back')
    await flushUi()
    expect(container.textContent).toContain('Question 1 of 2')
    await clickButtonContaining(container, 'Next')
    await flushUi()
    expect(generateFollowUps).toHaveBeenCalledTimes(1)

    await answerCurrentWithFirstOption(container)
    expect(container.textContent).toContain('Discovery answers')
    expect(generateFollowUps).toHaveBeenCalledTimes(1)
  })

  it('allows zero follow-ups and still advances to review', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const generateFollowUps = vi.fn(async () => [])
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await completeBasicQuestions(container)

    expect(generateFollowUps).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).not.toContain('Follow-up questions')
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.phase).toBe('follow-up')
    expect(saved?.discoveryDraft?.questions).toEqual([])
    expect(saved?.discoveryDraft?.viewMode).toBe('review')
  })

  it('shows the loading component only while follow-up generation is genuinely active', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const pending = deferred<DiscoveryQuestion[]>()
    let activeRequest: GenerateFollowUpQuestionsRequest | null = null
    const generateFollowUps = vi.fn((request: GenerateFollowUpQuestionsRequest) => {
      activeRequest = request
      return pending.promise
    })
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
      strict: true,
    })

    for (let index = 0; index < 5; index += 1) {
      await answerCurrentWithFirstOption(container)
    }
    await answerCurrentWithFirstOption(container)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })
    expect(container.textContent).toContain('Preparing your questions')
    expect(container.querySelector('[data-testid="shared-generation-state"]')).not.toBeNull()

    await act(async () => {
      activeRequest?.onStage?.('generating')
      activeRequest?.onQuestion?.(makeFollowUpQuestion('FQ-one', 'One follow-up question?'))
    })
    expect(container.textContent).toContain('Generating questions · 1 ready')
    expect(
      container
        .querySelector('[data-testid="shared-generation-state"] [role="progressbar"]')
        ?.getAttribute('aria-valuetext'),
    ).toBe('In progress')

    await act(async () => {
      activeRequest?.onStage?.('reviewing')
    })
    expect(container.textContent).toContain('Reviewing your questions')

    await act(async () => {
      pending.resolve([makeFollowUpQuestion('FQ-one', 'One follow-up question?')])
    })
    await flushUi(10)
    expect(container.querySelector('[data-testid="shared-generation-state"]')).toBeNull()
    expect(container.textContent).toContain('Question 1 of 1')
  })

  it('removes the redundant Not decided yet label for an uncertain answer', async () => {
    const projectService = createMockProjectService()
    const question = {
      ...makeFollowUpQuestion('FQ-uncertain', 'Is this approach clear?'),
      allowNotSureYet: true,
    }
    const created = await seedProject(
      projectService,
      baseDraft({
        phase: 'follow-up',
        currentSection: 'details',
        questions: [question],
        answers: completedBasicAnswers(),
      }),
    )
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService: createMockDiscoveryService({ defaultDelayMs: 0 }),
    })

    await clickButtonContaining(container, 'Not sure yet')
    await flushUi()
    const notSure = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Not sure yet'),
    )
    expect(notSure?.getAttribute('aria-checked')).toBe('true')
    expect(container.textContent).not.toContain('Not decided yet')
  })

  it('recovers a saved follow-up batch after refresh with zero additional provider requests', async () => {
    const projectService = createMockProjectService()
    const questions = [
      makeFollowUpQuestion('FQ-one', 'First follow-up?'),
      makeFollowUpQuestion('FQ-two', 'Second follow-up?'),
    ]
    const draft = baseDraft({
      phase: 'follow-up',
      currentSection: 'details',
      currentQuestionIndex: 1,
      questions,
      answers: {
        ...completedBasicAnswers(),
        'FQ-one': {
          ...createEmptyAnswer('FQ-one'),
          selectedIds: ['fq-one-a'],
          provenance: 'manual',
        },
      },
    })
    const created = await seedProject(projectService, draft)
    const generateFollowUps = vi.fn(async () => questions)
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    expect(container.textContent).toContain('Follow-up questions')
    expect(container.textContent).toContain('Question 2 of 2')
    expect(container.textContent).toContain('Second follow-up?')
    expect(generateFollowUps).not.toHaveBeenCalled()

    await clickButtonContaining(container, 'Back')
    await flushUi()
    expect(container.textContent).toContain('Question 1 of 2')
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toContain('Option A')
  })

  it('recovers an existing succeeded follow-up operation on refresh without calling the provider', async () => {
    const projectService = createMockProjectService()
    const answers = completedBasicAnswers()
    const basicQuestions = buildContextualDefaultQuestions({
      ideaText: IDEA_TEXT,
      answers,
      platform: 'web',
    })
    const fingerprint = computeFollowUpSourceFingerprint({
      ideaText: IDEA_TEXT,
      baselineQuestions: basicQuestions,
      answers,
    })
    const operationId = globalThis.crypto.randomUUID()
    const draft = baseDraft({
      currentQuestionIndex: 5,
      answers,
      followUpGeneration: {
        operationId,
        sourceFingerprint: fingerprint,
        startedAt: new Date().toISOString(),
      },
    })
    const created = await seedProject(projectService, draft)
    const recovered = [makeFollowUpQuestion('FQ-recovered', 'Recovered follow-up?')]
    const generateFollowUps = vi.fn(async () => recovered)
    const getStatus = vi.fn(async (): Promise<FollowUpQuestionsOperationState> => ({
      status: 'succeeded',
      questions: recovered,
    }))
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
      getFollowUpQuestionsOperation: getStatus,
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })
    await flushUi(10)

    expect(generateFollowUps).not.toHaveBeenCalled()
    expect(getStatus).toHaveBeenCalledWith(operationId)
    expect(container.textContent).toContain('Follow-up questions')
    expect(container.textContent).toContain('Question 1 of 1')
    expect(container.textContent).toContain('Recovered follow-up?')
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.questions.map((question) => question.id)).toEqual([
      'FQ-recovered',
    ])
    expect(saved?.discoveryDraft?.followUpGeneration ?? null).toBeNull()
  })

  it('recovers from follow-up generation failure with retry and explicit continue-without-follow-ups', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const batch = [makeFollowUpQuestion('FQ-retry', 'Retry follow-up?')]
    let attempt = 0
    const generateFollowUps = vi.fn(async (_request: GenerateFollowUpQuestionsRequest) => {
      attempt += 1
      if (attempt === 1) {
        throw new Error('Provider failed')
      }
      return batch
    })
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
    }
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await completeBasicQuestions(container)

    expect(container.textContent).toContain("Couldn't prepare follow-up questions")
    expect(container.textContent).toContain('Your answers have been saved.')
    expect(container.textContent).toContain('Continue without follow-ups')
    expect(container.textContent).toContain('Try again')
    const savedAfterFailure = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(savedAfterFailure?.discoveryDraft?.answers.BL01).toBeDefined()
    expect(savedAfterFailure?.discoveryDraft?.followUpGeneration?.operationId).toBeDefined()

    await clickButtonContaining(container, 'Try again')
    await flushUi(10)
    expect(generateFollowUps).toHaveBeenCalledTimes(2)
    const firstOperationId = savedAfterFailure?.discoveryDraft?.followUpGeneration?.operationId
    const secondRequest = generateFollowUps.mock.calls[1]?.[0]
    expect(secondRequest?.operationId).not.toBe(firstOperationId)
    expect(container.textContent).toContain('Follow-up questions')
    expect(container.textContent).toContain('Retry follow-up?')
  })

  it('continues without follow-ups, records the explicit decision and completes Discovery', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: vi.fn(async () => {
        throw new Error('Provider failed')
      }),
    }
    const { container, router } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await completeBasicQuestions(container)
    await clickButtonContaining(container, 'Continue without follow-ups')
    await flushUi(10)

    expect(container.textContent).toContain('Discovery answers')
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.followUpDecision).toBe('continued-without-follow-ups')
    expect(saved?.discoveryDraft?.phase).toBe('follow-up')
    expect(saved?.discoveryDraft?.questions).toEqual([])

    await clickButtonContaining(container, 'Continue to tech stack')
    await flushUi(10)
    expect(router.state.location.pathname).toBe(`/projects/${created.id}/tech-stack`)
    const completed = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(completed?.planningStage).toBe('tech-stack')
    expect(completed?.confirmedDiscovery?.followUpDecision).toBe('continued-without-follow-ups')
    expect(completed?.confirmedDiscovery?.items).toHaveLength(6)
  })

  it('recommends one focused answer, preserves manual answers and ignores late responses', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const recommendAnswer = vi.spyOn(discoveryService, 'recommendAnswer')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend for me')
    await flushUi(10)
    expect(recommendAnswer).toHaveBeenCalledTimes(1)
    expect(recommendAnswer.mock.calls[0]?.[0].question.id).toBe('BL01')
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]'),
    ).not.toBeNull()
    expect(container.textContent).toContain('Question 1 of 6')

    // A late recommendation cannot overwrite a newer manual selection.
    const pending = deferred<DiscoveryAnswer>()
    vi.spyOn(discoveryService, 'recommendAnswer').mockImplementation(() => pending.promise)
    await clickButtonContaining(container, 'Recommend for me')
    const radios = Array.from(container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'))
    const newer = radios[radios.length - 1]!
    await clickElement(newer)
    const newerLabel = newer.textContent
    await act(async () => {
      pending.resolve({
        ...createEmptyAnswer('BL01'),
        selectedIds: ['stale-option'],
        provenance: 'recommended',
      })
    })
    await flushUi()
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe(newerLabel)
  })

  it('keeps the current answer when recommendation preparation fails', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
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
    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe(selectedLabel)
  })

  it('recommends all unanswered basic answers in one batch, preserves manual answers, stops at question six, and generates follow-ups only after Next', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const followUps = [makeFollowUpQuestion('FQ-after-batch', 'Follow-up after batch?')]
    const generateFollowUps = vi.fn(async () => followUps)
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
    }
    const recommendAll = vi.spyOn(discoveryService, 'recommendAllAnswers')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    const manual = container.querySelector<HTMLButtonElement>('button[role="radio"]')!
    await clickElement(manual)
    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi(14)

    expect(recommendAll).toHaveBeenCalledTimes(1)
    expect(recommendAll.mock.calls[0]?.[0].phase).toBe('basic')
    // Session 1 must stop at its final question without starting Session 2.
    expect(generateFollowUps).not.toHaveBeenCalled()
    expect(container.textContent).not.toContain('Follow-up questions')
    expect(container.textContent).toContain('Question 6 of 6')
    expect(container.textContent).toContain('Basic questions')
    expect(container.textContent).not.toContain('Preparing all answers...')
    expect(container.querySelector('[data-testid="shared-generation-state"]')).toBeNull()
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.phase).toBe('basic')
    expect(saved?.discoveryDraft?.currentQuestionIndex).toBe(5)
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('manual')
    expect(saved?.discoveryDraft?.answers.BL01?.selectedIds.length).toBe(1)
    expect(saved?.discoveryDraft?.answers.BL02?.provenance).toBe('recommended')
    expect(saved?.discoveryDraft?.answers.BL06?.provenance).toBe('recommended')

    // Only the explicit Next on the final basic question starts follow-ups.
    await clickButtonContaining(container, 'Next')
    await flushUi(10)
    expect(generateFollowUps).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Follow-up questions')
    expect(container.textContent).toContain('Question 1 of 1')
  })

  it('recommends all unanswered follow-up answers in one batch and stops at the final follow-up question', async () => {
    const projectService = createMockProjectService()
    const questions = [
      makeFollowUpQuestion('FQ-one', 'First follow-up?'),
      makeFollowUpQuestion('FQ-two', 'Second follow-up?'),
    ]
    const created = await seedProject(
      projectService,
      baseDraft({
        phase: 'follow-up',
        currentSection: 'details',
        questions,
        answers: completedBasicAnswers(),
      }),
    )
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const recommendAll = vi.spyOn(discoveryService, 'recommendAllAnswers')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi(10)

    expect(recommendAll).toHaveBeenCalledTimes(1)
    expect(recommendAll.mock.calls[0]?.[0].phase).toBe('follow-up')
    // Session 2 applies answers and stops on its final question, waiting for Next.
    expect(container.textContent).toContain('Follow-up questions')
    expect(container.textContent).toContain('Question 2 of 2')
    expect(container.textContent).not.toContain('Discovery answers')
    expect(container.textContent).not.toContain('Preparing all answers...')
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.phase).toBe('follow-up')
    expect(saved?.discoveryDraft?.currentQuestionIndex).toBe(1)
    expect(saved?.discoveryDraft?.viewMode).toBe('questions')
    expect(saved?.discoveryDraft?.answers['FQ-one']?.provenance).toBe('recommended')
    expect(saved?.discoveryDraft?.answers['FQ-two']?.provenance).toBe('recommended')

    await clickButtonContaining(container, 'Review answers')
    await flushUi()
    expect(container.textContent).toContain('Discovery answers')
  })

  it('ignores repeated Recommend all clicks while a batch is in flight', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const baseService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const original = baseService.recommendAllAnswers!.bind(baseService)
    const release = deferred<RecommendAllDiscoveryAnswersResult>()
    const started = deferred<void>()
    const recommendAll = vi.spyOn(baseService, 'recommendAllAnswers').mockImplementation(() => {
      started.resolve()
      return release.promise
    })
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService: baseService,
    })

    const button = Array.from(container.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Recommend all answers'),
    )
    if (!button) throw new Error('Recommend all answers button not found')
    await act(async () => {
      button.click()
      button.click()
    })
    await act(async () => {
      await started.promise
    })
    expect(recommendAll).toHaveBeenCalledTimes(1)
    expect(recommendAll.mock.calls[0]?.[0].phase).toBe('basic')

    const result = await original({
      projectId: created.id,
      ideaText: IDEA_TEXT,
      phase: 'basic',
      questions: buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: {},
        platform: 'web',
      }),
      answers: {},
    })
    await act(async () => {
      release.resolve(result)
    })
    await flushUi(14)
    expect(recommendAll).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Question 6 of 6')
    expect(container.textContent).not.toContain('Preparing all answers...')
  })

  it('preserves every manual basic answer and still ends on the final basic question', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(
      projectService,
      baseDraft({ answers: completedBasicAnswers() }),
    )
    const generateFollowUps = vi.fn(async () => [])
    const discoveryService: DiscoveryService = {
      ...createMockDiscoveryService({ defaultDelayMs: 0 }),
      generateFollowUpQuestions: generateFollowUps,
    }
    const recommendAll = vi.spyOn(discoveryService, 'recommendAllAnswers')
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi(10)

    expect(recommendAll).not.toHaveBeenCalled()
    expect(generateFollowUps).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Question 6 of 6')
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('manual')
    expect(saved?.discoveryDraft?.phase).toBe('basic')
    expect(saved?.discoveryDraft?.currentQuestionIndex).toBe(5)
  })

  it('ignores a stale recommend-all response after a newer manual edit', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const original = discoveryService.recommendAllAnswers!.bind(discoveryService)
    const release = deferred<RecommendAllDiscoveryAnswersResult>()
    const started = deferred<void>()
    vi.spyOn(discoveryService, 'recommendAllAnswers').mockImplementation(() => {
      started.resolve()
      return release.promise
    })
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    await act(async () => {
      await started.promise
    })
    const radios = Array.from(container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'))
    const newer = radios[radios.length - 1]!
    const newerLabel = newer.textContent
    await clickElement(newer)
    const staleResult = await original({
      projectId: created.id,
      ideaText: IDEA_TEXT,
      phase: 'basic',
      questions: buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: {},
        platform: 'web',
      }),
      answers: {},
    })
    await act(async () => {
      release.resolve(staleResult)
    })
    await flushUi(10)

    expect(
      container.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe(newerLabel)
    expect(container.textContent).not.toContain('Discovery answers')
  })

  it('applies streamed recommendations progressively and advances to the final question', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const original = discoveryService.recommendAllAnswers!.bind(discoveryService)
    const gate = deferred<void>()
    const started = deferred<void>()
    vi.spyOn(discoveryService, 'recommendAllAnswers').mockImplementation(async (request) => {
      const result = await original(request)
      request.onStage?.('recommending')
      const first = result.answers.BL01
      if (first) request.onRecommendation?.({ questionId: 'BL01', answer: first })
      started.resolve()
      await gate.promise
      const second = result.answers.BL02
      if (second) request.onRecommendation?.({ questionId: 'BL02', answer: second })
      return result
    })
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    await act(async () => {
      await started.promise
    })
    await flushUi(4)

    expect(container.textContent).toContain('Recommending answers · 1 of 6')
    expect(container.textContent).toContain('Question 2 of 6')
    expect(
      container
        .querySelector('[role="progressbar"][aria-label="Answer recommendation progress"]')
        ?.getAttribute('aria-valuenow'),
    ).toBe('1')

    await act(async () => {
      gate.resolve()
    })
    await flushUi(14)

    expect(container.textContent).toContain('Question 6 of 6')
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.currentQuestionIndex).toBe(5)
    for (const questionId of ['BL01', 'BL02', 'BL03', 'BL04', 'BL05', 'BL06']) {
      expect(saved?.discoveryDraft?.answers[questionId]?.provenance).toBe('recommended')
    }
  })

  it('represents recommendation completion only after persistence succeeds', async () => {
    const baseService = createMockProjectService()
    const created = await seedProject(baseService, baseDraft())
    const saveStarted = deferred<void>()
    const saveGate = deferred<void>()
    let holdSave = false
    const projectService: ProjectService = {
      ...baseService,
      async saveDiscoveryDraft(request) {
        if (holdSave) {
          saveStarted.resolve()
          await saveGate.promise
        }
        return baseService.saveDiscoveryDraft(request)
      },
    }
    holdSave = true
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService: createMockDiscoveryService({ defaultDelayMs: 0 }),
    })

    await clickButtonContaining(container, 'Recommend all answers')
    await act(async () => {
      await saveStarted.promise
    })
    await flushUi(2)

    expect(container.textContent).toContain('Applying recommendations')
    const applyingBar = container.querySelector(
      '[role="progressbar"][aria-label="Answer recommendation progress"]',
    )
    expect(applyingBar?.getAttribute('aria-valuemax')).toBe('7')
    expect(applyingBar?.getAttribute('aria-valuenow')).toBe('6')
    expect(applyingBar?.getAttribute('aria-valuetext')).toBe('Applying recommendations')

    await act(async () => {
      saveGate.resolve()
    })
    await flushUi(14)

    expect(container.textContent).toContain('Recommendations ready')
    const completedBar = container.querySelector(
      '[role="progressbar"][aria-label="Answer recommendation progress"]',
    )
    expect(completedBar?.getAttribute('aria-valuemax')).toBe('7')
    expect(completedBar?.getAttribute('aria-valuenow')).toBe('7')
    expect(completedBar?.getAttribute('aria-valuetext')).toBe('Recommendations applied')
    expect(container.textContent).toContain('Question 6 of 6')

    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('recommended')
  })

  it('keeps successfully applied recommendations after a partial failure and lets retry resolve the rest', async () => {
    const projectService = createMockProjectService()
    const created = await seedProject(projectService, baseDraft())
    const discoveryService = createMockDiscoveryService({ defaultDelayMs: 0 })
    const original = discoveryService.recommendAllAnswers!.bind(discoveryService)
    let attempt = 0
    const recommendAll = vi.fn(async (request: RecommendAllDiscoveryAnswersRequest) => {
      attempt += 1
      if (attempt === 1) {
        const partial = await original(request)
        const first = partial.answers.BL01
        if (first) request.onRecommendation?.({ questionId: 'BL01', answer: first })
        throw new Error('Provider interrupted')
      }
      return original(request)
    })
    vi.spyOn(discoveryService, 'recommendAllAnswers').mockImplementation(recommendAll)
    const { container } = await mountDiscovery({
      projectId: created.id,
      projectService,
      discoveryService,
    })

    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi(12)

    expect(container.textContent).toContain('1 of 6 answers were kept')
    const afterFailure = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(afterFailure?.discoveryDraft?.answers.BL01?.provenance).toBe('recommended')
    expect(afterFailure?.discoveryDraft?.answers.BL02).toBeUndefined()

    await clickButtonContaining(container, 'Recommend all answers')
    await flushUi(14)
    expect(recommendAll).toHaveBeenCalledTimes(2)
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.discoveryDraft?.answers.BL01?.provenance).toBe('recommended')
    expect(saved?.discoveryDraft?.answers.BL02?.provenance).toBe('recommended')
    expect(saved?.discoveryDraft?.answers.BL06?.provenance).toBe('recommended')
    expect(saved?.discoveryDraft?.currentQuestionIndex).toBe(5)
  })

  it('handles save errors, offline interruption, Save & exit persistence and missing projects', async () => {
    const baseService = createMockProjectService()
    const created = await seedProject(baseService, baseDraft())
    let failSave = true
    const controlledService: ProjectService = {
      ...baseService,
      saveDiscoveryDraft: async (request) => {
        if (failSave) {
          throw new Error('Save failed')
        }
        return baseService.saveDiscoveryDraft(request)
      },
    }
    const { container, router } = await mountDiscovery({
      projectId: created.id,
      projectService: controlledService,
    })

    await clickElement(container.querySelector('button[role="radio"]'))
    await clickButtonContaining(container, 'Next')
    await flushUi()

    expect(container.textContent).toContain("Couldn't save your answer. Try again.")

    await act(async () => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
      window.dispatchEvent(new Event('offline'))
    })
    await flushUi(2)
    expect(container.textContent).toContain('Offline')

    failSave = false
    await act(async () => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
      window.dispatchEvent(new Event('online'))
    })
    await clickButtonContaining(container, 'Retry')
    await flushUi(8)
    expect(container.textContent).toContain('Question 2 of 6')

    await clickButtonContaining(container, 'Save & exit')
    await flushUi(8)
    expect(router.state.location.pathname).toBe('/app')
    const saved = await baseService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(saved?.planningStage).toBe('discovery')
    expect(saved?.discoveryDraft?.currentQuestionIndex).toBe(1)

    const missing = await mountDiscovery({
      projectId: 'proj_deleted_999',
      projectService: baseService,
    })
    expect(missing.container.textContent).toContain('Project not found')
  })
})
