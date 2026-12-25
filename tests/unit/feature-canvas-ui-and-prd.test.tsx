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
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { buildInitialCanvasStateFromHandoff } from '@/features/feature-canvas/domain/hierarchy-selectors'
import { resolveProjectWireframe } from '@/features/wireframe/domain/wireframe-migration'
import type { ProjectWireframeState } from '@/features/wireframe/domain/wireframe-schema'
import { useFeatureCanvasStore } from '@/features/feature-canvas/store/feature-canvas-store'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'
import { ThemeProvider } from '@/lib/theme'
import type { ProjectRecord } from '@/schemas/project'
import { PlanningStageGuard } from '@/features/planning-reference/planning-reference-page'
import { GenerationWorkflowBoundary } from '@/features/generation/generation-workflow'
import { ToastProvider } from '@/components/ui/toast'
import { createMockPrdGenerationService } from '@/services/mock/prd-generation'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { PrdGenerationOutcome, PrdGenerationService } from '@/services/prd-generation'
import type { ProjectService } from '@/services/projects'
import type { WireframeGenerationService } from '@/services/wireframe-generation-client'
import type { TechStackService } from '@/services/tech-stack'
import { useSessionStore } from '@/stores/session'

// The billing transport is a server boundary; this UI suite renders it with
// the isolated local prototype service (no network, no canonical authority).
vi.mock('@/services/billing-client', async () => {
  const { createMockBillingService } = await import('@/services/mock/billing')
  return { serverBillingService: createMockBillingService({ requireSession: false }) }
})

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f13-ui',
  displayName: 'Nadia Patel',
  email: 'nadia@example.com',
  provider: 'google' as const,
}

async function flushUi(rounds = 10) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
  }
}

async function clickElement(el: HTMLElement | null) {
  if (!el) {
    throw new Error('Expected interactive element to exist')
  }
  await act(async () => {
    el.click()
  })
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement | null {
  const buttons = Array.from(container.querySelectorAll('button'))
  return (
    buttons.find((btn) => btn.textContent?.trim() === text || btn.textContent?.includes(text)) ??
    null
  )
}

function seedFeatureCanvasProject(overrides?: Partial<ProjectRecord>): ProjectRecord {
  return {
    id: 'proj_f13_demo',
    ownerId: TEST_USER.id,
    name: 'InvoiceFlow',
    description: 'Recurring billing automation for solo consultants.',
    lifecycle: 'active',
    planningStage: 'features',
    isDraft: true,
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-01T10:00:00.000Z',
    archivedAt: null,
    mainPreview: {
      kind: 'features',
      documentLabel: 'Feature Seed',
      overviewHeading: 'Prepared modules',
      featureItems: ['Authentication', 'Billing'],
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    featureGenerationHandoff: {
      operationId: 'op_invoice_1',
      projectId: 'proj_f13_demo',
      projectName: 'InvoiceFlow',
      discoveryRevision: 'disc_r1',
      stackRevision: 'stack_r1',
      status: 'ready',
      confirmedDiscovery: {
        projectId: 'proj_f13_demo',
        projectName: 'InvoiceFlow',
        ideaText: 'Recurring billing automation for solo consultants.',
        categoryKey: 'finance-fintrack',
        analysisSummary: 'Recurring invoicing platform',
        items: [],
        confirmedAt: '2026-04-01T10:00:00.000Z',
      },
      categories: [],
      selections: [],
      customTechnologies: {},
      seedNodes: [
        { id: 'root_proj_f13_demo', kind: 'project', parentId: null, title: 'InvoiceFlow' },
        { id: 'mod_auth', kind: 'module', parentId: 'root_proj_f13_demo', title: 'Authentication' },
        { id: 'feat_sso', kind: 'feature', parentId: 'mod_auth', title: 'Workspace login' },
        { id: 'sub_mfa', kind: 'subfeature', parentId: 'feat_sso', title: 'Passkey check' },
        { id: 'mod_billing', kind: 'module', parentId: 'root_proj_f13_demo', title: 'Billing' },
        { id: 'feat_inv', kind: 'feature', parentId: 'mod_billing', title: 'Invoice builder' },
      ],
      generatedAt: '2026-04-01T10:02:00.000Z',
    },
    ...overrides,
  }
}

describe('F13 Feature Canvas Page UI & PRD Handoff', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    clearMockProjectLibrary()
    useFeatureCanvasStore.getState().resetCanvasStore()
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
    container.style.width = '1280px'
    container.style.height = '800px'
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
    useFeatureCanvasStore.getState().resetCanvasStore()
    clearMockProjectLibrary()
  })

  async function renderFeatureCanvasRoute(options: {
    projectService: ProjectService
    prdService?: PrdGenerationService
    techStackService?: TechStackService
    prdDelayMs?: number
    simulatePrdOutcome?: PrdGenerationOutcome
    planTier?: 'free' | 'pro' | 'max'
    referenceMode?: boolean
    wireframeFailure?: boolean
    wireframeRecovery?: ProjectWireframeState | null
    /** Wraps the editable canvas in the completed-planning guard, like the app route does. */
    withPlanningBoundary?: boolean
  }) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const projectService = options.projectService ?? createMockProjectService()
    const generateWireframeSpy = vi.fn(
      async ({ projectId: targetProjectId }: { projectId: string }) => {
        if (options.wireframeFailure) {
          throw new Error('Wireframe provider unavailable.')
        }
        const project = await projectService.getProject({
          ownerId: TEST_USER.id,
          projectId: targetProjectId,
        })
        const state = project
          ? resolveProjectWireframe({
              project,
              canvasState:
                project.featureCanvasState ?? useFeatureCanvasStore.getState().canvasState,
            }).state
          : null
        if (!state) throw new Error('Wireframe fixture is unavailable.')
        return state
      },
    )
    const wireframeGenerationService: WireframeGenerationService = {
      generateWireframe: generateWireframeSpy,
      ...(options.wireframeRecovery
        ? {
            recoverWireframe: async () => ({
              operationId: 'op_recovered_wireframe',
              status: 'succeeded' as const,
              result: options.wireframeRecovery ?? null,
            }),
          }
        : {}),
    }

    const rootRoute = createRootRoute({
      component: () => (
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      ),
    })
    const featuresRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/features',
      component: () => {
        const { projectId } = featuresRoute.useParams()
        if (options.withPlanningBoundary) {
          return (
            <GenerationWorkflowBoundary
              projectId={projectId}
              overrides={{ prdGenerationService: options.prdService }}
            >
              <PlanningStageGuard
                projectId={projectId}
                stage="features"
                projectService={options.projectService}
              />
            </GenerationWorkflowBoundary>
          )
        }
        return (
          <FeatureCanvasPage
            projectId={projectId}
            projectService={projectService}
            prdGenerationService={options.prdService}
            prdDelayMs={options.prdDelayMs ?? 0}
            simulatePrdOutcome={options.simulatePrdOutcome}
            planTier={options.planTier}
            referenceMode={options.referenceMode}
            wireframeGenerationService={wireframeGenerationService}
          />
        )
      },
    })
    const referenceCanvasRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/workspace/features',
      component: () => <div data-testid="reference-canvas">Read-only canvas</div>,
    })
    const prdRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/prd',
      component: () => {
        const { projectId } = prdRoute.useParams()
        return <PrdWorkspacePage projectId={projectId} projectService={options.projectService} />
      },
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div data-testid="app-library-stub">Projects Library</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([featuresRoute, referenceCanvasRoute, prdRoute, appRoute]),
      history: createMemoryHistory({ initialEntries: ['/projects/proj_f13_demo/features'] }),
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
    return { router, generateWireframeSpy }
  }

  it('renders Features Map by default and switches between Features Map and Wireframe', async () => {
    const seededProject = seedFeatureCanvasProject()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService })

    const logoHosts = Array.from(container.querySelectorAll('header [aria-hidden="true"]')).filter(
      (element) => element.querySelector('svg[class*="sp-logo"]'),
    )
    expect(logoHosts).toHaveLength(2)
    expect(logoHosts[0]?.className).toContain('hidden')
    expect(logoHosts[0]?.className).toContain('sm:inline-flex')
    expect(logoHosts[1]?.className).toContain('sm:hidden')

    expect(container.textContent).toContain('InvoiceFlow')
    expect(container.textContent).not.toContain('Fintrack')
    expect(container.querySelector('[data-testid="canvas-hierarchy-counts"]')).toBeNull()
    expect(container.textContent).not.toContain('Revise with AI')
    expect(container.textContent).toContain('Generate Spec')
    expect(container.querySelector('[contenteditable="true"]')).toBeNull()
    expect(container.querySelector('#inspector-node-title')).toBeNull()

    // Generate Spec lives once in the project header, right of Save & exit.
    const header = container.querySelector('header')!
    const headerActions = Array.from(header.querySelectorAll('button')).map((button) =>
      button.textContent?.trim(),
    )
    const generateButtons = Array.from(container.querySelectorAll('button')).filter((button) =>
      button.textContent?.includes('Generate Spec'),
    )
    expect(generateButtons).toHaveLength(1)
    expect(headerActions.some((label) => label?.includes('Save & exit'))).toBe(true)
    expect(
      headerActions.findIndex((label) => label?.includes('Save & exit')) <
        headerActions.findIndex((label) => label?.includes('Generate Spec')),
    ).toBe(true)
    expect(container.querySelector('input[aria-label="Search scope"]')).toBeNull()

    // Map is the default view: React Flow canvas renders with Area, Capability,
    // and Behavior terminology; Explorer is removed.
    expect(container.querySelector('.react-flow__node')).not.toBeNull()
    const selectTool = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Select tool"]',
    )
    const handTool = container.querySelector<HTMLButtonElement>('button[aria-label="Hand tool"]')
    expect(selectTool).not.toBeNull()
    expect(handTool).not.toBeNull()
    expect(selectTool?.getAttribute('aria-pressed')).toBe('true')
    await clickElement(handTool)
    await flushUi(2)
    expect(handTool?.getAttribute('aria-pressed')).toBe('true')
    expect(
      container
        .querySelector('[data-testid="feature-flow-container"]')
        ?.getAttribute('data-tool-mode'),
    ).toBe('pan')
    await clickElement(selectTool)
    await flushUi(2)
    expect(
      container
        .querySelector('[data-testid="feature-flow-container"]')
        ?.getAttribute('data-tool-mode'),
    ).toBe('select')
    expect(container.textContent).toContain('2 areas · 2 capabilities')
    expect(container.textContent).toContain('1 capability')
    expect(container.textContent).toContain('Capability · 1 behavior')
    expect(container.querySelector('[data-testid="scope-explorer"]')).toBeNull()
    expect(container.querySelector('button[aria-label="Show hierarchy outline"]')).toBeNull()
    expect(findButtonByText(container, 'Undo')).toBeNull()
    expect(findButtonByText(container, 'Redo')).toBeNull()
    expect(findButtonByText(container, 'Save changes')).toBeNull()
    const viewToggles = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).map((btn) => btn.textContent?.trim())
    expect(viewToggles).toEqual(['Features Map', 'Wireframe'])
    expect(viewToggles).not.toContain('Explorer')

    // Wireframe is the second Scope mode and derives screens directly from
    // the confirmed Features Map.
    const wireframeToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Wireframe')
    await clickElement(wireframeToggle ?? null)
    await flushUi(10)
    expect(container.querySelector('[data-testid="wireframe-canvas"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="sitemap-canvas"]')).toBeNull()
    const frames = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="wireframe-frame"]'),
    )
    expect(frames).toHaveLength(2)
    expect(frames.map((frame) => frame.dataset.layout)).toContain('authentication')
    expect(frames.some((frame) => frame.textContent?.includes('Authentication'))).toBe(true)
    expect(frames.some((frame) => frame.textContent?.includes('Billing'))).toBe(true)
    expect(container.querySelector('button[aria-label="Desktop preview"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Tablet preview"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Mobile preview"]')).not.toBeNull()

    const frameSelect = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Select frame"]',
    )
    await clickElement(frameSelect)
    await flushUi(3)
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-name')).not.toBeNull()
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-name')?.readOnly).toBe(true)
    expect(findButtonByText(container, 'Add section')).toBeNull()

    // Switch back to Features Map.
    const mapToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Features Map')
    await clickElement(mapToggle ?? null)
    await flushUi(6)
    expect(container.querySelector('.react-flow__node')).not.toBeNull()
    expect(container.querySelector('[data-testid="wireframe-canvas"]')).toBeNull()
  })

  it('renders artifact-specific skeletons while Scope generation is pending and never persists them', async () => {
    const base = seedFeatureCanvasProject()
    const seededProject = seedFeatureCanvasProject({
      featureGenerationHandoff: null,
      featureCanvasState: null,
      techStackDraft: {
        projectId: base.id,
        discoveryRevision: 'disc_r1',
        stackRevision: 'stack_r1',
        categories: [],
        baseline: null,
        selections: [],
        customTechnologies: {},
        compatibility: { stackRevision: 'stack_r1', status: 'not-checked', issues: [] },
        updatedAt: '2026-04-01T10:00:00.000Z',
      },
    })
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService })

    // The workspace shell, tabs, and controls stay mounted while generation is
    // pending; only the canvas content is a skeleton.
    expect(container.textContent).toContain('Features Map')
    expect(container.textContent).toContain('Wireframe')
    expect(container.querySelectorAll('[data-skeleton-kind]').length).toBeGreaterThan(0)
    const generateSpec = findButtonByText(container, 'Generate Spec')
    expect(generateSpec?.disabled).toBe(true)
    expect(container.textContent).not.toContain('Wireframe needs a confirmed Scope')

    const wireframeToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Wireframe')
    await clickElement(wireframeToggle ?? null)
    await flushUi(8)

    expect(container.querySelector('[data-testid="wireframe-skeleton-canvas"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-wireframe-skeleton-frame]').length).toBeGreaterThan(0)
    expect(container.textContent).not.toContain('Wireframe needs a confirmed Scope')

    // Skeleton presentation is not canonical artifact state.
    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: seededProject.id,
    })
    expect(persisted?.featureCanvasState ?? null).toBeNull()
    expect(persisted?.wireframeState ?? null).toBeNull()
    expect(useFeatureCanvasStore.getState().canvasState).toBeNull()
  })

  it('shows a compact inline Wireframe error while keeping the Features Map accessible', async () => {
    const seededProject = seedFeatureCanvasProject()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService, wireframeFailure: true })

    const wireframeToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Wireframe')
    await clickElement(wireframeToggle ?? null)
    await flushUi(10)

    const inlineError = container.querySelector('[data-testid="canvas-inline-error"]')
    expect(inlineError?.textContent).toContain("Couldn't generate wireframe.")
    expect(inlineError?.textContent).toContain('Retry')
    expect(container.textContent).not.toContain('Wireframe needs a confirmed Scope')
    expect(container.textContent).not.toContain('Your Features Map is still saved')

    // Features Map remains available through its existing tab.
    const mapToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Features Map')
    await clickElement(mapToggle ?? null)
    await flushUi(6)
    expect(container.querySelector('.react-flow__node')).not.toBeNull()
    expect(container.textContent).toContain('Authentication')
  })

  it('recovers a succeeded Wireframe operation without starting provider execution', async () => {
    const seededProject = seedFeatureCanvasProject()
    const canvas = buildInitialCanvasStateFromHandoff(seededProject)
    if (!canvas) throw new Error('Expected seeded canvas')
    const recovered = resolveProjectWireframe({
      project: { ...seededProject, featureCanvasState: canvas },
    }).state
    if (!recovered) throw new Error('Expected recovered wireframe state')
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    const { generateWireframeSpy } = await renderFeatureCanvasRoute({
      projectService,
      wireframeRecovery: recovered,
    })

    const wireframeToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Wireframe')
    await clickElement(wireframeToggle ?? null)
    await flushUi(8)

    expect(container.querySelector('[data-testid="wireframe-canvas"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-testid="wireframe-frame"]').length).toBe(
      recovered.pages.length,
    )
    expect(generateWireframeSpy).not.toHaveBeenCalled()

    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: seededProject.id,
    })
    expect(persisted?.wireframeState?.revision).toBe(recovered.revision)
  })

  it('blocks PRD generation for invalid hierarchy and recovers through feature generation', async () => {
    const base = seedFeatureCanvasProject()
    const corruptedState: ProjectRecord['featureCanvasState'] = {
      projectId: base.id,
      hierarchyRevision: 'rev_broken',
      discoveryRevision: 'disc_r1',
      stackRevision: 'stack_r1',
      nodes: [
        {
          id: 'root_proj_f13_demo',
          kind: 'project',
          parentId: null,
          title: 'InvoiceFlow',
          description: '',
          priority: null,
          order: 0,
        },
        {
          id: 'mod_billing',
          kind: 'module',
          parentId: 'root_proj_f13_demo',
          title: 'Billing',
          description: '',
          priority: null,
          order: 0,
        },
        {
          id: 'feat_orphan',
          kind: 'feature',
          parentId: 'missing_mod',
          title: 'Orphaned ledger sync',
          description: '',
          priority: 'must-have',
          order: 0,
        },
      ],
      positions: {
        root_proj_f13_demo: { x: 0, y: 0 },
        mod_billing: { x: 0, y: 120 },
        feat_orphan: { x: 16, y: 210 },
      },
      hasInitialLayout: true,
      collapsedIds: [],
      scopeExclusions: [],
      updatedAt: '2026-04-01T10:05:00.000Z',
    }
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: [{ ...base, featureCanvasState: corruptedState }],
    })
    const projectService = createMockProjectService()
    const prdService = createMockPrdGenerationService()

    const { router } = await renderFeatureCanvasRoute({
      projectService,
      prdService,
    })

    expect(container.textContent).toContain('Some capabilities need a valid parent')

    // Invalid hierarchy cannot pass to Spec generation, and the read-only
    // Scope stage exposes no local recovery/edit controls.
    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(4)
    expect(container.textContent).toContain('Fix the invalid hierarchy')
    expect(findButtonByText(container, 'Apply fixes')).toBeNull()
    expect(findButtonByText(container, 'Regenerate hierarchy')).toBeNull()
    expect(router.state.location.pathname).toBe('/projects/proj_f13_demo/features')
    expect(container.textContent).toContain('Some capabilities need a valid parent')
  })

  it('handles Free vs Pro insufficient AI usage and PRD cancellation cleanly', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedFeatureCanvasProject()] })
    const projectService = createMockProjectService()
    const prdService = createMockPrdGenerationService()

    // Pro plan insufficient usage: NO Free-plan upgrade CTA shown
    await renderFeatureCanvasRoute({
      projectService,
      prdService,
      simulatePrdOutcome: 'insufficient-usage',
      planTier: 'pro',
    })

    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(10)

    expect(container.textContent).toContain('Usage limit reached')
    expect(container.textContent).not.toContain('View plans')

    await clickElement(findButtonByText(container, 'Back to Scope'))
    await flushUi(4)
    expect(container.textContent).toContain('Generate Spec')
  })

  it('shows View plans on Free plan insufficient AI usage', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedFeatureCanvasProject()] })
    const projectService = createMockProjectService()
    const prdService = createMockPrdGenerationService()

    await renderFeatureCanvasRoute({
      projectService,
      prdService,
      simulatePrdOutcome: 'insufficient-usage',
      planTier: 'free',
    })

    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(8)
    expect(container.textContent).toContain('Not enough AI usage')
    expect(container.textContent).toContain('View usage options')

    await clickElement(findButtonByText(container, 'Back to Scope'))
    await flushUi(4)
    expect(container.textContent).toContain('Generate Spec')
  })

  it('requires an explicit Wireframe decision before generating the Spec', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedFeatureCanvasProject()] })
    const projectService = createMockProjectService()
    const prdService = createMockPrdGenerationService()

    const { router } = await renderFeatureCanvasRoute({
      projectService,
      prdService,
      wireframeFailure: true,
    })
    await flushUi(4)

    // No Wireframe exists because generation failed, so the user must decide
    // explicitly whether to continue without one.
    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(2)
    expect(document.body.textContent).toContain('Generate Spec without a Wireframe?')
    expect(router.state.location.pathname).toBe('/projects/proj_f13_demo/features')

    // Cancel leaves the user on the Features Map without starting generation.
    await clickElement(findButtonByText(document.body, 'Cancel'))
    await flushUi(2)
    expect(document.body.textContent).not.toContain('Generate Spec without a Wireframe?')
    expect(router.state.location.pathname).toBe('/projects/proj_f13_demo/features')
  })

  it('opens the PRD workspace directly after the initial PRD commit instead of the read-only canvas', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedFeatureCanvasProject()] })
    const projectService = createMockProjectService()
    const prdService = createMockPrdGenerationService()

    const { router } = await renderFeatureCanvasRoute({
      projectService,
      prdService,
      withPlanningBoundary: true,
    })

    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(2)
    // No Wireframe exists for this project, so Spec generation requires an
    // explicit canonical decision before registering the operation.
    expect(document.body.textContent).toContain('Generate Spec without a Wireframe?')
    await clickElement(findButtonByText(document.body, 'Generate Spec without Wireframe'))
    // Generation navigates to the Spec workspace immediately and keeps the
    // workspace chrome visible while the result is generated and committed.
    const deadline = Date.now() + 6000
    let saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_f13_demo',
    })
    while (saved?.planningStage !== 'workspace' && Date.now() < deadline) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 40))
      })
      saved = await projectService.getProject({
        ownerId: TEST_USER.id,
        projectId: 'proj_f13_demo',
      })
    }
    await flushUi(6)

    // The completed-planning guard and the generation handler must produce one outcome:
    // the PRD workspace, never the read-only Feature Canvas.
    expect(router.state.location.pathname).toBe('/projects/proj_f13_demo/prd')
    expect(container.querySelector('[data-testid="reference-canvas"]')).toBeNull()
    expect(container.textContent).not.toContain(
      'Generate acceptance criteria before opening this workspace.',
    )

    // Only the PRD artifact is committed, so the other workspace tabs stay locked.
    const tabs = Array.from(
      container.querySelectorAll<HTMLButtonElement>('nav[aria-label="Workspace artifacts"] button'),
    )
    const isPrdTab = (tab: HTMLButtonElement) => (tab.textContent ?? '').startsWith('Spec')
    const lockedTabs = tabs.filter((tab) => !isPrdTab(tab))
    const prdTabs = tabs.filter(isPrdTab)
    expect(prdTabs.length).toBeGreaterThan(0)
    expect(prdTabs.every((tab) => !tab.disabled)).toBe(true)
    expect(lockedTabs.length).toBeGreaterThan(0)
    expect(lockedTabs.every((tab) => tab.disabled)).toBe(true)
    // Locked tabs keep their artifact icon and add one small lock indicator.
    expect(lockedTabs.every((tab) => tab.querySelectorAll('svg').length === 2)).toBe(true)
    expect(prdTabs.every((tab) => tab.querySelectorAll('svg').length === 1)).toBe(true)

    expect(saved?.planningStage).toBe('workspace')
    expect(saved?.initialPrdHandoff ?? null).not.toBeNull()
  })

  it('continues PRD generation when leaving the route and commits to the same project', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedFeatureCanvasProject()] })
    const projectService = createMockProjectService()
    const { router } = await renderFeatureCanvasRoute({
      projectService,
      prdService: createMockPrdGenerationService(),
      // Long enough that the in-flight assistant state is observable before
      // the mock completes; the later poll loop waits for the commit.
      prdDelayMs: 1500,
    })
    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(4)
    expect(router.state.location.pathname).toBe('/projects/proj_f13_demo/prd')
    expect(container.textContent).toContain(
      'Create the Spec from this project’s saved planning context.',
    )
    expect(
      container.querySelector(
        '[data-ai-answer-status="thinking"], [data-ai-answer-status="streaming"]',
      ),
    ).not.toBeNull()
    expect(container.querySelector('header')).not.toBeNull()
    expect(container.querySelector('[aria-label="AI assistant"]')).not.toBeNull()

    await act(async () => {
      await router.navigate({ to: '/app' })
    })
    await flushUi(4)
    expect(router.state.location.pathname).toBe('/app')

    const deadline = Date.now() + 5000
    let saved = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_f13_demo',
    })
    while (saved?.planningStage !== 'workspace' && Date.now() < deadline) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 40))
      })
      saved = await projectService.getProject({
        ownerId: TEST_USER.id,
        projectId: 'proj_f13_demo',
      })
    }
    expect(router.state.location.pathname).toBe('/app')
    expect(saved?.planningStage).toBe('workspace')
    expect(saved?.initialPrdHandoff ?? null).not.toBeNull()
  })

  it('does not expose scope exclusion actions on the Features canvas', async () => {
    const seededProject = seedFeatureCanvasProject()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService })
    await flushUi(4)

    const invoiceNode = Array.from(
      container.querySelectorAll<HTMLElement>('.react-flow__node'),
    ).find((node) => node.textContent?.includes('Invoice builder'))
    expect(invoiceNode).toBeDefined()
    await clickElement(invoiceNode ?? null)
    await flushUi(4)
    expect(container.textContent).toContain('Capability details')
    // Confirmed behaviors render directly inside their capability node, not a
    // separate container, and each behavior is individually selectable.
    expect(container.querySelector('[data-node-kind="subfeatures-container"]')).toBeNull()
    const loginNode = Array.from(container.querySelectorAll<HTMLElement>('.react-flow__node')).find(
      (node) => node.textContent?.includes('Workspace login'),
    )
    expect(loginNode?.textContent).toContain('Capability · 1 behavior')
    expect(loginNode?.textContent).toContain('Passkey check')
    const allNodesText = Array.from(container.querySelectorAll<HTMLElement>('.react-flow__node'))
      .map((node) => node.textContent ?? '')
      .join(' ')
    expect(allNodesText.split('Passkey check')).toHaveLength(2)
    const behaviorButton = Array.from(
      loginNode?.querySelectorAll<HTMLButtonElement>('button') ?? [],
    ).find((button) => button.getAttribute('aria-label')?.startsWith('Passkey check'))
    expect(behaviorButton).not.toBeUndefined()
    await clickElement(behaviorButton ?? null)
    await flushUi(3)
    expect(container.textContent).toContain('Behavior details')
    expect(container.querySelector('h3')?.textContent).toContain('Passkey check')
    expect(container.textContent).not.toContain('Subfeatures')

    expect(
      Array.from(container.querySelectorAll('button')).some(
        (btn) => btn.textContent?.trim() === 'Exclude from scope',
      ),
    ).toBe(false)
    expect(container.querySelector('button[aria-label^="Out of scope"]')).toBeNull()
  })

  it('renders reference mode without mutation controls in Features Map and Wireframe', async () => {
    const seededProject = seedFeatureCanvasProject()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()
    const saveWireframeSpy = vi.spyOn(projectService, 'saveWireframe')

    await renderFeatureCanvasRoute({ projectService, referenceMode: true })
    await flushUi(4)

    expect(findButtonByText(container, 'Generate Spec')).toBeNull()
    expect(findButtonByText(container, 'Add area')).toBeNull()
    expect(findButtonByText(container, 'Add capability')).toBeNull()
    expect(container.querySelector('select[aria-label^="Priority for"]')).toBeNull()
    expect(container.querySelector('button[aria-label^="More actions for"]')).toBeNull()
    expect(container.querySelector('button[aria-label^="Out of scope"]')).toBeNull()

    // Map node selection stays read-only: no edit, delete, or add actions.
    const invoiceNode = Array.from(
      container.querySelectorAll<HTMLElement>('.react-flow__node'),
    ).find((node) => node.textContent?.includes('Invoice builder'))
    await clickElement(invoiceNode ?? null)
    await flushUi(3)
    expect(container.textContent).toContain('Capability details')
    expect(findButtonByText(container, 'Edit')).toBeNull()
    expect(findButtonByText(container, 'Exclude from scope')).toBeNull()
    expect(container.querySelector('button[aria-label^="Delete "]')).toBeNull()

    // Wireframe selection, pan, and zoom remain available in read-only mode;
    // editing and persistence controls stay disabled/hidden.
    const wireframeToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Wireframe')
    await clickElement(wireframeToggle ?? null)
    await flushUi(8)
    expect(container.querySelector('[data-testid="wireframe-canvas"]')).not.toBeNull()
    const frameSelect = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Select frame"]',
    )
    await clickElement(frameSelect)
    await flushUi(3)
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-name')?.readOnly).toBe(true)
    expect(container.querySelector('button[aria-label="Desktop preview"]')).toBeNull()
    expect(findButtonByText(container, 'Page Settings')).toBeNull()
    expect(container.querySelector('[data-testid="wireframe-section-editor"]')).toBeNull()

    await flushUi(65)
    expect(saveWireframeSpy).not.toHaveBeenCalled()
    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_f13_demo',
    })
    expect(persisted?.wireframeState).toBeUndefined()
  })

  it('shows read-only wireframe details and preserves pages when switching views', async () => {
    const seededProject = seedFeatureCanvasProject()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService })
    await flushUi(4)
    const wireframeToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Wireframe')
    await clickElement(wireframeToggle ?? null)
    await flushUi(10)
    expect(container.querySelector('[data-testid="wireframe-canvas"]')).not.toBeNull()
    expect(
      Array.from(container.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Sitemap',
      ),
    ).toBe(false)

    const frames = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="wireframe-frame"]'),
    )
    expect(frames.length).toBeGreaterThan(0)
    const frameButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Select frame"]',
    )
    await clickElement(frameButton ?? null)
    await flushUi(4)
    const pageNameInput = container.querySelector<HTMLInputElement>('#wireframe-page-name')
    expect(pageNameInput).not.toBeNull()
    expect(pageNameInput?.readOnly).toBe(true)
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-slug')?.readOnly).toBe(true)
    expect(findButtonByText(container, 'Add section')).toBeNull()
    expect(findButtonByText(container, 'Page Settings')).toBeNull()
    expect(container.querySelector('[data-testid="wireframe-section-editor"]')).toBeNull()
    const originalName = pageNameInput!.value

    await flushUi(70)
    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_f13_demo',
    })
    const savedPages = persisted?.wireframeState?.pages ?? []
    expect(savedPages.length).toBeGreaterThan(0)
    expect(savedPages.some((page) => page.name === originalName)).toBe(true)

    // Switching Features Map -> Wireframe preserves canonical pages without regenerating.
    const mapToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Features Map')
    await clickElement(mapToggle ?? null)
    await flushUi(4)
    const wireframeToggleAgain = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Wireframe')
    await clickElement(wireframeToggleAgain ?? null)
    await flushUi(6)
    const persistedAfterSwitch = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_f13_demo',
    })
    expect(persistedAfterSwitch?.wireframeState?.pages.map((page) => page.pageId)).toEqual(
      savedPages.map((page) => page.pageId),
    )
    expect(container.textContent).toContain(originalName)
  })

  it('shows a compact expandable behavior preview and reveals the full list on demand', async () => {
    const base = seedFeatureCanvasProject()
    const handoff = base.featureGenerationHandoff!
    const manyBehaviorsProject: ProjectRecord = {
      ...base,
      featureGenerationHandoff: {
        ...handoff,
        seedNodes: [
          { id: 'root_proj_f13_demo', kind: 'project', parentId: null, title: 'InvoiceFlow' },
          {
            id: 'mod_tx',
            kind: 'module',
            parentId: 'root_proj_f13_demo',
            title: 'Transactions',
          },
          {
            id: 'feat_add',
            kind: 'feature',
            parentId: 'mod_tx',
            title: 'Add transaction',
          },
          { id: 'sub_amount', kind: 'subfeature', parentId: 'feat_add', title: 'Enter amount' },
          {
            id: 'sub_category',
            kind: 'subfeature',
            parentId: 'feat_add',
            title: 'Select category',
          },
          {
            id: 'sub_note',
            kind: 'subfeature',
            parentId: 'feat_add',
            title: 'Add transaction note',
          },
          { id: 'sub_date', kind: 'subfeature', parentId: 'feat_add', title: 'Pick date' },
          {
            id: 'sub_currency',
            kind: 'subfeature',
            parentId: 'feat_add',
            title: 'Choose currency',
          },
        ],
      },
    }
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [manyBehaviorsProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService })
    await flushUi(14)

    const capabilityNode = container.querySelector<HTMLElement>('[data-node-kind="feature"]')
    expect(capabilityNode).not.toBeNull()
    expect(capabilityNode?.textContent).toContain('Add transaction')
    expect(capabilityNode?.textContent).toContain('Capability · 5 behaviors')
    expect(capabilityNode?.textContent).toContain('Enter amount')
    expect(capabilityNode?.textContent).toContain('Select category')
    expect(capabilityNode?.textContent).toContain('Add transaction note')
    expect(capabilityNode?.textContent).not.toContain('Pick date')
    expect(capabilityNode?.textContent).not.toContain('Choose currency')

    const viewAll = container.querySelector<HTMLButtonElement>(
      'button[aria-label="View all 5 behaviors of Add transaction"]',
    )
    expect(viewAll).not.toBeNull()
    await clickElement(viewAll)
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog?.textContent).toContain('Behaviors of Add transaction')
    expect(dialog?.textContent).toContain('Pick date')
    expect(dialog?.textContent).toContain('Choose currency')

    const lastBehavior = Array.from(
      dialog?.querySelectorAll<HTMLButtonElement>('button') ?? [],
    ).find((button) => button.textContent?.includes('Choose currency'))
    await clickElement(lastBehavior ?? null)
    await flushUi(3)
    expect(container.textContent).toContain('Behavior details')
    expect(
      Array.from(container.querySelectorAll('h3')).some((heading) =>
        heading.textContent?.includes('Choose currency'),
      ),
    ).toBe(true)
  })

  it('does not leave the save indicator stuck when the canvas changes during an in-flight save', async () => {
    const baseService = createMockProjectService()
    const seeded = seedFeatureCanvasProject()
    const initial = buildInitialCanvasStateFromHandoff(seeded)
    if (!initial) throw new Error('Expected a seeded canvas state')
    const featureCanvasState = {
      ...initial,
      hasInitialLayout: true,
      positions: Object.fromEntries(
        initial.nodes.map((node, index) => [node.id, { x: index * 10, y: index * 10 }]),
      ),
    }
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: [{ ...seeded, featureCanvasState }],
    })

    let releaseFirstSave: (() => void) | null = null
    let saveCalls = 0
    const projectService: ProjectService = {
      ...baseService,
      async saveFeatureCanvas(request) {
        saveCalls += 1
        if (saveCalls === 1) {
          await new Promise<void>((resolve) => {
            releaseFirstSave = resolve
          })
        }
        return baseService.saveFeatureCanvas(request)
      },
    }

    await renderFeatureCanvasRoute({ projectService })

    // Dirty a canvas field and let the debounced save start.
    await act(async () => {
      useFeatureCanvasStore.getState().toggleCollapseNode('mod_auth')
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700))
    })
    expect(saveCalls).toBe(1)
    expect(useFeatureCanvasStore.getState().saveStatus).toBe('saving')

    // A viewport change lands while the first save is still in flight.
    await act(async () => {
      useFeatureCanvasStore.getState().setViewport({ x: 10, y: 20, zoom: 0.9 })
    })
    await act(async () => {
      releaseFirstSave?.()
      await new Promise((resolve) => setTimeout(resolve, 60))
    })

    // The newer state must schedule another save instead of hanging on "Saving...".
    expect(useFeatureCanvasStore.getState().saveStatus).toBe('dirty')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 900))
    })
    expect(saveCalls).toBeGreaterThanOrEqual(2)
    expect(useFeatureCanvasStore.getState().saveStatus).toBe('saved')
  })
})
