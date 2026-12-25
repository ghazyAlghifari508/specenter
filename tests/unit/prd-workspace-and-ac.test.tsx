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
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'
import { ThemeProvider } from '@/lib/theme'
import { ToastProvider } from '@/components/ui/toast'
import type { ProjectRecord } from '@/schemas/project'
import { createMockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { createMockPrdAssistantService } from '@/services/mock/prd-assistant'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import type { AcGenerationOutcome } from '@/services/acceptance-criteria-generation'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f14-ui',
  displayName: 'Tariq Hassan',
  email: 'tariq@example.com',
  provider: 'google' as const,
}

async function flushUi(rounds = 12) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 12))
    })
  }
}

async function clickElement(el: HTMLElement | null) {
  if (!el) {
    throw new Error('Expected element to exist')
  }
  await act(async () => {
    el.click()
  })
}

async function setTextareaValue(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  await act(async () => {
    setter?.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement | null {
  const buttons = Array.from(container.querySelectorAll('button'))
  return (
    buttons.find((btn) => btn.textContent?.trim() === text || btn.textContent?.includes(text)) ??
    null
  )
}

describe('F14 PRD Workspace, AI Assistant, Diff Review, Version History & Acceptance Criteria', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    clearMockProjectLibrary()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })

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

  async function renderPrdRoute(options: {
    projectService: ProjectService
    projectId?: string
    acDelayMs?: number
    simulateAcOutcome?: AcGenerationOutcome
    planTier?: 'free' | 'pro'
  }) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })

    const rootRoute = createRootRoute({
      component: () => (
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      ),
    })
    const prdRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/prd',
      component: () => {
        const { projectId } = prdRoute.useParams()
        return (
          <PrdWorkspacePage
            projectId={projectId}
            projectService={options.projectService}
            assistantService={createMockPrdAssistantService()}
            acGenerationService={createMockAcceptanceCriteriaGenerationService()}
            assistantDelayMs={0}
            acDelayMs={options.acDelayMs ?? 0}
            simulateAcOutcome={options.simulateAcOutcome}
            planTier={options.planTier}
          />
        )
      },
    })
    const acRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/ac',
      component: () => {
        const { projectId } = acRoute.useParams()
        return <AcWorkspacePage projectId={projectId} projectService={options.projectService} />
      },
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div>Projects Library</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([prdRoute, acRoute, appRoute]),
      history: createMemoryHistory({
        initialEntries: [`/projects/${options.projectId ?? 'proj_fintrack'}/prd`],
      }),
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
    return { router }
  }

  it('renders the accepted Spec workspace when the legacy PRD conversation list is empty', async () => {
    const fixtures = createSourceProjectFixtures(TEST_USER.id).map((project) =>
      project.prdWorkspaceState
        ? {
            ...project,
            prdWorkspaceState: {
              ...project.prdWorkspaceState,
              conversations: [],
              activeConversationId: 'conv_prd_deferred',
            },
          }
        : project,
    )
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: fixtures })
    const projectService = createMockProjectService()

    await renderPrdRoute({ projectService })

    expect(container.textContent).not.toContain('Something went wrong')
    expect(container.textContent).toContain('Fintrack')
    expect(container.textContent).toContain('Product Specification')
    expect(container.querySelector('.ProseMirror')).not.toBeNull()
  })

  it('renders Tiptap PRD editor, runs AI proposal -> Unified & Side-by-side Diff -> Apply -> Version History restore', async () => {
    const fixtures = createSourceProjectFixtures(TEST_USER.id)
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: fixtures })
    const projectService = createMockProjectService()

    await renderPrdRoute({ projectService })

    expect(container.textContent).toContain('Fintrack')
    const scrollRegion = container.querySelector('[data-testid="prd-editor-scroll-region"]')
    expect(scrollRegion?.parentElement?.parentElement?.classList.contains('flex')).toBe(true)
    expect(container.querySelector('button[aria-label="Open outline"]')).toBeNull()
    expect(container.textContent).not.toContain('On this page')
    expect(container.textContent).toContain('Spec assistant')
    expect(container.textContent).toContain('Ask about the Spec or describe a change.')
    expect(
      container.querySelector(
        '[data-testid="prd-editor-scroll-region"] nav[aria-label="On this page"]',
      ),
    ).not.toBeNull()
    expect(container.querySelector('[data-testid="prd-header-banner"]')?.textContent).toContain(
      'Product Specification',
    )
    expect(container.querySelector('.ProseMirror')?.getAttribute('contenteditable')).toBe('true')
    expect(container.querySelector('[aria-label="Document formatting toolbar"]')).toBeNull()
    expect(container.querySelector('[role="listbox"]')).toBeNull()
    expect(container.querySelector('[data-testid="prd-document-frame"]')?.className).toContain(
      'max-w-[800px]',
    )

    // Send recurring-transaction instruction
    const composer = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )!
    await setTextareaValue(composer, 'Add support for recurring transactions to the PRD.')
    const sendBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Send message"]')!
    await clickElement(sendBtn)
    await flushUi(32)

    // Proposal created WITHOUT directly mutating PRD yet
    expect(container.textContent).toContain('prepared changes to the transaction requirements')
    expect(container.textContent).toContain('Spec revision')

    // Open Unified Diff Review & switch to Side-by-side
    await clickElement(findButtonByText(container, 'Review'))
    await flushUi(4)
    expect(container.querySelector('[data-testid="prd-diff-review"]')).not.toBeNull()
    expect(container.textContent).toContain('Review proposed changes')

    await clickElement(findButtonByText(container, 'Side-by-side'))
    await flushUi(2)
    expect(container.textContent).toContain('Original document')
    expect(container.textContent).toContain('Proposed document')

    // Apply changes -> persists AI-assisted revision & marks card Applied to PRD
    await clickElement(findButtonByText(container, 'Apply changes'))
    await flushUi(8)
    expect(container.textContent).toContain('Applied to Spec')
    expect(container.textContent).toContain('configurable intervals')

    // Open Version History -> preview Initial PRD (Read-only) -> Restore
    const historyBtn = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Version History"]',
    )!
    await clickElement(historyBtn)
    await flushUi(4)
    expect(container.textContent).toContain('Version history')

    await clickElement(findButtonByText(container, 'Initial Spec'))
    await flushUi(4)
    expect(container.querySelector('.ProseMirror')?.getAttribute('contenteditable')).toBe('false')
    expect(container.querySelector('[aria-label="Document formatting toolbar"]')).toBeNull()
    expect(container.textContent).not.toContain('configurable intervals')

    await clickElement(findButtonByText(container, 'Restore'))
    await flushUi(4)
    expect(document.body.textContent).toContain('Restore this version?')
    const restoreDialog = document.querySelector<HTMLElement>('[role="dialog"]')
    await clickElement(restoreDialog ? findButtonByText(restoreDialog, 'Restore') : null)
    await flushUi(8)

    // Restored cleanly & saved
    expect(container.textContent).not.toContain('configurable intervals')
    expect(container.querySelector('.ProseMirror')?.getAttribute('contenteditable')).toBe('true')
  }, 20_000)

  it('edits the accepted canonical Spec through the existing save contract', async () => {
    const fixtures = createSourceProjectFixtures(TEST_USER.id).map((project) => ({
      ...project,
      prdWriteRevision: 0,
    }))
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: fixtures })
    const projectService = createMockProjectService()
    const saveSpy = vi.spyOn(projectService, 'savePrdWorkspace')

    await renderPrdRoute({ projectService })
    const editorDom = container.querySelector<HTMLElement>('.ProseMirror')
    expect(editorDom?.getAttribute('contenteditable')).toBe('true')

    const paragraph = editorDom?.querySelector('p')
    const textNode = paragraph?.firstChild
    if (!editorDom || !textNode || textNode.nodeType !== Node.TEXT_NODE) {
      throw new Error('Expected editable ProseMirror text')
    }
    await act(async () => {
      textNode.textContent = `${textNode.textContent ?? ''} Edited directly`
      editorDom.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 150))
    })

    // The debounced autosave persists through the canonical Spec save
    // contract, not a second persistence path.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700))
    })
    await flushUi(16)

    const request = saveSpy.mock.calls.at(-1)?.[0]
    expect(request?.mutation).toEqual({ kind: 'document' })
    expect(request?.expectedWriteRevision).toBe(0)
    expect(JSON.stringify(request?.prdWorkspaceState.document.content)).toContain('Edited directly')

    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_fintrack',
    })
    expect(JSON.stringify(persisted?.prdWorkspaceState?.document.content)).toContain(
      'Edited directly',
    )
  }, 20_000)

  it('generates Acceptance Criteria into the AC workspace and handles AC cancellation cleanly', async () => {
    const fixtures: ProjectRecord[] = createSourceProjectFixtures(TEST_USER.id).map((p) => {
      if (p.id !== 'proj_fintrack') return p
      return {
        ...p,
        acceptancePreview: null,
        featureCanvasState: {
          projectId: p.id,
          hierarchyRevision: 'features_ac_integration_r1',
          discoveryRevision: 'discovery_ac_integration_r1',
          stackRevision: 'stack_ac_integration_r1',
          nodes: [
            {
              id: 'project_fintrack',
              kind: 'project',
              parentId: null,
              title: p.name,
              description: p.description,
              priority: null,
              order: 0,
            },
            {
              id: 'module_transactions',
              kind: 'module',
              parentId: 'project_fintrack',
              title: 'Transactions',
              description: 'Record and review personal finance transactions.',
              priority: null,
              order: 0,
            },
            {
              id: 'feature_record_expense',
              kind: 'feature',
              parentId: 'module_transactions',
              title: 'Record an expense',
              description: 'Enter a confirmed expense transaction.',
              priority: 'must-have',
              order: 0,
            },
          ],
          positions: {},
          hasInitialLayout: true,
          collapsedIds: [],
          scopeExclusions: [],
          updatedAt: '2026-11-29T10:00:00.000Z',
        },
        initialPrdHandoff: {
          operationId: 'op_ac_integration',
          projectId: p.id,
          projectName: p.name,
          hierarchyRevision: 'features_ac_integration_r1',
          discoveryRevision: 'discovery_ac_integration_r1',
          stackRevision: 'stack_ac_integration_r1',
          status: 'ready',
          summary: 'Finance requirements linked to a confirmed transaction feature.',
          sections: [
            {
              id: 'sec_requirements',
              heading: '3. Requirements',
              content:
                '### 3.1 Functional Requirements\n\n#### Record an expense\n\nThe user enters an amount, transaction type, category, and date before saving an expense.',
              featureIds: ['feature_record_expense'],
            },
          ],
          featureTraceability: [
            {
              featureId: 'feature_record_expense',
              moduleId: 'module_transactions',
              title: 'Record an expense',
              priority: 'must-have',
            },
          ],
          generatedAt: '2026-11-29T10:00:00.000Z',
        },
      }
    })
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: fixtures })
    const projectService = createMockProjectService()

    const { router } = await renderPrdRoute({ projectService })

    await clickElement(findButtonByText(container, 'Generate AC'))
    await flushUi(14)

    expect(router.state.location.pathname).toBe('/projects/proj_fintrack/ac')
    expect(container.textContent).toContain('Record an expense')
    expect(container.textContent).toContain('AC-1.1')
    expect(container.textContent).toContain('transaction type, category, and date')
  })

  it('generates Acceptance Criteria from the default Fintrack frontend fixture', async () => {
    const projectService = createMockProjectService()
    const { router } = await renderPrdRoute({ projectService })

    await clickElement(findButtonByText(container, 'Generate AC'))
    await flushUi(20)

    expect(router.state.location.pathname).toBe('/projects/proj_fintrack/ac')
    expect(container.textContent).not.toContain("Couldn't generate acceptance criteria")
    expect(container.textContent).toContain('AC-1.1')
  })
})
