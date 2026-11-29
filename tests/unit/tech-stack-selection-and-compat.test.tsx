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
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createMockTechStackService } from '@/services/mock/tech-stack'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f12-sel',
  displayName: 'Marcus Kim',
  email: 'marcus@example.com',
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

async function flushUi(rounds = 3) {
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
  const btn =
    buttons.find((b) => b.textContent?.trim() === matchText) ??
    buttons.find((b) => b.textContent?.includes(matchText))
  if (!btn) {
    throw new Error(`Button "${matchText}" not found`)
  }
  await clickElement(btn)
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

describe('F12 Selection Dialogs, Search, Comparison, Custom Tech & Compatibility', () => {
  const cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: createMatchMediaMock(),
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

  async function mountSeededFintrack() {
    const projectService = createMockProjectService()
    const techStackService = createMockTechStackService({ defaultDelayMs: 0 })

    const confirmed: ConfirmedDiscoveryContext = {
      projectId: 'proj_f12_web',
      projectName: 'Fintrack',
      ideaText:
        'I want to build a personal finance web application where users can track daily expenses.',
      categoryKey: 'finance-fintrack',
      analysisSummary: 'Personal finance app.',
      items: [],
      confirmedAt: '2026-11-29T10:00:00.000Z',
    }

    const baseline = buildRecommendedBaseline({
      projectName: 'Fintrack',
      confirmedDiscovery: confirmed,
      mode: 'complete',
    })
    const initialStackDraft = createDraftFromBaseline({
      projectId: 'proj_f12_web',
      baseline,
    })

    const created = await projectService.createDraftProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_f12_web',
      name: 'Fintrack',
      description: confirmed.ideaText,
      discoveryDraft: {
        ideaText: confirmed.ideaText,
        categoryKey: 'finance-fintrack',
        inferredName: 'Fintrack',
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

    await projectService.completeDiscovery({
      ownerId: TEST_USER.id,
      projectId: created.id,
      draft: created.discoveryDraft!,
      confirmedDiscovery: confirmed,
    })

    await projectService.saveTechStackDraft({
      ownerId: TEST_USER.id,
      projectId: created.id,
      techStackDraft: initialStackDraft,
      planningStage: 'tech-stack',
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
    const featuresRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/features',
      component: () => <div>Features handoff</div>,
    })
    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: () => <div>Discovery</div>,
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div>All projects</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([techStackRoute, featuresRoute, discoveryRoute, appRoute]),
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

    return { container, router, projectService }
  }

  it('respects dialog transaction semantics, comparison selection, search states, details navigation, and conservative reset', async () => {
    const { container } = await mountSeededFintrack()

    // Open Framework dialog -> Cancel leaves Next.js intact
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Framework"]'),
    )
    await flushUi(2)
    expect(document.body.textContent).toContain('Choose a framework')

    // Pending click TanStack Start does not mutate card behind dialog until Apply
    await clickButton(document.body, 'TanStack Start')
    await clickButton(document.body, 'Cancel')
    await flushUi(2)
    expect(container.textContent).not.toContain('1 modified')

    // Re-open Framework -> Compare frameworks -> select TanStack Start -> Apply
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Framework"]'),
    )
    await flushUi(2)
    await clickButton(document.body, 'Compare technologies')
    await flushUi(2)

    expect(document.body.textContent).toContain('Compare frameworks')
    expect(document.body.textContent).toContain('Type-safe file router')
    const selectButtons = Array.from(document.body.querySelectorAll('table tfoot button'))
    // 2nd column is TanStack Start
    await clickElement(selectButtons[1] as HTMLButtonElement)
    await flushUi(2)
    await clickButton(document.body, 'Apply')
    await flushUi()

    expect(container.textContent).toContain('Selected stack (1 modified)')
    expect(container.textContent).toContain('TanStack Start')

    // Open Database -> Search "redis" empty state -> clear -> Search "post" -> View details PostgreSQL -> Select MySQL via comparison
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Database"]'),
    )
    await flushUi(2)
    const dbSearch = document.body.querySelector('#search-database-input') as HTMLInputElement
    await setInputValue(dbSearch, 'redis')
    expect(document.body.textContent).toContain('No matching technologies')

    await clickElement(document.body.querySelector('button[aria-label="Clear search"]'))
    await setInputValue(dbSearch, 'post')
    expect(document.body.textContent).toContain('PostgreSQL')
    expect(document.body.textContent).not.toContain('MySQL')

    await clickElement(document.body.querySelector('button[aria-label="Clear search"]'))
    const viewDetailsBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'View details',
    ) as HTMLButtonElement
    await clickElement(viewDetailsBtn)
    await flushUi(2)
    expect(document.body.textContent).toContain('Technology details')
    await clickButton(document.body, 'Back to alternatives')
    await flushUi(2)

    await clickButton(document.body, 'MySQL')
    await clickButton(document.body, 'Apply')
    await flushUi()

    expect(container.textContent).toContain('Selected stack (2 modified)')
    expect(container.textContent).toContain('Technology choices have changed.')

    // Add custom category & custom technology, then verify conservative Reset preserves it while restoring framework & DB
    await clickButton(container, 'Add technology')
    await flushUi(2)
    await clickButton(document.body, 'Custom category')
    await setInputValue(
      document.body.querySelector('#custom-category-name') as HTMLInputElement,
      'Analytics',
    )
    await clickButton(document.body, 'Add category')
    await flushUi()

    // Cancel selector leaving Analytics unselected cleanly
    await clickButton(document.body, 'Cancel')
    await flushUi()

    // Reset to recommended restores Next.js + PostgreSQL, clears 2 modified, keeps Analytics category
    await clickButton(container, 'Reset to recommended')
    await flushUi()

    expect(container.textContent).toContain('AI recommended stack')
    expect(container.textContent).not.toContain('modified')
    expect(container.textContent).toContain('Analytics')
  }, 15_000)

  it('detects Vue.js + Next.js compatibility conflict, applies Keep Vue.js resolution cleanly, and leaves custom technologies unverified', async () => {
    const { container } = await mountSeededFintrack()

    // Change Frontend from React -> Vue.js while Framework stays Next.js
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Frontend"]'),
    )
    await flushUi(2)
    await clickButton(document.body, 'Vue.js')
    await clickButton(document.body, 'Apply')
    await flushUi()

    expect(container.textContent).toContain('Technology choices have changed.')
    await clickButton(container, 'Check compatibility')
    await flushUi()

    expect(container.textContent).toContain('Compatibility issue')
    expect(container.textContent).toContain(
      'Vue.js and Next.js belong to different frontend ecosystems.',
    )

    // Review choices -> Apply "Keep Vue.js" (replaces Next.js with Nuxt)
    await clickButton(container, 'Review choices')
    await flushUi(2)
    expect(document.body.textContent).toContain('Resolve technology choices')
    await clickButton(document.body, 'Keep Vue.js')
    await clickButton(document.body, 'Apply')
    await flushUi()

    expect(container.textContent).toContain('Nuxt')
    expect(container.textContent).toContain('No known compatibility conflicts.')

    // Add custom technology TimescaleDB -> Compatibility not verified
    await clickElement(
      container.querySelector('button[aria-label="Change technology for Database"]'),
    )
    await flushUi(2)
    await clickButton(document.body, '+ Add custom technology')
    await flushUi(2)
    await setInputValue(
      document.body.querySelector('#custom-tech-name') as HTMLInputElement,
      'TimescaleDB',
    )
    await setInputValue(
      document.body.querySelector('#custom-tech-context') as HTMLTextAreaElement,
      'Time-series extension for historical spending queries',
    )
    await clickButton(document.body, 'Add')
    await flushUi(2)
    await clickButton(document.body, 'Apply')
    await flushUi()

    await clickButton(container, 'Check compatibility')
    await flushUi()

    expect(container.textContent).toContain('Custom')
    expect(container.textContent).toContain('TimescaleDB')
    expect(container.textContent).toContain('Compatibility not verified')
    expect(container.textContent).toContain(
      'Compatibility information is unavailable for the custom technology you added.',
    )
  })
})
