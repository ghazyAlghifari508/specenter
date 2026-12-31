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
import { StrictMode, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AcWorkspacePage } from '@/features/ac/ac-workspace'
import { DesignWorkspacePage } from '@/features/design/design-workspace'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { UpstreamContextChangedBanner } from '@/features/prd/components/prd-recovery-states'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'
import { ProjectAssistantPanel } from '@/features/project-assistant/components/project-assistant-panel'
import {
  ProjectAssistantProvider,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { ToastProvider } from '@/components/ui/toast'
import { ThemeProvider } from '@/lib/theme'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import type { WorkspaceSuggestionService } from '@/services/workspace-suggestions'
import type { ProjectRecord } from '@/schemas/project'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { createMockAcAssistantService } from '@/services/mock/ac-assistant'
import type { AcAssistantService } from '@/services/ac-assistant'
import { mockDesignAssistantService } from '@/services/mock/design-assistant'
import { mockPrdAssistantService } from '@/services/mock/prd-assistant'
import { mockTaskAssistantService } from '@/services/mock/task-assistant'
import { createMockTaskGenerationService } from '@/services/mock/task-generation'
import {
  AcGenerationError,
  type AcceptanceCriteriaGenerationService,
} from '@/services/acceptance-criteria-generation'
import { DesignGenerationError, type DesignGenerationService } from '@/services/design-generation'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { useSessionStore } from '@/stores/session'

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

const suggestionService: WorkspaceSuggestionService = {
  suggest: async () => [
    {
      label: 'Handle zero amounts',
      prompt: 'Define how an expense with an invalid amount of zero is rejected and explained.',
      icon: 'edit',
    },
  ],
}

async function flushUi(rounds = 12) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 12))
    })
  }
}

async function clickButton(container: HTMLElement, text: string) {
  const buttons = Array.from(container.querySelectorAll('button'))
  const button =
    buttons.find((item) => item.textContent?.trim() === text) ??
    buttons.find((item) => item.textContent?.includes(text))
  if (!button) {
    throw new Error(`Expected button containing "${text}"`)
  }
  await act(async () => {
    button.click()
  })
  await flushUi(4)
}

async function setTextareaValue(element: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  await act(async () => {
    setter?.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function findButton(container: HTMLElement, text: string): HTMLButtonElement | null {
  return (
    Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes(text),
    ) ?? null
  )
}

/** How often something that only reads the assistant was drawn again. */
let assistantReaderRenders = 0

/** What the failure notices of the project route read. */
function AssistantVisibility() {
  const { assistantVisible } = useProjectAssistant()
  assistantReaderRenders += 1
  return <output data-assistant-visible={assistantVisible} />
}

describe('F15 AC workspace UI', () => {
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

    const [fixture] = createSourceProjectFixtures(TEST_USER.id)
    let project: ProjectRecord = {
      ...fixture!,
      acceptanceCriteriaGenerationResult: GENERATION,
      downstreamArtifactStatus: {
        acNeedsReview: false,
        tasksNeedsReview: false,
        affectedRequirementIds: [],
      },
    }
    const prdSeed = initializePrdWorkspaceFromProject(project)
    if (prdSeed.ok) project = { ...project, prdWorkspaceState: prdSeed.state }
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

  async function renderWorkspace(
    services: {
      acGenerationService?: AcceptanceCriteriaGenerationService
      designGenerationService?: DesignGenerationService
    } = {},
    path = '/projects/proj_fintrack/ac',
    acProviderService: AcAssistantService = createMockAcAssistantService(),
  ) {
    const projectService = createMockProjectService()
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
    const projectRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId',
      component: () => {
        const { projectId } = projectRoute.useParams()
        return (
          <ProjectAssistantProvider
            key={projectId}
            projectId={projectId}
            projectService={projectService}
            services={{
              suggestions: suggestionService,
              prd: mockPrdAssistantService,
              ac: acProviderService,
              design: mockDesignAssistantService,
              tasks: mockTaskAssistantService,
            }}
          >
            <AssistantVisibility />
            <Outlet />
          </ProjectAssistantProvider>
        )
      },
    })
    const acRoute = createRoute({
      getParentRoute: () => projectRoute,
      path: 'ac',
      component: () => {
        const { projectId } = acRoute.useParams()
        return (
          <AcWorkspacePage
            projectId={projectId}
            projectService={projectService}
            assistantService={createMockAcAssistantService()}
            assistantDelayMs={0}
            {...services}
          />
        )
      },
    })
    const prdRoute = createRoute({
      getParentRoute: () => projectRoute,
      path: 'prd',
      component: () => {
        const { projectId } = prdRoute.useParams()
        return (
          <PrdWorkspacePage
            projectId={projectId}
            projectService={projectService}
            assistantDelayMs={0}
            {...services}
          />
        )
      },
    })
    const designRoute = createRoute({
      getParentRoute: () => projectRoute,
      path: 'design',
      component: () => {
        const { projectId } = designRoute.useParams()
        return (
          <DesignWorkspacePage
            projectId={projectId}
            projectService={projectService}
            {...services}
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
      routeTree: rootRoute.addChildren([
        projectRoute.addChildren([acRoute, prdRoute, designRoute]),
        appRoute,
      ]),
      history: createMemoryHistory({ initialEntries: [path] }),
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
    return Object.assign(projectService, { location: () => router.state.location.pathname })
  }

  it('asks for suggestions for the open workspace only', async () => {
    const suggest = vi.spyOn(suggestionService, 'suggest')

    await renderWorkspace()
    await flushUi()

    expect(suggest.mock.calls.map(([input]) => input.target)).toEqual(['ac'])
    suggest.mockRestore()
  })

  it('opens a failed Design draft from the header instead of generating it again', async () => {
    const generateDesign = vi.fn(async (): Promise<never> => {
      throw new DesignGenerationError('failed', 'The design could not be generated.')
    })
    const { location } = await renderWorkspace({ designGenerationService: { generateDesign } })

    await clickButton(container, 'Generate Design')
    await flushUi(30)
    expect(location()).toBe('/projects/proj_fintrack/design')
    expect(generateDesign).toHaveBeenCalledTimes(1)
    // A UI project cannot be planned before its Design is saved.
    expect(findButton(container, 'Generate build plan')).toBeNull()

    await clickButton(container, 'Acceptance Criteria')
    await flushUi(20)
    await clickButton(container, 'Open Design')
    await flushUi(20)

    expect(location()).toBe('/projects/proj_fintrack/design')
    expect(generateDesign).toHaveBeenCalledTimes(1)
  })

  it('opens a failed AC draft from the Spec header instead of generating it again', async () => {
    const [project] = createSourceProjectFixtures(TEST_USER.id)
    const seed = initializePrdWorkspaceFromProject(project!)
    if (!seed.ok) throw new Error('Expected a seeded Spec')
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: [
        {
          ...project!,
          acceptanceCriteriaGenerationResult: null,
          prdWorkspaceState: seed.state,
        },
      ],
    })
    const generateAcceptanceCriteria = vi.fn(async (): Promise<never> => {
      throw new AcGenerationError('failed', 'Acceptance criteria could not be generated.')
    })
    const { location } = await renderWorkspace(
      { acGenerationService: { generateAcceptanceCriteria } },
      '/projects/proj_fintrack/prd',
    )

    await clickButton(container, 'Generate AC')
    await flushUi(30)
    expect(generateAcceptanceCriteria).toHaveBeenCalledTimes(1)

    await clickButton(container, 'Spec')
    await flushUi(20)
    await clickButton(container, 'Open AC')
    await flushUi(20)

    expect(location()).toBe('/projects/proj_fintrack/ac')
    expect(generateAcceptanceCriteria).toHaveBeenCalledTimes(1)
  })

  it('renders seeded Given/When/Then criteria and traceability reference', async () => {
    await renderWorkspace()

    const banner = container.querySelector('[data-testid="ac-header-banner"]')
    expect(banner?.textContent).toContain('Fintrack')
    expect(banner?.textContent).toContain('Acceptance Criteria')
    expect(container.textContent).toContain('AC-1.1')
    expect(container.textContent).toContain('Record a valid expense')
    expect(container.textContent).toContain('The user is signed in.')
    expect(container.textContent).toContain('sec_4_2')
    expect(container.textContent).toContain('source needs review')
    expect(container.querySelector('[data-testid="prd-document-frame"]')?.className).toContain(
      'max-w-[800px]',
    )
    // Legacy artifact (no generated document): sections render only from real
    // PRD text. The seeded PRD has a non-functional section with actual
    // content but no glossary, so NFR renders that text while Glossary and
    // Definition of Done (no legacy source) stay absent — in document and TOC.
    expect(container.textContent).not.toContain(
      'No non-functional requirements are specified in the confirmed PRD.',
    )
    expect(container.textContent).not.toContain('No additional terms are defined')
    expect(container.querySelector('#ac-nfr')?.textContent).toContain('Responsive editing')
    expect(container.querySelector('#ac-glossary')).toBeNull()
    expect(container.querySelector('#ac-definition-of-done')).toBeNull()
    const outline = container.querySelector('nav[aria-label="On this page"]')
    expect(outline?.textContent).toContain('Non-Functional Requirements')
    expect(outline?.textContent).not.toContain('Definition of Done')
  })

  it('reuses the shared document banner, typography frame and scroll-owned outline', async () => {
    await renderWorkspace()

    const banner = container.querySelector('[data-testid="ac-header-banner"]')
    expect(banner).not.toBeNull()
    // Banner holds only the project name, artifact subtitle and artwork.
    expect(banner?.querySelector('h1')?.textContent).toBe('Fintrack')
    expect(banner?.querySelectorAll('p')).toHaveLength(1)
    expect(banner?.querySelector('p')?.textContent).toBe('Acceptance Criteria')
    expect(banner?.querySelector('svg.document-banner-art')).not.toBeNull()

    const scrollRegion = container.querySelector('[data-testid="ac-editor-scroll-region"]')
    expect(scrollRegion).not.toBeNull()
    // The sticky outline shares the document scroll owner, so wheel input over it
    // reaches the document instead of a separate outline scroll container.
    const outline = scrollRegion?.querySelector('nav[aria-label="On this page"]')
    expect(outline).not.toBeNull()
    expect(outline?.textContent).toContain('Scope')
    // Outline entries resolve to the document's own stable section anchors.
    expect(outline?.querySelector('button')?.textContent).toBe('Scope')
    expect(container.querySelector('#ac-scope')).not.toBeNull()
    expect(scrollRegion?.querySelector('[data-testid="prd-document-frame"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="workspace-inline-outline"]')).toBeNull()
  })

  it('renders adaptive rich sections and rule-based criteria from the generated document', async () => {
    const [fixture] = createSourceProjectFixtures(TEST_USER.id)
    const richGeneration: AcceptanceCriteriaGenerationResult = {
      ...GENERATION,
      criteria: [
        ...GENERATION.criteria.map((criterion) => ({ ...criterion })),
        {
          id: 'AC-002',
          featureId: null,
          moduleTitle: 'Transactions',
          sourceRequirementIds: ['sec_4_2'],
          title: 'Transaction validation',
          criterionKind: 'rule',
          statement: 'The transaction amount must be greater than zero.',
          details: [
            {
              kind: 'table',
              caption: 'Transaction input fields',
              headers: ['Input', 'Requirement'],
              rows: [
                ['Amount', 'Greater than zero'],
                ['Category', 'Required'],
              ],
            },
          ],
          givenText: 'The transaction workflow is available.',
          whenText: 'The user enters an amount.',
          thenText: 'The transaction amount must be greater than zero.',
          additionalConditions: [],
          scenarioType: null,
          order: 1,
        },
      ],
      document: {
        scope: [
          { kind: 'paragraph', text: 'This specification covers the initial release of Fintrack.' },
        ],
        glossary: {
          kind: 'table',
          caption: 'Glossary and conventions',
          headers: ['Term', 'Meaning'],
          rows: [['Budget period', 'The configured calculation period.']],
        },
        calculationReference: {
          kind: 'table',
          caption: 'Calculation reference',
          headers: ['Quantity', 'Calculation', 'Applicable scope'],
          rows: [['Remaining budget', 'Budget limit - spending total', 'Budget period']],
        },
        confirmedDecisions: {
          kind: 'table',
          caption: 'Confirmed project decisions',
          headers: ['Decision', 'Confirmed outcome'],
          rows: [['Persistence', 'PostgreSQL (server)']],
        },
        nonFunctional: [{ kind: 'paragraph', text: 'The confirmed surfaces stay responsive.' }],
        definitionOfDone: [{ kind: 'paragraph', text: 'Confirmed criteria are verified.' }],
      },
    }
    const richWorkspace = createAcWorkspaceFromGeneration(
      fixture!.id,
      richGeneration,
      '2026-12-08T00:00:00.000Z',
      fixture!.featureCanvasState?.nodes ?? [],
    )
    let project: ProjectRecord = {
      ...fixture!,
      acceptanceCriteriaGenerationResult: richGeneration,
      acWorkspaceState: richWorkspace,
      downstreamArtifactStatus: {
        acNeedsReview: false,
        tasksNeedsReview: false,
        affectedRequirementIds: [],
      },
    }
    const prdSeed = initializePrdWorkspaceFromProject(project)
    if (prdSeed.ok) project = { ...project, prdWorkspaceState: prdSeed.state }
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [project] })

    await renderWorkspace()

    expect(container.textContent).toContain(
      'This specification covers the initial release of Fintrack.',
    )
    expect(container.textContent).toContain('Glossary & Conventions')
    expect(container.textContent).toContain('Calculation Reference')
    expect(container.textContent).toContain('Confirmed Decisions')
    expect(container.textContent).toContain('Budget limit - spending total')
    // Rule-based criterion renders its statement and attached table instead of GWT.
    expect(container.textContent).toContain('The transaction amount must be greater than zero.')
    expect(container.textContent).toContain('Transaction input fields')
    expect(container.querySelector('.prd-table')).not.toBeNull()
    expect(container.textContent).not.toContain('Given The transaction workflow is available.')
  })

  it('keeps the selected source requirement while the modal is closing', async () => {
    // Seed a criterion whose source reference genuinely resolves, so the dialog
    // shows real requirement content rather than the missing-source fallback.
    clearMockProjectLibrary()
    const [fixture] = createSourceProjectFixtures(TEST_USER.id)
    const resolvingGeneration: AcceptanceCriteriaGenerationResult = {
      ...GENERATION,
      criteria: [
        {
          ...GENERATION.criteria[0]!,
          id: 'AC-001',
          featureId: null,
          moduleTitle: 'Transactions',
          sourceRequirementIds: ['sec_transaction_management'],
        },
      ],
    }
    const resolvingWorkspace = createAcWorkspaceFromGeneration(
      fixture!.id,
      resolvingGeneration,
      '2026-12-08T00:00:00.000Z',
      fixture!.featureCanvasState?.nodes ?? [],
    )
    let project: ProjectRecord = {
      ...fixture!,
      acceptanceCriteriaGenerationResult: resolvingGeneration,
      acWorkspaceState: resolvingWorkspace,
      downstreamArtifactStatus: {
        acNeedsReview: false,
        tasksNeedsReview: false,
        affectedRequirementIds: [],
      },
    }
    const prdSeed = initializePrdWorkspaceFromProject(project)
    if (prdSeed.ok) project = { ...project, prdWorkspaceState: prdSeed.state }
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [project] })

    await renderWorkspace()

    const sourceButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Source',
    )
    expect(sourceButton).toBeDefined()
    await act(async () => {
      sourceButton!.click()
    })
    await flushUi(4)

    const openDialog = document.querySelector('[role="dialog"]')
    expect(openDialog?.textContent).toContain('sec_transaction_management')
    expect(openDialog?.textContent).not.toContain('No linked requirement')
    expect(openDialog?.textContent).not.toContain('Requirement no longer exists')

    // jsdom has no animation engine, so the dialog primitive would unmount in the
    // same commit. Emulate a running exit transition so the closing phase can be
    // inspected: Base UI keeps the popup mounted until its animations finish.
    const originalGetAnimations = Element.prototype.getAnimations
    let animationsRunning = true
    const pendingAnimations: Array<() => void> = []
    Element.prototype.getAnimations = function getAnimations() {
      if (!animationsRunning) return [] as unknown as Animation[]
      const running = new Promise<void>((resolve) => {
        pendingAnimations.push(resolve)
      })
      return [
        {
          effect: { getTiming: () => ({ duration: 150, iterations: 1 }) },
          pending: false,
          playState: 'running',
          finished: running,
        },
      ] as unknown as Animation[]
    } as typeof Element.prototype.getAnimations

    try {
      const closeButton = Array.from(openDialog!.querySelectorAll('button')).find(
        (button) => button.textContent === 'Close',
      )
      expect(closeButton).toBeDefined()
      await act(async () => {
        closeButton!.click()
      })

      // The popup is still mounted (closing transition active) and must keep the
      // selected requirement instead of the missing-requirement fallback.
      const closingDialog = document.querySelector('[role="dialog"]')
      expect(closingDialog).not.toBeNull()
      expect(closingDialog?.getAttribute('data-ending-style')).not.toBeNull()
      expect(closingDialog?.textContent).toContain('sec_transaction_management')
      expect(document.body.textContent).not.toContain('No linked requirement')
      expect(document.body.textContent).not.toContain('Requirement no longer exists')

      // Let the exit transition finish and the popup unmount.
      animationsRunning = false
      await act(async () => {
        for (const resolve of pendingAnimations.splice(0)) resolve()
      })
      await flushUi(4)
      expect(document.querySelector('[role="dialog"]')).toBeNull()
    } finally {
      if (originalGetAnimations) {
        Element.prototype.getAnimations = originalGetAnimations
      } else {
        Reflect.deleteProperty(Element.prototype, 'getAnimations')
      }
    }

    // Reopening the same reference still resolves the requirement.
    await act(async () => {
      sourceButton!.click()
    })
    await flushUi(4)
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'sec_transaction_management',
    )
  })

  it('keeps the Tasks assistant mark free of the unrequested blue tile', async () => {
    await act(async () => {
      root.render(
        <ProjectAssistantPanel
          conversation={null}
          conversations={[]}
          target="tasks"
          availableTargets={{ prd: true, ac: true, design: true, tasks: true }}
          draft=""
          isGenerating={false}
          error={null}
          proposalViews={{}}
          selectedContext={null}
          onDraftChange={vi.fn()}
          onTargetChange={vi.fn()}
          onSubmit={vi.fn()}
          onClose={vi.fn()}
          onNewConversation={vi.fn()}
          onSelectConversation={vi.fn()}
          onStop={vi.fn()}
          onRetry={vi.fn()}
          onDismissError={vi.fn()}
          onApplyProposal={vi.fn()}
          onDiscardProposal={vi.fn()}
          onReviewProposal={vi.fn()}
          onClearContext={vi.fn()}
        />,
      )
    })

    const brandTile = container.querySelector(
      '[data-testid="project-assistant-empty-state"] .mx-auto.inline-flex',
    )
    expect(brandTile).not.toBeNull()
    expect(brandTile?.className).not.toContain('bg-accent-soft')
  })

  it('keeps the upstream context notice in page flow with stacked mobile actions', async () => {
    await act(async () => {
      root.render(
        <UpstreamContextChangedBanner
          reasons={['Feature hierarchy modules or features updated']}
          onReviewChanges={vi.fn()}
          onKeepCurrentDocument={vi.fn()}
        />,
      )
    })

    const banner = container.querySelector('[role="status"]')
    expect(banner?.className).toContain('flex-col')
    expect(banner?.className).not.toMatch(/\b(?:fixed|absolute)\b/)
    expect(banner?.textContent).toContain('Feature hierarchy modules or features updated')
    expect(banner?.querySelector('div.grid-cols-2')).not.toBeNull()
  })

  it('keeps criteria read-only and applies an AI proposal without a coverage review feature', async () => {
    await renderWorkspace()

    expect(findButton(container, 'Add criterion')).toBeNull()
    expect(container.querySelector('[data-testid="criterion-editor"]')).toBeNull()
    expect(container.querySelector('[aria-label="Actions for AC-001"]')).toBeNull()
    expect(container.querySelector('[data-testid="project-assistant-panel"]')).not.toBeNull()
    const composer = container.querySelector('[data-testid="project-assistant-composer"]')
    expect(composer?.className).not.toContain('border')
    const emptyState = container.querySelector('[data-testid="project-assistant-empty-state"]')
    expect(emptyState).not.toBeNull()
    expect(emptyState?.querySelector('h3')?.textContent).toBe('Acceptance Criteria assistant')
    expect(emptyState?.textContent).toContain('Ask about acceptance criteria.')
    expect(emptyState?.querySelectorAll('button')).toHaveLength(0)
    expect(container.textContent).not.toContain('What are we checking?')

    const shortcutStrip = container.querySelector('[data-testid="assistant-shortcut-strip"]')
    expect(shortcutStrip).not.toBeNull()
    const shortcuts = Array.from(shortcutStrip?.querySelectorAll<HTMLButtonElement>('button') ?? [])
    expect(shortcuts.map((button) => button.textContent)).toEqual(['Handle zero amounts'])
    expect(shortcutStrip?.className).not.toMatch(/\bborder\b/)
    expect(shortcutStrip?.className).not.toContain('shadow')
    await act(async () => shortcuts[0]?.click())
    await flushUi()
    const shortcutTextarea = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )
    expect(shortcutTextarea?.value).toBe(shortcuts[0]?.getAttribute('title'))
    expect(container.querySelector('[data-testid="ac-diff-review"]')).toBeNull()
    const sendShortcut = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Send message"]',
    )
    await act(async () => sendShortcut?.click())
    await flushUi(32)
    await clickButton(container, 'Review')
    expect(container.querySelector('[data-testid="ac-diff-review"]')).not.toBeNull()
    await clickButton(container, 'Apply changes')
    await flushUi()

    expect(container.textContent).toContain('Record a valid expense')
    expect(container.textContent).not.toContain('Review proposed changes')

    expect(findButton(container, 'Review coverage')).toBeNull()
    expect(document.body.textContent).not.toContain('Requirement coverage')
  })

  it('counts the assistant as out of sight while its panel is closed', async () => {
    await renderWorkspace()
    const visible = () =>
      container.querySelector('[data-assistant-visible]')?.getAttribute('data-assistant-visible')
    expect(visible()).toBe('true')

    const close = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Close assistant sidebar"]',
    )
    await act(async () => close?.click())
    await flushUi(4)
    // The panel keeps its content for reopening, but nobody can read it.
    expect(visible()).toBe('false')

    const reopen = container.querySelector<HTMLButtonElement>(
      'nav button[aria-label="AI assistant"], footer button',
    )
    await act(async () => reopen?.click())
    await flushUi(4)
    expect(visible()).toBe('true')
  })

  it('says a stopped request got no reply instead of leaving the question unanswered', async () => {
    const stalled: AcAssistantService = { sendInstruction: () => new Promise(() => undefined) }
    const projectService = await renderWorkspace({}, '/projects/proj_fintrack/ac', stalled)
    const textarea = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )
    await setTextareaValue(textarea!, 'Add failure scenarios for rejected payments.')
    const send = container.querySelector<HTMLButtonElement>('button[aria-label="Send message"]')
    await act(async () => send?.click())
    await flushUi(8)

    const stop = container.querySelector<HTMLButtonElement>('button[aria-label="Stop generating"]')
    await act(async () => stop?.click())
    await flushUi(16)

    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_fintrack',
    })
    const messages = saved?.projectAssistantState?.conversations[0]?.messages ?? []
    expect(messages.map((message) => [message.role, message.content])).toEqual([
      ['user', 'Add failure scenarios for rejected payments.'],
      ['assistant', 'Stopped before a reply was ready. Nothing was changed.'],
    ])
    expect(container.textContent).toContain('Stopped before a reply was ready.')
    expect(container.querySelector('button[aria-label="Stop generating"]')).toBeNull()
  })

  it('leaves the workspace alone while a message is being typed', async () => {
    await renderWorkspace()
    const textarea = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )!
    await flushUi(16)
    const rendersBeforeTyping = assistantReaderRenders

    await setTextareaValue(textarea, 'Add failure')
    await setTextareaValue(textarea, 'Add failure scenarios.')

    expect(textarea.value).toBe('Add failure scenarios.')
    expect(assistantReaderRenders).toBe(rendersBeforeTyping)
  })

  it('keeps one project conversation when switching between artifact workspaces', async () => {
    const projectService = await renderWorkspace()
    const acTextarea = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )
    await setTextareaValue(acTextarea!, 'Add failure scenarios for rejected payments.')
    const acSendButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Send message"]',
    )
    expect(acTextarea?.value).toContain('failure scenarios')
    expect(acSendButton?.disabled).toBe(false)
    await act(async () => acSendButton?.click())
    await flushUi(36)

    const acUserMessage = container.querySelector(
      '[data-testid="project-assistant-conversation"] .flex.justify-end',
    )?.textContent
    expect(acUserMessage).toContain('failure scenarios')

    await clickButton(container, 'Spec')
    await flushUi(16)
    expect(container.textContent).toContain(acUserMessage)

    const prdInstruction = 'Explain the next project change.'
    const prdTextarea = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )
    await setTextareaValue(prdTextarea!, prdInstruction)
    const prdSendButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Send message"]',
    )
    expect(prdSendButton?.disabled).toBe(false)
    await act(async () => prdSendButton?.click())
    await flushUi(40)

    const savedProject = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_fintrack',
    })
    const assistantState = savedProject?.projectAssistantState
    const activeConversation = assistantState?.conversations.find(
      (conversation) => conversation.id === assistantState.activeConversationId,
    )
    expect(assistantState?.conversations).toHaveLength(1)
    expect(
      activeConversation?.messages
        .filter((message) => message.role === 'user')
        .map((message) => message.target),
    ).toEqual(['ac', 'prd'])
    expect(activeConversation?.messages.some((message) => message.content === prdInstruction)).toBe(
      true,
    )
  })

  it('routes an explicit cross-artifact request in natural language and applies the proposal to Spec while AC stays open', async () => {
    const projectService = await renderWorkspace()
    const textarea = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )
    expect(textarea).not.toBeNull()
    expect(container.querySelector('[role="listbox"]')).toBeNull()

    const instruction = 'Add support for recurring transactions to the Spec.'
    await setTextareaValue(textarea!, instruction)
    const sendButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Send message"]',
    )
    expect(sendButton?.disabled).toBe(false)
    await act(async () => sendButton?.click())
    await flushUi(36)

    const userBubble = container.querySelector(
      '[data-testid="project-assistant-conversation"] .flex.justify-end',
    )
    expect(userBubble?.textContent).toBe(instruction)
    expect(userBubble?.textContent).not.toContain('@')
    expect(container.textContent).toContain('Acceptance Criteria')
    expect(container.textContent).toContain('Spec revision')

    await clickButton(container, 'Apply')
    await flushUi(28)
    const savedProject = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_fintrack',
    })
    const sharedMessages =
      savedProject?.projectAssistantState?.conversations.flatMap(
        (conversation) => conversation.messages,
      ) ?? []
    expect(sharedMessages.find((message) => message.role === 'user')).toMatchObject({
      content: instruction,
      target: 'prd',
    })
    expect(
      sharedMessages.some((message) => message.role === 'assistant' && message.proposalId),
    ).toBe(true)
    expect(JSON.stringify(savedProject?.prdWorkspaceState?.document.content)).toContain(
      'configurable intervals',
    )
    expect(savedProject?.downstreamArtifactStatus?.acNeedsReview).toBe(true)
    expect(container.textContent).toContain('Acceptance Criteria')
  })

  it('generates tasks in place from the Design workspace without mounting AC', async () => {
    const seeded = await createMockProjectService().getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_fintrack',
    })
    if (!seeded) throw new Error('Expected seeded project')
    const seededDocument = seeded.prdWorkspaceState?.document
    const alignedGeneration: AcceptanceCriteriaGenerationResult = {
      ...GENERATION,
      sourcePrdRevision: seededDocument?.documentRevision ?? GENERATION.sourcePrdRevision,
      sourceMeaningfulPrdRevision:
        seededDocument?.meaningfulRevision ?? GENERATION.sourceMeaningfulPrdRevision,
      sourceFeatureRevision:
        seeded.featureCanvasState?.hierarchyRevision ?? GENERATION.sourceFeatureRevision,
    }
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: [
        {
          ...seeded,
          acceptanceCriteriaGenerationResult: alignedGeneration,
          featureCanvasState: seeded.featureCanvasState
            ? { ...seeded.featureCanvasState, nodes: [] }
            : seeded.featureCanvasState,
          designGenerationResult: {
            id: 'design_proj_fintrack_op_fixture',
            projectId: 'proj_fintrack',
            versionId: 'designver_proj_fintrack_1',
            sourceReferences: {
              specificationVersionId: 'prd_r1',
              acceptanceCriteriaVersionId: 'ac_r1',
            },
            designDirection: {
              id: 'direction_proj_fintrack_default',
              source: 'deterministic-default',
              designSystemPreset: 'app-default',
              websiteTemplate: null,
              typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
              colorPalette: {
                primary: '#2563eb',
                background: '#ffffff',
                surface: '#f8fafc',
                onSurface: '#0f172a',
              },
              tokens: {},
              guidelines: [],
            },
            screens: [
              {
                id: 'screen_proj_fintrack_feature',
                name: 'Transactions',
                featureIds: [],
                acceptanceCriterionIds: [],
                screenType: 'application',
                viewport: { width: 1440, height: 900 },
                createdAt: '2026-11-29T10:00:00.000Z',
                updatedAt: '2026-11-29T10:00:00.000Z',
              },
            ],
            createdAt: '2026-11-29T10:00:00.000Z',
            updatedAt: '2026-11-29T10:00:00.000Z',
          },
        },
      ],
    })

    const projectService = createMockProjectService()
    const generateTasks = vi.fn(createMockTaskGenerationService().generateTasks)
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
    const projectRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId',
      component: () => {
        const { projectId } = projectRoute.useParams()
        return (
          <ProjectAssistantProvider
            key={projectId}
            projectId={projectId}
            projectService={projectService}
            services={{
              prd: mockPrdAssistantService,
              ac: createMockAcAssistantService(),
              design: mockDesignAssistantService,
              tasks: mockTaskAssistantService,
            }}
          >
            <Outlet />
          </ProjectAssistantProvider>
        )
      },
    })
    const designRoute = createRoute({
      getParentRoute: () => projectRoute,
      path: 'design',
      component: () => {
        const { projectId } = designRoute.useParams()
        return (
          <DesignWorkspacePage
            projectId={projectId}
            projectService={projectService}
            taskGenerationService={{ generateTasks }}
            taskGenerationDelayMs={0}
          />
        )
      },
    })
    const acRoute = createRoute({
      getParentRoute: () => projectRoute,
      path: 'ac',
      component: () => <div>AC workspace visited</div>,
    })
    const tasksRoute = createRoute({
      getParentRoute: () => projectRoute,
      path: 'tasks',
      component: () => <div>Tasks workspace placeholder</div>,
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([
        projectRoute.addChildren([designRoute, acRoute, tasksRoute]),
      ]),
      history: createMemoryHistory({ initialEntries: ['/projects/proj_fintrack/design'] }),
    })

    await act(async () => {
      root.render(
        <StrictMode>
          <ThemeProvider>
            <QueryClientProvider client={queryClient}>
              <RouterProvider router={router} />
            </QueryClientProvider>
          </ThemeProvider>
        </StrictMode>,
      )
    })
    await flushUi(30)
    await flushUi(30)

    await clickButton(container, 'Generate build plan')
    await flushUi(30)
    await flushUi(30)

    expect(generateTasks).toHaveBeenCalled()
    expect(container.textContent).not.toContain('AC workspace visited')
    const saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_fintrack',
    })
    expect(saved?.taskGenerationResult).not.toBeNull()
    expect(container.textContent).toContain('Tasks workspace placeholder')
  })

  it('opens the Implement with AI prompt dialog from the Design workspace', async () => {
    const seeded = await createMockProjectService().getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_fintrack',
    })
    if (!seeded) throw new Error('Expected seeded project')
    const confirmedDiscovery: ConfirmedDiscoveryContext = {
      projectId: 'proj_fintrack',
      projectName: 'Fintrack',
      ideaText: 'Personal finance web application for tracking expenses.',
      categoryKey: 'finance-fintrack',
      analysisSummary: 'Track expenses and monthly budgets.',
      items: [],
      confirmedAt: '2026-11-29T10:00:00.000Z',
    }
    const baseline = buildRecommendedBaseline({
      projectName: confirmedDiscovery.projectName,
      confirmedDiscovery,
      mode: 'complete',
    })
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: [
        {
          ...seeded,
          confirmedDiscovery,
          techStackDraft: createDraftFromBaseline({ projectId: 'proj_fintrack', baseline }),
          designGenerationResult: {
            id: 'design_proj_fintrack_op_fixture',
            projectId: 'proj_fintrack',
            versionId: 'designver_proj_fintrack_1',
            sourceReferences: {
              specificationVersionId: 'prd_r1',
              acceptanceCriteriaVersionId: 'ac_r1',
            },
            designDirection: {
              id: 'direction_proj_fintrack_default',
              source: 'deterministic-default',
              designSystemPreset: 'app-default',
              websiteTemplate: null,
              typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
              colorPalette: {
                primary: '#2563eb',
                background: '#ffffff',
                surface: '#f8fafc',
                onSurface: '#0f172a',
              },
              tokens: {},
              guidelines: [],
            },
            screens: [
              {
                id: 'screen_proj_fintrack_feature',
                name: 'Transactions',
                featureIds: [],
                acceptanceCriterionIds: [],
                screenType: 'application',
                viewport: { width: 1440, height: 900 },
                createdAt: '2026-11-29T10:00:00.000Z',
                updatedAt: '2026-11-29T10:00:00.000Z',
              },
            ],
            createdAt: '2026-11-29T10:00:00.000Z',
            updatedAt: '2026-11-29T10:00:00.000Z',
          },
          taskWorkspaceState: initializeTaskWorkspace(
            'proj_fintrack',
            {
              operationId: 'op_tasks_design_dialog',
              projectId: 'proj_fintrack',
              sourcePrdRevision: 'prd-1',
              sourceAcRevision: 'ac-1',
              sourceFeatureRevision: 'features-1',
              sourceStackRevision: 'stack-1',
              generatedAt: '2026-11-29T10:00:00.000Z',
              tasks: [
                {
                  id: 'task_001',
                  displayId: 'T-001',
                  title: 'Define expense schema',
                  description: 'Describe persisted entities.',
                  groupId: 'foundation',
                  featureIds: [],
                  sourceRequirementIds: [],
                  sourceCriterionIds: ['AC-001'],
                  prerequisiteTaskIds: [],
                  status: 'To do',
                },
              ],
            },
            '2026-11-29T10:00:00.000Z',
          ),
        },
      ],
    })

    const projectService = createMockProjectService()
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
    const projectRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId',
      component: () => {
        const { projectId } = projectRoute.useParams()
        return (
          <ProjectAssistantProvider
            key={projectId}
            projectId={projectId}
            projectService={projectService}
            services={{
              prd: mockPrdAssistantService,
              ac: createMockAcAssistantService(),
              design: mockDesignAssistantService,
              tasks: mockTaskAssistantService,
            }}
          >
            <Outlet />
          </ProjectAssistantProvider>
        )
      },
    })
    const designRoute = createRoute({
      getParentRoute: () => projectRoute,
      path: 'design',
      component: () => {
        const { projectId } = designRoute.useParams()
        return <DesignWorkspacePage projectId={projectId} projectService={projectService} />
      },
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([projectRoute.addChildren([designRoute])]),
      history: createMemoryHistory({ initialEntries: ['/projects/proj_fintrack/design'] }),
    })

    await act(async () => {
      root.render(
        <StrictMode>
          <ThemeProvider>
            <QueryClientProvider client={queryClient}>
              <RouterProvider router={router} />
            </QueryClientProvider>
          </ThemeProvider>
        </StrictMode>,
      )
    })
    await flushUi(30)
    await flushUi(30)

    const trigger = container.querySelector<HTMLButtonElement>(
      '[aria-label="Implementation actions"]',
    )
    if (!trigger) throw new Error('Expected Implementation actions trigger')
    await act(async () => {
      trigger.click()
    })
    await flushUi(10)
    const menuItem = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.trim() === 'Implement with AI',
    )
    if (!menuItem) throw new Error('Expected Implement with AI menu item')
    await act(async () => {
      ;(menuItem as HTMLElement).click()
    })
    await flushUi(10)

    expect(document.body.textContent).toContain('Connect your coding agent to this project.')
    expect(document.body.textContent).toContain('CLI setup')
    expect(
      document.body.querySelector('[aria-label="Implementation prompt"]')?.textContent,
    ).toContain('Fintrack')
  })
})
