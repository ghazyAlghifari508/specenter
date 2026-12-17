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
import { validateHierarchy } from '@/features/feature-canvas/domain/hierarchy-validation'
import { useFeatureCanvasStore } from '@/features/feature-canvas/store/feature-canvas-store'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'
import { ThemeProvider } from '@/lib/theme'
import type { ProjectRecord } from '@/schemas/project'
import { PlanningStageGuard } from '@/features/planning-reference/planning-reference-page'
import { ToastProvider } from '@/components/ui/toast'
import { createMockPrdGenerationService } from '@/services/mock/prd-generation'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { PrdGenerationOutcome, PrdGenerationService } from '@/services/prd-generation'
import type { ProjectService } from '@/services/projects'
import { createMockTechStackService } from '@/services/mock/tech-stack'
import type { TechStackService } from '@/services/tech-stack'
import { useMockSessionStore } from '@/stores/mock-session'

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

async function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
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
    /** Wraps the editable canvas in the completed-planning guard, like the app route does. */
    withPlanningBoundary?: boolean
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
    const featuresRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/features',
      component: () => {
        const { projectId } = featuresRoute.useParams()
        if (options.withPlanningBoundary) {
          return (
            <PlanningStageGuard
              projectId={projectId}
              stage="features"
              projectService={options.projectService}
            />
          )
        }
        return (
          <FeatureCanvasPage
            projectId={projectId}
            projectService={options.projectService}
            techStackService={options.techStackService}
            prdGenerationService={options.prdService}
            prdDelayMs={options.prdDelayMs ?? 0}
            simulatePrdOutcome={options.simulatePrdOutcome}
            planTier={options.planTier}
            referenceMode={options.referenceMode}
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
    return { router }
  }

  it('renders the Scope Map by default and switches to the Explorer', async () => {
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

    // Map is the default view: React Flow canvas renders, Explorer does not.
    expect(container.querySelector('.react-flow__node')).not.toBeNull()
    expect(container.querySelector('[data-testid="scope-explorer"]')).toBeNull()
    expect(container.querySelector('button[aria-label="Show hierarchy outline"]')).toBeNull()
    expect(findButtonByText(container, 'Undo')).toBeNull()
    expect(findButtonByText(container, 'Redo')).toBeNull()
    expect(findButtonByText(container, 'Save changes')).toBeNull()

    // Switch to Explorer: module navigation + feature rows over the same hierarchy.
    const explorerToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Explorer')
    await clickElement(explorerToggle ?? null)
    await flushUi(4)
    const explorer = container.querySelector('[data-testid="scope-explorer"]')
    expect(explorer).not.toBeNull()
    expect(explorer?.textContent).toContain('Authentication')
    expect(explorer?.textContent).toContain('Billing')
    expect(container.querySelector('.react-flow__node')).toBeNull()

    const passkeyButton = Array.from(explorer!.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.includes('Passkey check'),
    )
    await clickElement(passkeyButton ?? null)
    await flushUi(4)
    expect(container.textContent).toContain('subfeature details')
    expect(container.textContent).toContain('Passkey check')
    expect(findButtonByText(container, 'Save changes')).toBeNull()
    expect(container.querySelector('[data-testid="scope-explorer"]')).not.toBeNull()

    expect(findButtonByText(container, 'Edit with AI')).toBeNull()
    expect(
      document.body.querySelector('textarea[aria-label="Describe the feature change"]'),
    ).toBeNull()

    // Switch back to Map.
    const mapToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Map')
    await clickElement(mapToggle ?? null)
    await flushUi(6)
    expect(container.querySelector('.react-flow__node')).not.toBeNull()
    expect(container.querySelector('[data-testid="scope-explorer"]')).toBeNull()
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
    const techStackService = createMockTechStackService({ defaultDelayMs: 0 })
    const generateFeatures = vi.spyOn(techStackService, 'generateFeatures')

    const { router } = await renderFeatureCanvasRoute({
      projectService,
      prdService,
      techStackService,
    })

    expect(container.textContent).toContain('Some features need a valid parent')

    // Invalid hierarchy cannot pass to PRD generation. Recovery uses the feature generator.
    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(4)
    expect(container.textContent).toContain('Fix the invalid hierarchy')
    expect(findButtonByText(container, 'Apply fixes')).toBeNull()
    expect(router.state.location.pathname).toBe('/projects/proj_f13_demo/features')
    expect(container.textContent).toContain('Some features need a valid parent')

    await clickElement(findButtonByText(container, 'Regenerate hierarchy'))
    expect(generateFeatures).toHaveBeenCalledOnce()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300))
    })
    await flushUi(8)
    const regenerated = useFeatureCanvasStore.getState().canvasState!
    expect(regenerated.nodes.some((node) => node.id === 'feat_orphan')).toBe(false)
    expect(regenerated.nodes.some((node) => node.kind === 'module')).toBe(true)
    expect(validateHierarchy(regenerated.nodes).valid).toBe(true)
    expect(container.textContent).not.toContain('Some features need a valid parent')
    const savedProject = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: 'proj_f13_demo',
    })
    expect(savedProject?.featureCanvasState?.hierarchyRevision).toBe(regenerated.hierarchyRevision)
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
      prdDelayMs: 400,
    })
    await clickElement(findButtonByText(container, 'Generate Spec'))
    await flushUi(4)
    expect(router.state.location.pathname).toBe('/projects/proj_f13_demo/prd')
    expect(container.textContent).toContain('Generate the Spec from the confirmed project scope.')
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

  it('excludes a feature to Out of scope and restores it with the same identity', async () => {
    const seededProject = seedFeatureCanvasProject()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService })
    await flushUi(4)

    const explorerToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Explorer')
    await clickElement(explorerToggle ?? null)
    await flushUi(3)

    // Billing is the second module; its only feature is "Invoice builder".
    const billingNav = Array.from(container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Billing'),
    )
    await clickElement(billingNav ?? null)
    await flushUi(3)
    expect(container.textContent).toContain('Invoice builder')

    const menuTrigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="More actions for Invoice builder"]',
    )
    await clickElement(menuTrigger)
    await flushUi(4)
    const excludeItem = Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ).find((item) => item.textContent?.includes('Exclude from scope'))
    expect(excludeItem).toBeDefined()
    await clickElement(excludeItem ?? null)
    await flushUi(4)

    const reasonInput = document.body.querySelector<HTMLTextAreaElement>('#scope-exclude-reason')
    expect(reasonInput).not.toBeNull()
    await setInputValue(reasonInput!, 'Deferred to phase two')
    await flushUi(2)
    const confirmButton = Array.from(document.body.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Exclude from scope',
    )
    await clickElement(confirmButton ?? null)
    await flushUi(6)

    // Feature removed from the active scope; recorded under Out of scope.
    expect(container.querySelector('[data-scope-node-id="feat_inv"]')).toBeNull()
    const stateAfterExclude = useFeatureCanvasStore.getState().canvasState
    expect(stateAfterExclude?.nodes.some((n) => n.id === 'feat_inv')).toBe(false)
    expect(stateAfterExclude?.scopeExclusions[0]?.title).toBe('Invoice builder')
    expect(stateAfterExclude?.scopeExclusions[0]?.branchNodes.map((n) => n.id)).toContain(
      'feat_inv',
    )

    const boundariesNav = Array.from(container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Out of scope'),
    )
    await clickElement(boundariesNav ?? null)
    await flushUi(3)
    expect(container.textContent).toContain('Invoice builder')
    expect(container.textContent).toContain('Deferred to phase two')

    const restoreButton = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Restore to scope',
    )
    await clickElement(restoreButton ?? null)
    await flushUi(6)

    const stateAfterRestore = useFeatureCanvasStore.getState().canvasState
    expect(stateAfterRestore?.scopeExclusions).toEqual([])
    const restored = stateAfterRestore?.nodes.find((n) => n.id === 'feat_inv')
    expect(restored?.title).toBe('Invoice builder')
    expect(restored?.parentId).toBe('mod_billing')
    expect(container.querySelector('[data-scope-node-id="feat_inv"]')).not.toBeNull()
  })

  it('renders reference mode without mutation controls', async () => {
    const seededProject = seedFeatureCanvasProject()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seededProject] })
    const projectService = createMockProjectService()

    await renderFeatureCanvasRoute({ projectService, referenceMode: true })
    await flushUi(4)

    const explorerToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
    ).find((btn) => btn.textContent?.trim() === 'Explorer')
    await clickElement(explorerToggle ?? null)
    await flushUi(4)
    expect(container.querySelector('[data-testid="scope-explorer"]')).not.toBeNull()
    expect(findButtonByText(container, 'Generate Spec')).toBeNull()
    expect(findButtonByText(container, 'Add module')).toBeNull()
    expect(findButtonByText(container, 'Add feature')).toBeNull()
    expect(container.querySelector('select[aria-label^="Priority for"]')).toBeNull()
    expect(container.querySelector('button[aria-label^="More actions for"]')).toBeNull()
    expect(container.textContent).toContain('Out of scope')

    const boundariesNav = Array.from(container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Out of scope'),
    )
    await clickElement(boundariesNav ?? null)
    await flushUi(3)
    expect(container.textContent).toContain('No explicit exclusions yet.')
    expect(findButtonByText(container, 'Add exclusion')).toBeNull()
  })
})
