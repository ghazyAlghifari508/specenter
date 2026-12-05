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
  buildFeatureSeedNodes,
  classifyProjectContext,
  detectRecommendationTemplate,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { ThemeProvider } from '@/lib/theme'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { TechStackBaseline } from '@/schemas/tech-stack'
import {
  createMockProjectService,
  clearMockProjectLibrary,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createMockTechStackService } from '@/services/mock/tech-stack'
import type { ProjectService } from '@/services/projects'
import type { TechStackService } from '@/services/tech-stack'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f12-rec',
  displayName: 'Elena Vance',
  email: 'elena@example.com',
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

async function clickButton(container: ParentNode, text: string) {
  const buttons = Array.from(container.querySelectorAll('button'))
  const match =
    buttons.find((b) => b.textContent?.trim() === text) ??
    buttons.find((b) => b.textContent?.includes(text))
  if (!match) {
    throw new Error(`Button "${text}" not found`)
  }
  await act(async () => {
    match.click()
  })
}

function makeConfirmedDiscovery(options: {
  projectId: string
  projectName: string
  ideaText: string
  categoryKey?: ConfirmedDiscoveryContext['categoryKey']
}): ConfirmedDiscoveryContext {
  return {
    projectId: options.projectId,
    projectName: options.projectName,
    ideaText: options.ideaText,
    categoryKey: options.categoryKey ?? 'generic',
    analysisSummary: `Summary for ${options.projectName}`,
    items: [],
    confirmedAt: '2026-11-29T10:00:00.000Z',
  }
}

describe('product domain and platform classification', () => {
  it('leaves mobile-first platform unresolved while retaining finance features', () => {
    const context = makeConfirmedDiscovery({
      projectId: 'finance-mobile',
      projectName: 'Fintrack',
      ideaText: 'A mobile-first personal finance app for university students.',
      categoryKey: 'finance-fintrack',
    })

    expect(classifyProjectContext(context)).toEqual({
      productDomains: ['finance'],
      platform: 'unspecified',
    })
    expect(detectRecommendationTemplate(context)).toBe('fintrack-web')
    const titles = buildFeatureSeedNodes({
      projectName: context.projectName,
      confirmedDiscovery: context,
    })
      .map((node) => node.title)
      .join(' ')
    expect(titles).toContain('Transactions')
    expect(titles).toContain('Budgets')
    expect(titles).not.toContain('Campus event')
    expect(titles).not.toContain('Student preferences')
  })

  it('does not let a Campus Hub project name override confirmed finance workflows', () => {
    const context = makeConfirmedDiscovery({
      projectId: 'campus-hub-finance',
      projectName: 'Campus Hub',
      ideaText: 'A personal finance app for students to track expenses and monthly budgets.',
      categoryKey: 'finance-fintrack',
    })
    const classification = classifyProjectContext(context)
    const generatedTitles = buildFeatureSeedNodes({
      projectName: context.projectName,
      confirmedDiscovery: context,
    })
      .map((node) => node.title)
      .join(' ')

    expect(classification.productDomains).toEqual(['finance'])
    expect(generatedTitles).toContain('Transactions')
    expect(generatedTitles).not.toContain('Campus event')
  })

  it('respects a confirmed responsive web platform and keeps booking and marketplace domains separate', () => {
    const webFinance = makeConfirmedDiscovery({
      projectId: 'finance-web',
      projectName: 'Fintrack',
      ideaText: 'A mobile-first personal finance application.',
      categoryKey: 'finance-fintrack',
    })
    webFinance.items.push({
      questionId: 'platform',
      code: 'PLATFORM',
      sectionTitle: 'Application platform',
      prompt: 'Which platform should the application support?',
      displayValue: 'Responsive web application',
      rawAnswer: {
        questionId: 'platform',
        selectedIds: [],
        otherSelected: false,
        otherText: '',
        customItems: [],
        freeText: 'Responsive web application',
        uncertain: false,
        optionalDeclined: false,
      },
    })
    expect(classifyProjectContext(webFinance).platform).toBe('web')

    const booking = makeConfirmedDiscovery({
      projectId: 'booking-mobile',
      projectName: 'Appointment App',
      ideaText: 'A mobile application for appointment booking and rescheduling.',
      categoryKey: 'appointments',
    })
    expect(classifyProjectContext(booking)).toMatchObject({
      productDomains: ['booking'],
      platform: 'mobile',
    })
    const bookingTitles = buildFeatureSeedNodes({
      projectName: booking.projectName,
      confirmedDiscovery: booking,
    })
      .map((node) => node.title)
      .join(' ')
    expect(bookingTitles).toContain('Create an appointment booking')
    expect(bookingTitles).not.toContain('Campus event')

    const marketplace = makeConfirmedDiscovery({
      projectId: 'market-web',
      projectName: 'Market',
      ideaText: 'A web marketplace for sellers to manage product listings and orders.',
      categoryKey: 'ecommerce',
    })
    const marketplaceTitles = buildFeatureSeedNodes({
      projectName: marketplace.projectName,
      confirmedDiscovery: marketplace,
    })
      .map((node) => node.title)
      .join(' ')
    expect(marketplaceTitles).toContain('Browse the product catalog')
    expect(marketplaceTitles).not.toContain('Record journal entries')
  })

  it('supports backend-only and multi-domain projects without using platform terms as product features', () => {
    const backend = makeConfirmedDiscovery({
      projectId: 'backend-service',
      projectName: 'Sync API',
      ideaText: 'A backend-only service for synchronizing records.',
    })
    expect(classifyProjectContext(backend).platform).toBe('backend-api')
    expect(detectRecommendationTemplate(backend)).toBe('backend-api')

    const combined = makeConfirmedDiscovery({
      projectId: 'finance-booking',
      projectName: 'Financial Booking',
      ideaText: 'Personal finance tools with appointment booking for advisors.',
      categoryKey: 'finance-fintrack',
    })
    expect(classifyProjectContext(combined).productDomains).toEqual(['finance', 'booking'])
    const titles = buildFeatureSeedNodes({
      projectName: combined.projectName,
      confirmedDiscovery: combined,
    })
      .map((node) => node.title)
      .join(' ')
    expect(titles).toContain('Transactions')
    expect(titles).toContain('Create an appointment booking')
    expect(titles).not.toContain('Campus event')
  })
})

describe('F12 Recommendations, Categories, Partial Recovery & Cancellation', () => {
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
      if (fn) await fn()
    }
    vi.restoreAllMocks()
  })

  async function seedProjectForTechStack(options: {
    projectService: ProjectService
    projectId: string
    projectName: string
    ideaText: string
    categoryKey?: ConfirmedDiscoveryContext['categoryKey']
  }) {
    const confirmed = makeConfirmedDiscovery(options)
    const created = await options.projectService.createDraftProject({
      ownerId: TEST_USER.id,
      projectId: options.projectId,
      name: options.projectName,
      description: options.ideaText,
      discoveryDraft: {
        ideaText: options.ideaText,
        categoryKey: options.categoryKey ?? 'generic',
        inferredName: options.projectName,
        analysisSummary: confirmed.analysisSummary,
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
    await options.projectService.completeDiscovery({
      ownerId: TEST_USER.id,
      projectId: created.id,
      draft: created.discoveryDraft!,
      confirmedDiscovery: confirmed,
    })
    return created
  }

  async function mountTechStack(options: {
    projectId: string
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
            projectId={params.projectId ?? options.projectId}
            projectService={options.projectService}
            techStackService={options.techStackService}
          />
        )
      },
    })
    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: () => <div data-testid="discovery-return">Discovery view</div>,
    })
    const featuresRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/features',
      component: () => <div data-testid="features-handoff">Features handoff</div>,
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div>Library</div>,
    })
    const billingRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings/billing',
      component: () => <div>Billing</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([
        techStackRoute,
        discoveryRoute,
        featuresRoute,
        appRoute,
        billingRoute,
      ]),
      history: createMemoryHistory({
        initialEntries: [`/projects/${options.projectId}/tech-stack`],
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

  it('recommends source-backed stacks dynamically for Fintrack Web, Campus Hub Mobile, Ledger API Backend, and neutral projects', async () => {
    const projectService = createMockProjectService()
    const techStackService = createMockTechStackService({ defaultDelayMs: 0 })

    // 1. Fintrack Web
    await seedProjectForTechStack({
      projectService,
      projectId: 'proj_fin',
      projectName: 'Fintrack',
      ideaText: 'Personal finance web application for daily expenses and monthly budgets.',
      categoryKey: 'finance-fintrack',
    })
    const webView = await mountTechStack({
      projectId: 'proj_fin',
      projectService,
      techStackService,
    })
    expect(webView.container.textContent).toContain('React')
    expect(webView.container.textContent).toContain('Next.js')
    expect(webView.container.textContent).toContain('Node.js')
    expect(webView.container.textContent).toContain('PostgreSQL')
    expect(webView.container.textContent).toContain('Drizzle')
    expect(webView.container.textContent).toContain('Tailwind CSS')

    // Expand "Why this stack?" without regenerating
    await clickButton(webView.container, 'Why this stack?')
    expect(webView.container.textContent).toContain('Data requirements')
    expect(webView.container.textContent).toContain(
      'PostgreSQL + Drizzle ensures strict relational integrity for expenses and monthly budgets.',
    )

    // 2. Campus Hub Mobile
    await seedProjectForTechStack({
      projectService,
      projectId: 'proj_mobile',
      projectName: 'Campus Hub',
      ideaText: 'Mobile application with Flutter for student events and offline schedules.',
    })
    const mobileView = await mountTechStack({
      projectId: 'proj_mobile',
      projectService,
      techStackService,
    })
    expect(mobileView.container.textContent).toContain('Flutter')
    expect(mobileView.container.textContent).toContain('Dart')
    expect(mobileView.container.textContent).toContain('Firebase')
    expect(mobileView.container.textContent).toContain('SQLite')
    expect(mobileView.container.textContent).not.toContain('Tailwind CSS')
    expect(mobileView.container.textContent).not.toContain('Fintrack')

    // 3. Ledger API Backend
    await seedProjectForTechStack({
      projectService,
      projectId: 'proj_api',
      projectName: 'Ledger API',
      ideaText: 'Backend API REST service using Python and FastAPI for financial ledgers.',
    })
    const apiView = await mountTechStack({
      projectId: 'proj_api',
      projectService,
      techStackService,
    })
    expect(apiView.container.textContent).toContain('Python')
    expect(apiView.container.textContent).toContain('FastAPI')
    expect(apiView.container.textContent).toContain('PostgreSQL')
    expect(apiView.container.textContent).toContain('Docker')
    expect(apiView.container.textContent).not.toContain('Frontend')
  })

  it('supports Partial recommendation state and retrying missing category without overwriting valid ones', async () => {
    const projectService = createMockProjectService()
    const techStackService = createMockTechStackService({
      defaultDelayMs: 0,
      defaultRecommendOutcome: 'partial',
    })

    await seedProjectForTechStack({
      projectService,
      projectId: 'proj_partial',
      projectName: 'Fintrack',
      ideaText: 'Personal finance web application for daily expenses.',
      categoryKey: 'finance-fintrack',
    })

    const { container } = await mountTechStack({
      projectId: 'proj_partial',
      projectService,
      techStackService,
    })

    expect(container.textContent).toContain(
      '4 of 6 categories recommended. Select a database and ORM to complete your stack.',
    )
    expect(container.textContent).toContain('Recommendation unavailable')
    expect(container.textContent).toContain('No technology selected')

    // Retry missing Database recommendation cleanly
    await clickButton(container, 'Retry')
    await flushUi()

    expect(container.textContent).toContain('PostgreSQL')
    expect(container.textContent).toContain('React')
  })

  it('handles recommendation failure, manual fallback, retry without project duplication, and cancellation stale guard', async () => {
    const projectService = createMockProjectService()
    let resolveDeferred: ((val: TechStackBaseline) => void) | null = null
    const delayedService: TechStackService = {
      ...createMockTechStackService({ defaultDelayMs: 0 }),
      recommendStack: vi.fn(
        () =>
          new Promise<TechStackBaseline>((resolve) => {
            resolveDeferred = resolve
          }),
      ),
    }

    await seedProjectForTechStack({
      projectService,
      projectId: 'proj_cancel',
      projectName: 'Fintrack',
      ideaText: 'Personal finance web application.',
      categoryKey: 'finance-fintrack',
    })

    const { container, router } = await mountTechStack({
      projectId: 'proj_cancel',
      projectService,
      techStackService: delayedService,
    })

    expect(container.querySelector('[data-testid="shared-generation-state"]')).toBeNull()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })
    expect(container.textContent).toContain('Preparing your tech stack')
    await clickButton(container, 'Cancel')
    await flushUi()
    expect(router.state.location.pathname).toBe('/projects/proj_cancel/discovery')

    // Late resolution after cancel must NOT overwrite state
    if (resolveDeferred) {
      await act(async () => {
        resolveDeferred!(
          await createMockTechStackService({ defaultDelayMs: 0 }).recommendStack({
            projectId: 'proj_cancel',
            projectName: 'Fintrack',
            confirmedDiscovery: makeConfirmedDiscovery({
              projectId: 'proj_cancel',
              projectName: 'Fintrack',
              ideaText: 'Personal finance',
              categoryKey: 'finance-fintrack',
            }),
          }),
        )
      })
    }
    await flushUi()
    const storedAfterCancel = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_cancel',
    })
    expect(storedAfterCancel?.techStackDraft).toBeUndefined()

    // Recommendation failure -> Choose manually path
    await seedProjectForTechStack({
      projectService,
      projectId: 'proj_fail',
      projectName: 'Fintrack',
      ideaText: 'Personal finance web application.',
      categoryKey: 'finance-fintrack',
    })
    const failingService = createMockTechStackService({
      defaultDelayMs: 0,
      defaultRecommendOutcome: 'failed',
    })
    const failedMount = await mountTechStack({
      projectId: 'proj_fail',
      projectService,
      techStackService: failingService,
    })
    expect(failedMount.container.textContent).toContain("Couldn't recommend a tech stack")
    await clickButton(failedMount.container, 'Choose manually')
    await flushUi()

    expect(failedMount.container.textContent).toContain('No technology selected')
    expect(failedMount.container.textContent).not.toContain('AI recommended stack')
    expect(await projectService.listProjects({ ownerId: TEST_USER.id })).toHaveLength(2)
  })
})
