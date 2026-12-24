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
import { ToastProvider } from '@/components/ui/toast'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { useFeatureCanvasStore } from '@/features/feature-canvas/store/feature-canvas-store'
import { computeHierarchyRevision } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { resolveProjectWireframe } from '@/features/wireframe/domain/wireframe-migration'
import { WIREFRAME_DEVICE_VIEWPORTS } from '@/features/wireframe/domain/wireframe-schema'
import type { ProjectWireframeState } from '@/features/wireframe/domain/wireframe-schema'
import { ThemeProvider } from '@/lib/theme'
import { ProjectRecordSchema, type ProjectRecord } from '@/schemas/project'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-r4-ui',
  displayName: 'Nadia Patel',
  email: 'nadia@example.com',
  provider: 'google' as const,
}

const NOW = '2026-12-18T10:00:00.000Z'
const PROJECT_ID = 'proj_r4_ui'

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
  return (
    Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === text || button.textContent?.includes(text),
    ) ?? null
  )
}

function scopeToggles(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'))
}

function featureNodes(): FeatureHierarchyNode[] {
  return [
    {
      id: 'root_proj_r4_ui',
      kind: 'project',
      parentId: null,
      title: 'Helpdesk',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'feat_inbox',
      kind: 'feature',
      parentId: 'root_proj_r4_ui',
      title: 'Ticket inbox',
      description: '',
      priority: 'must-have',
      order: 1,
    },
    {
      id: 'feat_reports',
      kind: 'feature',
      parentId: 'root_proj_r4_ui',
      title: 'Support reports',
      description: '',
      priority: 'should-have',
      order: 2,
    },
  ]
}

function canonicalWireframe(): ProjectWireframeState {
  return {
    projectId: PROJECT_ID,
    revision: 'wire_canonical',
    layoutRevision: 1,
    sourceRevision: 'scope',
    applicability: 'applicable',
    notApplicableReason: '',
    pages: [
      {
        pageId: 'page_tickets',
        sourceRevision: 'scope',
        name: 'Ticket Inbox',
        slug: '/tickets',
        title: 'Ticket Inbox | Helpdesk',
        description: 'Browse support tickets across the workspace.',
        parentPageId: null,
        order: 0,
        linkedFeatureIds: ['feat_inbox'],
        layout: 'table-list',
        sectionLayouts: [
          {
            sectionId: 'sec_search',
            title: 'Search and filters',
            linkedFeatureIds: ['feat_inbox'],
            layoutType: 'form',
            content: { description: 'Search tickets.', placeholder: { rows: 3 } },
            order: 0,
            manuallyEdited: false,
          },
          {
            sectionId: 'sec_list',
            title: 'Ticket list',
            linkedFeatureIds: ['feat_inbox'],
            layoutType: 'table-list',
            content: { description: 'Ticket list.', placeholder: { rows: 4 } },
            order: 1,
            manuallyEdited: false,
          },
        ],
        manuallyEdited: false,
        device: 'desktop',
        position: { x: 96, y: 96 },
        updatedAt: NOW,
      },
      {
        pageId: 'page_reports',
        sourceRevision: 'scope',
        name: 'Reports',
        slug: '/reports',
        title: 'Reports | Helpdesk',
        description: 'Support volume trends.',
        parentPageId: 'page_tickets',
        order: 1,
        linkedFeatureIds: ['feat_reports'],
        layout: 'reporting',
        sectionLayouts: [
          {
            sectionId: 'sec_volume',
            title: 'Ticket volume',
            linkedFeatureIds: ['feat_reports'],
            layoutType: 'table-list',
            content: { description: 'Volume trends.', placeholder: { rows: 5 } },
            order: 0,
            manuallyEdited: false,
          },
        ],
        manuallyEdited: false,
        device: 'desktop',
        position: { x: 500, y: 96 },
        updatedAt: NOW,
      },
    ],
    positions: {
      page_tickets: { x: 96, y: 96 },
      page_reports: { x: 2000, y: 1200 },
    },
    canvasState: {},
    conflicts: [],
    generatorVersion: 2,
    updatedAt: NOW,
  }
}

function seedProject(options: { wireframeState?: ProjectWireframeState } = {}): ProjectRecord {
  const nodes = featureNodes()
  return ProjectRecordSchema.parse({
    id: PROJECT_ID,
    ownerId: TEST_USER.id,
    name: 'Helpdesk',
    description: 'Support ticket workspace.',
    lifecycle: 'active',
    planningStage: 'features',
    isDraft: true,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    mainPreview: {
      kind: 'features',
      documentLabel: 'Feature Canvas',
      overviewHeading: 'Scope',
      featureItems: ['Ticket inbox', 'Support reports'],
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    confirmedDiscovery: {
      projectId: PROJECT_ID,
      projectName: 'Helpdesk',
      ideaText: 'Support ticket workspace.',
      categoryKey: 'generic',
      analysisSummary: 'Confirmed requirements.',
      items: [],
      confirmedAt: NOW,
    },
    featureCanvasState: {
      projectId: PROJECT_ID,
      hierarchyRevision: computeHierarchyRevision(nodes),
      discoveryRevision: 'disc_r4',
      stackRevision: 'stack_r4',
      nodes,
      positions: {},
      hasInitialLayout: true,
      collapsedIds: [],
      viewport: null,
      scopeExclusions: [],
      updatedAt: NOW,
    },
    wireframeState: options.wireframeState ?? canonicalWireframe(),
  })
}

describe('R4 Wireframe workspace UI', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    clearMockProjectLibrary()
    useFeatureCanvasStore.getState().resetCanvasStore()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })

    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return 1200
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 800
      },
    })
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
    document.body.innerHTML = ''
    useFeatureCanvasStore.getState().resetCanvasStore()
    clearMockProjectLibrary()
    Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
    Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight')
    vi.restoreAllMocks()
  })

  async function renderWireframeRoute(options: {
    projectService: ProjectService
    referenceMode?: boolean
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
        return (
          <FeatureCanvasPage
            projectId={projectId}
            projectService={options.projectService}
            referenceMode={options.referenceMode}
          />
        )
      },
    })
    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div data-testid="app-library-stub">Projects Library</div>,
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([featuresRoute, appRoute]),
      history: createMemoryHistory({
        initialEntries: [`/projects/${PROJECT_ID}/features`],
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
    await flushUi(12)
  }

  async function enterWireframe() {
    const toggle = scopeToggles(container).find(
      (button) => button.textContent?.trim() === 'Wireframe',
    )
    await clickElement(toggle ?? null)
    await flushUi(8)
  }

  it('maps wireframe-owned screens to composed frames and supports selection, pan, zoom, and responsive device layout', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedProject()] })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    const canvas = container.querySelector<HTMLElement>('[data-testid="wireframe-canvas"]')
    expect(canvas).not.toBeNull()
    expect(canvas?.className).toContain('wireframe-canvas-surface')
    expect(canvas?.querySelector('[data-testid="adaptive-grid-background"]')).not.toBeNull()

    const frames = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="wireframe-frame"]'),
    )
    expect(frames.map((frame) => frame.dataset.frameId)).toEqual(['page_tickets', 'page_reports'])
    expect(frames.map((frame) => frame.dataset.layout)).toEqual(['table-list', 'reporting'])

    const ticketsFrame = frames[0]
    const header = ticketsFrame?.querySelector<HTMLElement>(
      '[data-testid="wireframe-header-page_tickets"]',
    )
    const surface = ticketsFrame?.querySelector<HTMLElement>(
      '[data-testid="wireframe-surface-page_tickets"]',
    )
    expect(header?.textContent).toContain('Ticket Inbox')
    expect(header?.textContent).toContain('/tickets')
    expect(surface?.contains(header ?? null)).toBe(false)
    expect(surface?.style.width).toBe(`${WIREFRAME_DEVICE_VIEWPORTS.desktop.width}px`)
    expect(surface?.style.height).toBe(`${WIREFRAME_DEVICE_VIEWPORTS.desktop.height}px`)
    expect(surface?.className).toContain('bg-white')

    const sectionIds = Array.from(
      surface?.querySelectorAll<HTMLElement>('[data-wireframe-section-id]') ?? [],
    ).map((section) => section.dataset.wireframeSectionId)
    expect(sectionIds).toEqual(['sec_search', 'sec_list'])
    expect(
      surface
        ?.querySelector<HTMLElement>('[data-testid="wireframe-section-sec_list"]')
        ?.getAttribute('data-layout-type'),
    ).toBe('table-list')
    expect(
      surface?.querySelector<HTMLElement>('[data-testid="wireframe-section-sec_list"]')
        ?.textContent,
    ).toContain('Ticket list')

    // Selecting the frame surface opens the right inspector bound to page metadata.
    await clickElement(surface ?? null)
    await flushUi(3)
    expect(surface?.className).toContain('border-accent')
    const inspector = container.querySelector<HTMLElement>('aside[aria-label="Page inspector"]')
    expect(inspector).not.toBeNull()
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-name')?.value).toBe(
      'Ticket Inbox',
    )
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-slug')?.value).toBe(
      '/tickets',
    )
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-title')?.value).toBe(
      'Ticket Inbox | Helpdesk',
    )
    expect(container.querySelector<HTMLTextAreaElement>('#wireframe-page-description')?.value).toBe(
      'Browse support tickets across the workspace.',
    )
    expect(findButtonByText(inspector ?? container, 'Page Settings')).toBeNull()

    // Frame label and surface share one world transform; zoom and hand pan update it.
    const world = canvas?.querySelector<HTMLElement>(':scope > div[style*="transform"]')
    expect(world).not.toBeNull()
    const initialTransform = world?.style.transform ?? ''
    expect(initialTransform).toContain('scale(')
    expect(initialTransform).toContain('translate(')

    const zoomPercent = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Zoom level presets"]',
    )
    const initialZoomLabel = zoomPercent?.textContent
    await clickElement(container.querySelector('button[aria-label="Zoom in"]'))
    await flushUi(2)
    expect(world?.style.transform).not.toBe(initialTransform)
    expect(zoomPercent?.textContent).not.toBe(initialZoomLabel)

    const beforePan = world?.style.transform ?? ''
    await clickElement(container.querySelector('button[aria-label="Hand tool"]'))
    expect(canvas?.dataset.toolMode).toBe('pan')
    await act(async () => {
      canvas?.dispatchEvent(
        new MouseEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 200,
          clientY: 200,
        }),
      )
      canvas?.dispatchEvent(
        new MouseEvent('pointermove', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 260,
          clientY: 230,
        }),
      )
      canvas?.dispatchEvent(
        new MouseEvent('pointerup', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 260,
          clientY: 230,
        }),
      )
    })
    expect(world?.style.transform).not.toBe(beforePan)
    expect(world?.style.transform).toContain('translate(')

    // Device controls resize the selected frame and adapt structure instead of
    // regenerating content.
    await clickElement(container.querySelector('button[aria-label="Select tool"]'))
    expect(
      container.querySelector<HTMLButtonElement>('button[aria-label="Tablet preview"]')?.disabled,
    ).toBe(false)
    await clickElement(container.querySelector('button[aria-label="Tablet preview"]'))
    await flushUi(2)
    expect(ticketsFrame?.dataset.device).toBe('tablet')
    expect(surface?.style.width).toBe(`${WIREFRAME_DEVICE_VIEWPORTS.tablet.width}px`)
    expect(surface?.style.height).toBe('1144px')
    expect(
      surface
        ?.querySelector<HTMLElement>('[data-testid="wireframe-section-sec_list"]')
        ?.getAttribute('data-layout-type'),
    ).toBe('table-list')

    await clickElement(container.querySelector('button[aria-label="Mobile preview"]'))
    await flushUi(2)
    expect(ticketsFrame?.dataset.device).toBe('mobile')
    expect(surface?.style.width).toBe(`${WIREFRAME_DEVICE_VIEWPORTS.mobile.width}px`)
    expect(surface?.style.height).toBe('1024px')
    expect(surface?.querySelector('aside')).toBeNull()
    expect(
      surface
        ?.querySelector<HTMLElement>('[data-testid="wireframe-section-sec_list"]')
        ?.getAttribute('data-layout-type'),
    ).toBe('table-list')

    // Blank select-mode canvas clears selection and closes the inspector.
    await clickElement(container.querySelector('button[aria-label="Select tool"]'))
    await act(async () => {
      canvas?.dispatchEvent(
        new MouseEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 10,
          clientY: 10,
        }),
      )
    })
    await flushUi(2)
    expect(container.querySelector('aside[aria-label="Page inspector"]')).toBeNull()

    await flushUi(75)
    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: PROJECT_ID,
    })
    const persistedTickets = persisted?.wireframeState?.pages.find(
      (page) => page.pageId === 'page_tickets',
    )
    expect(persistedTickets?.device).toBe('mobile')
    expect(
      persistedTickets?.sectionLayouts.find((section) => section.sectionId === 'sec_list')
        ?.layoutType,
    ).toBe('table-list')
    expect(persisted?.designGenerationResult).toBeUndefined()
  })

  it('opens at a readable initial focus and only fits all frames on explicit request', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedProject()] })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    const canvas = container.querySelector<HTMLElement>('[data-testid="wireframe-canvas"]')
    const world = canvas?.querySelector<HTMLElement>(':scope > div[style*="transform"]')
    const parseScale = (transform: string) =>
      Number(/scale\(([^)]+)\)/.exec(transform)?.[1] ?? Number.NaN)
    const initialTransform = world?.style.transform ?? ''
    const initialScale = parseScale(initialTransform)
    expect(Number.isFinite(initialScale)).toBe(true)
    expect(initialScale).toBeGreaterThan(0.5)
    expect(initialScale).toBeLessThanOrEqual(1.25)

    await clickElement(container.querySelector('button[aria-label="Fit canvas to view"]'))
    await flushUi(3)
    const fitScale = parseScale(world?.style.transform ?? '')
    expect(fitScale).toBeLessThan(initialScale)
  })

  it('restores a valid saved viewport without overwriting it on mount', async () => {
    const base = seedProject()
    const migrated = resolveProjectWireframe({ project: base }).state!
    const savedViewport = {
      x: 42,
      y: -18,
      zoom: 0.8,
      canvasWidth: 1200,
      canvasHeight: 800,
    }
    const wireframeState: ProjectWireframeState = {
      ...migrated,
      canvasState: { viewport: savedViewport, selectedPageId: null },
    }
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: [seedProject({ wireframeState })],
    })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    const canvas = container.querySelector<HTMLElement>('[data-testid="wireframe-canvas"]')
    const world = canvas?.querySelector<HTMLElement>(':scope > div[style*="transform"]')
    expect(world?.style.transform).toContain('translate(42px, -18px)')
    expect(world?.style.transform).toContain('scale(0.8)')

    await flushUi(40)
    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: PROJECT_ID,
    })
    expect(persisted?.wireframeState?.canvasState.viewport).toEqual(savedViewport)
  })

  it('shows read-only section details without exposing structure editing', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedProject()] })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    const ticketsSurface = container.querySelector<HTMLElement>(
      '[data-testid="wireframe-surface-page_tickets"]',
    )
    await clickElement(ticketsSurface ?? null)
    await flushUi(2)
    const listSection = container.querySelector<HTMLElement>(
      '[data-testid="wireframe-section-sec_list"]',
    )
    await clickElement(listSection ?? null)
    await flushUi(2)

    expect(container.querySelector('[data-testid="wireframe-section-editor"]')).toBeNull()
    expect(findButtonByText(container, 'Add section')).toBeNull()
    expect(findButtonByText(container, 'Delete section')).toBeNull()
    expect(findButtonByText(container, 'Move up')).toBeNull()
    expect(findButtonByText(container, 'Page Settings')).toBeNull()
    expect(container.querySelector<HTMLInputElement>('#wireframe-page-name')?.readOnly).toBe(true)

    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: PROJECT_ID,
    })
    expect(persisted?.wireframeState?.pages.map((page) => page.pageId)).toEqual([
      'page_tickets',
      'page_reports',
    ])
  })

  it('does not expose page deletion while keeping Scope features intact', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedProject()] })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    const reportsSurface = container.querySelector<HTMLElement>(
      '[data-testid="wireframe-surface-page_reports"]',
    )
    await clickElement(reportsSurface ?? null)
    await flushUi(2)
    expect(findButtonByText(container, 'Page Settings')).toBeNull()
    expect(container.querySelectorAll('[data-testid="wireframe-frame"]')).toHaveLength(2)

    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: PROJECT_ID,
    })
    expect(persisted?.wireframeState?.pages.map((page) => page.pageId)).toEqual([
      'page_tickets',
      'page_reports',
    ])
    expect(persisted?.featureCanvasState?.nodes.map((node) => node.id)).toContain('feat_inbox')
    expect(persisted?.featureCanvasState?.nodes.map((node) => node.id)).toContain('feat_reports')
  })

  it('does not expose section add or delete controls in Wireframe', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedProject()] })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    const ticketsSurface = container.querySelector<HTMLElement>(
      '[data-testid="wireframe-surface-page_tickets"]',
    )
    await clickElement(ticketsSurface ?? null)
    await flushUi(2)
    expect(findButtonByText(container, 'Add section')).toBeNull()
    expect(findButtonByText(container, 'Delete section')).toBeNull()
    expect(container.querySelector('[data-testid="wireframe-section-editor"]')).toBeNull()
    const sections = Array.from(
      ticketsSurface?.querySelectorAll<HTMLElement>('[data-wireframe-section-id]') ?? [],
    )
    expect(sections).toHaveLength(2)
  })
})
