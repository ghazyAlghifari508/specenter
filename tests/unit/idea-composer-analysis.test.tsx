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
import { DiscoveryPage } from '@/features/discovery/discovery-page'
import { IdeaComposerPage } from '@/features/discovery/idea-composer-page'
import {
  clearPendingIdeaDraft,
  readPendingIdeaDraft,
  savePendingIdeaDraft,
} from '@/lib/pending-idea'
import type { PlanId } from '@/features/pricing/pricing-content'
import { ThemeProvider } from '@/lib/theme'
import type { AnalyzeIdeaResult, DiscoveryService } from '@/services/discovery'
import { createMockDiscoveryService } from './discovery-test-service'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { ProjectLimitError } from '@/services/project-client'
import { PROJECT_LIMIT_FAILURE_MESSAGE } from '@/schemas/billing'
import { useSessionStore } from '@/stores/session'

// The billing transport is a server boundary; this UI suite renders it with
// the isolated local prototype service (no network, no canonical authority).
vi.mock('@/services/billing-client', async () => {
  const { createMockBillingService } = await import('@/services/mock/billing')
  return { serverBillingService: createMockBillingService({ requireSession: false }) }
})

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f11-01',
  displayName: 'Alex Rivera',
  email: 'alex@example.com',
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

interface MountedApp {
  container: HTMLElement
  router: ReturnType<typeof createComposerTestRouter>
  unmount: () => Promise<void>
}

function createComposerTestRouter({
  initialEntry = '/projects/new',
  projectService,
  discoveryService,
  planTier = 'free',
}: {
  initialEntry?: string
  projectService: ProjectService
  discoveryService: DiscoveryService
  planTier?: PlanId
}) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <Outlet />
      </ThemeProvider>
    ),
  })

  const newProjectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/new',
    component: () => (
      <IdeaComposerPage
        projectService={projectService}
        discoveryService={discoveryService}
        planTier={planTier}
      />
    ),
  })

  const discoveryRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId/discovery',
    component: () => {
      const { projectId } = discoveryRoute.useParams()
      return (
        <DiscoveryPage
          projectId={projectId}
          projectService={projectService}
          discoveryService={discoveryService}
          planTier={planTier}
        />
      )
    },
  })

  const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/app',
    component: () => <div data-testid="app-library">All projects target</div>,
  })

  const billingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/billing',
    component: () => <div data-testid="billing-target">Billing plans</div>,
  })

  const routeTree = rootRoute.addChildren([newProjectRoute, discoveryRoute, appRoute, billingRoute])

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

async function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype = HTMLTextAreaElement.prototype
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
    descriptor?.set?.call(textarea, value)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
    textarea.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function clickButtonByText(container: HTMLElement, text: string) {
  const buttons = Array.from(container.querySelectorAll('button'))
  const match = buttons.find((btn) => btn.textContent?.trim().includes(text))
  if (!match) {
    throw new Error(`Button matching "${text}" not found`)
  }
  await act(async () => {
    match.click()
  })
}

function getComposerTextarea(container: HTMLElement): HTMLTextAreaElement {
  const el = container.querySelector('[data-testid="project-idea-composer"] textarea')
  if (!(el instanceof HTMLTextAreaElement)) {
    throw new Error('Composer textarea not found')
  }
  return el
}

async function clickSubmitButton(container: HTMLElement) {
  const btn = Array.from(container.querySelectorAll('button')).find(
    (b) => b.getAttribute('aria-label') === 'Submit app idea',
  )
  if (!btn) {
    throw new Error('Composer submit button not found')
  }
  await act(async () => {
    btn.click()
  })
}

describe('F11 Idea Composer & Mock Idea Analysis', () => {
  const mounted: MountedApp[] = []

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: createMatchMediaMock(),
    })
    window.localStorage.clear()
    clearPendingIdeaDraft()
    clearMockProjectLibrary()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [] })
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })
  })

  afterEach(async () => {
    while (mounted.length > 0) {
      const next = mounted.pop()
      if (next) {
        await next.unmount()
      }
    }
    vi.restoreAllMocks()
  })

  async function mountComposer(options?: {
    projectService?: ProjectService
    discoveryService?: DiscoveryService
    planTier?: PlanId
  }) {
    const projectService = options?.projectService ?? createMockProjectService()
    const discoveryService =
      options?.discoveryService ?? createMockDiscoveryService({ defaultDelayMs: 0 })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const router = createComposerTestRouter({
      projectService,
      discoveryService,
      planTier: options?.planTier,
    })

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root: Root = createRoot(container)

    await act(async () => {
      await router.load()
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })
    await flushUi()

    const app: MountedApp = {
      container,
      router,
      async unmount() {
        await act(async () => {
          root.unmount()
        })
        container.remove()
      },
    }
    mounted.push(app)
    return { app, projectService }
  }

  it('persists the selected platform through shortcuts, draft handoff, and project creation', async () => {
    savePendingIdeaDraft('A mobile expense tracker for students.', 'mobile')
    const baseDiscovery = createMockDiscoveryService({ defaultDelayMs: 0 })
    const analyzeIdea = vi.fn(baseDiscovery.analyzeIdea)
    const discoveryService: DiscoveryService = { ...baseDiscovery, analyzeIdea }
    const { app, projectService } = await mountComposer({ discoveryService })

    const mobileButton = () =>
      app.container.querySelector<HTMLButtonElement>(
        '[role="radiogroup"][aria-label="Project platform"] button[aria-label="Mobile"]',
      )!
    const webButton = () =>
      app.container.querySelector<HTMLButtonElement>(
        '[role="radiogroup"][aria-label="Project platform"] button[aria-label="Web"]',
      )!

    expect(mobileButton().getAttribute('aria-checked')).toBe('true')

    // Ambiguous shortcut keeps the current selection.
    await clickButtonByText(app.container, 'Appointment booking')
    expect(mobileButton().getAttribute('aria-checked')).toBe('true')

    // Explicit shortcut intent updates the platform with the prompt.
    await clickButtonByText(app.container, 'Photography marketplace')
    expect(webButton().getAttribute('aria-checked')).toBe('true')
    await clickButtonByText(app.container, 'Personal finance app')
    expect(mobileButton().getAttribute('aria-checked')).toBe('true')

    // Manual changes remain possible after selecting a shortcut.
    await act(async () => {
      webButton().click()
    })
    expect(webButton().getAttribute('aria-checked')).toBe('true')
    await clickButtonByText(app.container, 'Photography marketplace')
    expect(webButton().getAttribute('aria-checked')).toBe('true')

    await clickSubmitButton(app.container)
    await flushUi(8)
    expect(analyzeIdea).toHaveBeenCalledWith(expect.objectContaining({ platform: 'web' }))
    const projects = await projectService.listProjects({ ownerId: TEST_USER.id })
    expect(projects).toHaveLength(1)
    expect(projects[0]?.platform).toBe('web')
  })

  it('persists a manual platform selection on /projects/new across reload without a pending idea', async () => {
    const first = await mountComposer()
    const mobileButton = first.app.container.querySelector<HTMLButtonElement>(
      '[role="radiogroup"][aria-label="Project platform"] button[aria-label="Mobile"]',
    )!
    await act(async () => {
      mobileButton.click()
    })
    expect(readPendingIdeaDraft()).toMatchObject({ idea: '', platform: 'mobile' })

    const second = await mountComposer()
    const restoredMobile = second.app.container.querySelector<HTMLButtonElement>(
      '[role="radiogroup"][aria-label="Project platform"] button[aria-label="Mobile"]',
    )!
    expect(restoredMobile.getAttribute('aria-checked')).toBe('true')
    expect(getComposerTextarea(second.app.container).value).toBe('')
  })

  it('supports keyboard navigation on the composer platform selector', async () => {
    const { app } = await mountComposer()
    const web = app.container.querySelector<HTMLButtonElement>(
      '[role="radiogroup"][aria-label="Project platform"] button[aria-label="Web"]',
    )!
    const mobile = app.container.querySelector<HTMLButtonElement>(
      '[role="radiogroup"][aria-label="Project platform"] button[aria-label="Mobile"]',
    )!
    expect(web.tabIndex).toBe(0)
    expect(mobile.tabIndex).toBe(-1)
    await act(async () => {
      web.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })
    expect(mobile.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(mobile)
  })

  it('renders Idea Composer shell, enforces non-empty submission, and populates suggestions without premature project creation', async () => {
    const { app, projectService } = await mountComposer()

    expect(app.container.querySelector('svg[class*="sp-logo"]')).not.toBeNull()
    expect(app.container.textContent).toContain('New project')
    expect(app.container.textContent).toContain('What are you building?')
    const ideaIllustration = app.container.querySelector<SVGSVGElement>(
      '[data-testid="project-idea-illustration"] svg',
    )
    expect(ideaIllustration?.getAttribute('viewBox')).toBe('0 0 180 142')
    expect(
      (ideaIllustration?.compareDocumentPosition(
        app.container.querySelector('#project-idea-heading')!,
      ) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(app.container.querySelector('nav[aria-label="Project planning stages"]')).not.toBeNull()
    expect(app.container.querySelector('main')?.classList.contains('justify-center')).toBe(true)
    expect(app.container.querySelector('[data-testid="composer-perimeter"]')).toBeNull()

    const submitButton = Array.from(app.container.querySelectorAll('button')).find(
      (b) => b.getAttribute('aria-label') === 'Submit app idea',
    ) as HTMLButtonElement
    expect(submitButton.disabled).toBe(true)

    const textarea = getComposerTextarea(app.container)
    await setTextareaValue(textarea, '   \n   ')
    expect(submitButton.disabled).toBe(true)

    // No project created on initial mount or whitespace input
    expect(await projectService.listProjects({ ownerId: TEST_USER.id })).toHaveLength(0)

    // Suggestion pill populates editable text cleanly without auto-submitting
    await clickButtonByText(app.container, 'Personal finance app')
    expect(textarea.value).toContain('track daily spending')
    expect(submitButton.disabled).toBe(false)
    expect(app.router.state.location.pathname).toBe('/projects/new')
    expect(await projectService.listProjects({ ownerId: TEST_USER.id })).toHaveLength(0)
  })

  it('handles direct exit vs Exit Confirmation dialog when unsaved text exists', async () => {
    const { app } = await mountComposer()

    // Untouched empty composer exits directly
    await clickButtonByText(app.container, 'Exit')
    await flushUi()
    expect(app.router.state.location.pathname).toBe('/app')

    // Re-mount with edited text triggers confirmation dialog
    const second = await mountComposer()
    const textarea = getComposerTextarea(second.app.container)
    await setTextareaValue(textarea, 'A collaborative issue tracker for design teams.')
    await clickButtonByText(second.app.container, 'Exit')
    await flushUi()

    expect(document.body.textContent).toContain('Leave this project?')
    expect(document.body.textContent).toContain(
      'Your unsaved project description will be lost if you leave now.',
    )

    // Stay keeps edits intact
    const stayBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Stay',
    ) as HTMLButtonElement
    await act(async () => {
      stayBtn.click()
    })
    await flushUi()
    expect(second.app.router.state.location.pathname).toBe('/projects/new')
    expect(textarea.value).toContain('collaborative issue tracker')

    // Leave without saving exits to /app without creating project
    await clickButtonByText(second.app.container, 'Exit')
    await flushUi()
    const leaveBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Leave without saving',
    ) as HTMLButtonElement
    await act(async () => {
      leaveBtn.click()
    })
    await flushUi()
    expect(second.app.router.state.location.pathname).toBe('/app')
    expect(await second.projectService.listProjects({ ownerId: TEST_USER.id })).toHaveLength(0)
  })

  it('carries over landing idea safely and consumes pending draft only upon project initialization', async () => {
    savePendingIdeaDraft('I want to build a clinic appointment scheduler for dentists.')

    const { app, projectService } = await mountComposer()
    expect(app.container.textContent).toContain('Idea carried over from landing page')
    const textarea = getComposerTextarea(app.container)
    expect(textarea.value).toBe('I want to build a clinic appointment scheduler for dentists.')
    expect(readPendingIdeaDraft()).not.toBeNull()

    await clickSubmitButton(app.container)
    await flushUi()

    expect(app.router.state.location.pathname).toMatch(/^\/projects\/.+\/discovery$/)
    expect(readPendingIdeaDraft()).toBeNull()

    const projects = await projectService.listProjects({ ownerId: TEST_USER.id })
    expect(projects).toHaveLength(1)
    expect(projects[0]!.planningStage).toBe('discovery')
    expect(projects[0]!.isDraft).toBe(true)
  })

  it('ignores a late analysis response after leaving through the project navigation', async () => {
    let resolveDeferred: ((value: AnalyzeIdeaResult) => void) | null = null

    const delayedService: DiscoveryService = {
      analyzeIdea: vi.fn(
        ({ ideaText }) =>
          new Promise<AnalyzeIdeaResult>((resolve) => {
            resolveDeferred = resolve
            void ideaText
          }),
      ),
    }

    const { app, projectService } = await mountComposer({ discoveryService: delayedService })
    const textarea = getComposerTextarea(app.container)
    await setTextareaValue(textarea, 'Build an audio bookmarking tool for podcasts.')

    await clickSubmitButton(app.container)
    await flushUi(2)

    expect(getComposerTextarea(app.container)).not.toBeNull()
    expect(app.container.querySelector('[data-testid="shared-generation-state"]')).toBeNull()

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })

    expect(app.container.textContent).toContain('Analyzing your project')
    expect(
      Array.from(app.container.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Cancel',
      ),
    ).toBe(false)

    await clickButtonByText(app.container, 'Exit')
    await clickButtonByText(document.body, 'Leave without saving')
    await flushUi(2)

    // Even if the deferred request later resolves, UI must remain in composer with no created project
    if (resolveDeferred) {
      await act(async () => {
        resolveDeferred!({
          categoryKey: 'generic',
          inferredName: 'Podmark',
          analysisSummary: 'Late result',
        })
      })
    }
    await flushUi()

    expect(app.router.state.location.pathname).toBe('/app')
    expect(await projectService.listProjects({ ownerId: TEST_USER.id })).toHaveLength(0)
  })

  it('recovers cleanly from analysis failure and retries without creating duplicate drafts', async () => {
    let shouldFail = true
    const controlledDiscovery: DiscoveryService = {
      analyzeIdea: async (req) => {
        if (shouldFail) {
          const base = createMockDiscoveryService({ defaultDelayMs: 0, defaultOutcome: 'failed' })
          return base.analyzeIdea(req)
        }
        return createMockDiscoveryService({ defaultDelayMs: 0 }).analyzeIdea(req)
      },
    }

    const { app, projectService } = await mountComposer({ discoveryService: controlledDiscovery })
    await clickButtonByText(app.container, 'Personal finance app')
    await clickSubmitButton(app.container)
    await flushUi()

    expect(app.container.textContent).toContain("Couldn't generate discovery questions")
    expect(app.container.textContent).toContain('Try again or return to your project idea.')
    expect(await projectService.listProjects({ ownerId: TEST_USER.id })).toHaveLength(0)

    shouldFail = false
    await clickButtonByText(app.container, 'Try again')
    await flushUi()

    expect(app.router.state.location.pathname).toMatch(/^\/projects\/.+\/discovery$/)
    const projects = await projectService.listProjects({ ownerId: TEST_USER.id })
    expect(projects).toHaveLength(1)
    expect(projects[0]!.name).toBe('Fintrack')
  })

  it('shows an actionable project limit state instead of a discovery failure', async () => {
    const baseService = createMockProjectService()
    const projectService: ProjectService = {
      ...baseService,
      async createDraftProject() {
        throw new ProjectLimitError()
      },
    }

    const { app } = await mountComposer({ projectService })
    await clickButtonByText(app.container, 'Personal finance app')
    await clickSubmitButton(app.container)
    await flushUi()

    expect(app.container.textContent).toContain('Project limit reached')
    expect(app.container.textContent).toContain(PROJECT_LIMIT_FAILURE_MESSAGE)
    expect(app.container.textContent).not.toContain("Couldn't generate discovery questions")

    await clickButtonByText(app.container, 'Back to projects')
    await flushUi()
    expect(app.router.state.location.pathname).toBe('/app')
  })

  it('renders Free vs Pro/Max plan-aware Insufficient AI Usage boundary cleanly', async () => {
    const usageErrorService = createMockDiscoveryService({
      defaultDelayMs: 0,
      defaultOutcome: 'insufficient-usage',
    })

    const freeMount = await mountComposer({ discoveryService: usageErrorService, planTier: 'free' })
    await clickButtonByText(freeMount.app.container, 'Personal finance app')
    await clickSubmitButton(freeMount.app.container)
    await flushUi()

    expect(freeMount.app.container.textContent).toContain('Not enough AI usage')
    expect(freeMount.app.container.textContent).toContain(
      'Upgrade your plan to continue with AI. Manual editing remains available.',
    )
    expect(
      Array.from(freeMount.app.container.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('View usage options'),
      ),
    ).toBe(true)

    const proMount = await mountComposer({ discoveryService: usageErrorService, planTier: 'pro' })
    await clickButtonByText(proMount.app.container, 'Personal finance app')
    await clickSubmitButton(proMount.app.container)
    await flushUi()

    expect(proMount.app.container.textContent).toContain(
      'Add extra usage or upgrade your plan to continue with AI. Manual editing remains available.',
    )
  })
})
