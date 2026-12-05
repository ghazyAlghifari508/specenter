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
import { AcWorkspacePage } from '@/features/ac/ac-workspace'
import { ThemeProvider } from '@/lib/theme'
import type { ProjectRecord } from '@/schemas/project'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import { createMockAcAssistantService } from '@/services/mock/ac-assistant'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f15-ui',
  displayName: 'Tariq Hassan',
  email: 'tariq@example.com',
  provider: 'google' as const,
}

const GENERATION: AcceptanceCriteriaGenerationResult = {
  operationId: 'op_ac_ui',
  projectId: 'proj_fintrack',
  projectName: 'Fintrack',
  sourcePrdRevision: 'rev_prd_ui',
  sourceMeaningfulPrdRevision: 'rev_meaningful_ui',
  sourceFeatureRevision: 'rev_features_ui',
  criteria: [
    {
      id: 'AC-001',
      featureId: null,
      moduleTitle: 'Transactions',
      sourceRequirementIds: ['sec_4_2'],
      title: 'Record a valid expense',
      givenText: 'The user is signed in.',
      whenText: 'A valid expense is submitted.',
      thenText: 'The transaction is saved.',
      additionalConditions: [],
      scenarioType: null,
    },
  ],
  generatedAt: '2026-11-29T10:00:00.000Z',
}

async function flushUi(rounds = 12) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 12))
    })
  }
}

async function clickButton(container: HTMLElement, text: string) {
  const button = Array.from(container.querySelectorAll('button')).find((item) =>
    item.textContent?.includes(text),
  )
  if (!button) {
    throw new Error(`Expected button containing "${text}"`)
  }
  await act(async () => {
    button.click()
  })
  await flushUi(4)
}

function findButton(container: HTMLElement, text: string): HTMLButtonElement | null {
  return (
    Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes(text),
    ) ?? null
  )
}

describe('F15 AC workspace UI', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    clearMockProjectLibrary()
    useMockSessionStore.getState().signInMock(TEST_USER, { onboardingStatus: 'completed' })

    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      })
    }
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    }

    const [fixture] = createSourceProjectFixtures(TEST_USER.id)
    const project: ProjectRecord = {
      ...fixture!,
      acceptanceCriteriaGenerationResult: GENERATION,
      downstreamArtifactStatus: {
        acNeedsReview: false,
        tasksNeedsReview: false,
        affectedRequirementIds: [],
      },
    }
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [project] })

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
    clearMockProjectLibrary()
  })

  async function renderWorkspace() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const rootRoute = createRootRoute({ component: () => <Outlet /> })
    const acRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/ac',
      component: () => {
        const { projectId } = acRoute.useParams()
        return (
          <AcWorkspacePage
            projectId={projectId}
            projectService={createMockProjectService()}
            assistantService={createMockAcAssistantService()}
            assistantDelayMs={0}
          />
        )
      },
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div>Projects Library</div>,
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([acRoute, appRoute]),
      history: createMemoryHistory({ initialEntries: ['/projects/proj_fintrack/ac'] }),
    })

    await act(async () => {
      root.render(
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        </ThemeProvider>,
      )
    })
    await flushUi(14)
  }

  it('renders seeded Given/When/Then criteria and traceability reference', async () => {
    await renderWorkspace()

    expect(container.textContent).toContain('Acceptance Criteria — Fintrack')
    expect(container.textContent).toContain('AC-1.1')
    expect(container.textContent).toContain('Record a valid expense')
    expect(container.textContent).toContain('The user is signed in.')
    expect(container.textContent).toContain('sec_4_2')
    expect(container.textContent).toContain('source needs review')
  })

  it('keeps criteria read-only and applies an AI proposal without a coverage review feature', async () => {
    await renderWorkspace()

    expect(findButton(container, 'Add criterion')).toBeNull()
    expect(container.querySelector('[data-testid="criterion-editor"]')).toBeNull()
    expect(container.querySelector('[aria-label="Actions for AC-001"]')).toBeNull()
    expect(container.querySelector('[data-testid="ac-assistant-panel"]')).not.toBeNull()

    await clickButton(container, 'Add validation scenarios')
    await flushUi()
    await clickButton(container, 'Review changes')
    expect(container.querySelector('[data-testid="ac-diff-review"]')).not.toBeNull()
    await clickButton(container, 'Apply changes')
    await flushUi()

    expect(container.textContent).toContain('Record a valid expense')
    expect(container.textContent).not.toContain('Review proposed changes')

    expect(findButton(container, 'Review coverage')).toBeNull()
    expect(document.body.textContent).not.toContain('Requirement coverage')
  })
})
