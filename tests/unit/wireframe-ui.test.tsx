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
import type { ProjectSitemapState, SitemapPage } from '@/features/sitemap/domain/sitemap-schema'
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
import { useMockSessionStore } from '@/stores/mock-session'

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

async function blurElement(el: HTMLElement) {
  await act(async () => {
    el.focus()
    el.blur()
  })
  await flushUi(1)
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

function sitemapPages(): SitemapPage[] {
  return [
    {
      id: 'page_tickets',
      parentPageId: null,
      name: 'Ticket Inbox',
      slug: '/tickets',
      title: 'Ticket Inbox | Helpdesk',
      description: 'Browse support tickets across the workspace.',
      sections: [
        {
          id: 'sec_search',
          title: 'Search and filters',
          linkedFeatureIds: ['feat_inbox'],
          order: 0,
        },
        {
          id: 'sec_list',
          title: 'Ticket list',
          linkedFeatureIds: ['feat_inbox'],
          order: 1,
        },
      ],
      linkedFeatureIds: ['feat_inbox'],
      order: 0,
    },
    {
      id: 'page_reports',
      parentPageId: 'page_tickets',
      name: 'Reports',
      slug: '/reports',
      title: 'Reports | Helpdesk',
      description: 'Support volume and resolution trends.',
      sections: [
        {
          id: 'sec_volume',
          title: 'Ticket volume',
          linkedFeatureIds: ['feat_reports'],
          order: 0,
        },
      ],
      linkedFeatureIds: ['feat_reports'],
      order: 1,
    },
  ]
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

function seedProject(
  options: { sitemapState?: ProjectSitemapState; wireframeState?: ProjectWireframeState } = {},
): ProjectRecord {
  const nodes = featureNodes()
  const sitemapState: ProjectSitemapState = options.sitemapState ?? {
    projectId: PROJECT_ID,
    revision: 'map_legacy',
    sourceHierarchyRevision: computeHierarchyRevision(nodes),
    applicability: 'applicable',
    notApplicableReason: '',
    pages: sitemapPages(),
    positions: {},
    hasInitialLayout: true,
    viewport: null,
    generatorVersion: 2,
    updatedAt: NOW,
  }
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
    sitemapState,
    ...(options.wireframeState ? { wireframeState: options.wireframeState } : {}),
  })
}

describe('R4 Wireframe workspace UI', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    clearMockProjectLibrary()
    useFeatureCanvasStore.getState().resetCanvasStore()
    useMockSessionStore.getState().signInMock(TEST_USER, { onboardingStatus: 'completed' })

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

    // Selecting the frame surface opens the right inspector bound to Sitemap metadata.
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

  it('edits section layout, copy, name, and order through canonical artifacts and persists defaults', async () => {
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

    const editor = container.querySelector<HTMLElement>('[data-testid="wireframe-section-editor"]')
    expect(editor).not.toBeNull()
    expect(container.querySelector<HTMLInputElement>('#wireframe-section-title')?.value).toBe(
      'Ticket list',
    )

    // Layout preference is wireframe-owned and changes the rendered structure.
    const layoutTrigger = editor?.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="listbox"]',
    )
    await clickElement(layoutTrigger ?? null)
    await flushUi(2)
    const reportingOption = Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((option) => option.textContent?.trim() === 'Reporting')
    await clickElement(reportingOption ?? null)
    await flushUi(2)
    expect(listSection?.getAttribute('data-layout-type')).toBe('reporting')

    // Placeholder copy is also wireframe-owned and rendered inside the frame.
    const copyInput = container.querySelector<HTMLTextAreaElement>('#wireframe-section-copy')
    expect(copyInput).not.toBeNull()
    await setInputValue(copyInput!, 'Ticket trends and resolution metrics.')
    await blurElement(copyInput!)
    await flushUi(2)
    expect(listSection?.textContent).toContain('Ticket trends and resolution metrics.')
    expect(listSection?.getAttribute('data-layout-type')).toBe('reporting')

    // Section rename goes through canonical Sitemap and keeps manual wireframe content.
    const titleInput = container.querySelector<HTMLInputElement>('#wireframe-section-title')
    await setInputValue(titleInput!, 'Ticket metrics')
    await act(async () => {
      titleInput!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await flushUi(4)
    expect(listSection?.textContent).toContain('Ticket metrics')
    expect(listSection?.textContent).toContain('Ticket trends and resolution metrics.')
    expect(listSection?.getAttribute('data-layout-type')).toBe('reporting')

    // Reorder goes through canonical Sitemap and keeps stable section ids.
    const moveUp = findButtonByText(editor ?? container, 'Move up')
    expect(moveUp?.disabled).toBe(false)
    await clickElement(moveUp)
    await flushUi(4)
    const orderedIds = Array.from(
      ticketsSurface?.querySelectorAll<HTMLElement>('[data-wireframe-section-id]') ?? [],
    ).map((section) => section.dataset.wireframeSectionId)
    expect(orderedIds).toEqual(['sec_list', 'sec_search'])
    expect(listSection?.textContent).toContain('Ticket trends and resolution metrics.')
    expect(findButtonByText(editor ?? container, 'Move up')?.disabled).toBe(true)

    await flushUi(78)
    const savedAfterEdits = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: PROJECT_ID,
    })
    const savedWireframePage = savedAfterEdits?.wireframeState?.pages.find(
      (page) => page.pageId === 'page_tickets',
    )
    const savedOrderedSections = [...(savedWireframePage?.sectionLayouts ?? [])].sort(
      (a, b) => a.order - b.order || a.sectionId.localeCompare(b.sectionId),
    )
    expect(savedOrderedSections.map((section) => section.sectionId)).toEqual([
      'sec_list',
      'sec_search',
    ])
    expect(savedOrderedSections[0]?.title).toBe('Ticket metrics')
    const savedManualSection = savedWireframePage?.sectionLayouts.find(
      (section) => section.sectionId === 'sec_list',
    )
    expect(savedManualSection?.layoutType).toBe('reporting')
    expect(savedManualSection?.content.description).toBe('Ticket trends and resolution metrics.')
    expect(savedManualSection?.manuallyEdited).toBe(true)
    expect(savedWireframePage?.name).toBe('Ticket Inbox')

    // Restore default regenerates this section only and persists.
    await clickElement(findButtonByText(editor ?? container, 'Restore default'))
    await flushUi(3)
    expect(listSection?.getAttribute('data-layout-type')).toBe('table-list')
    expect(listSection?.textContent).not.toContain('Ticket trends and resolution metrics.')
    expect(listSection?.textContent).toContain('Ticket metrics')

    await flushUi(78)
    const savedAfterReset = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: PROJECT_ID,
    })
    const resetSection = savedAfterReset?.wireframeState?.pages
      .find((page) => page.pageId === 'page_tickets')
      ?.sectionLayouts.find((section) => section.sectionId === 'sec_list')
    expect(resetSection?.layoutType).toBe('table-list')
    expect(resetSection?.content.description).not.toBe('Ticket trends and resolution metrics.')
  })

  it('deletes the selected page through Page Settings without deleting Scope features or leaving selection behind', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedProject()] })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    // Root pages cannot be opened in Page Settings; child pages expose the real
    // R3 settings action, which is reused by the Wireframe inspector.
    const reportsSurface = container.querySelector<HTMLElement>(
      '[data-testid="wireframe-surface-page_reports"]',
    )
    await clickElement(reportsSurface ?? null)
    await flushUi(2)
    await clickElement(findButtonByText(container, 'Page Settings'))
    await flushUi(3)
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()

    await clickElement(findButtonByText(dialog ?? document.body, 'Delete page'))
    await flushUi(2)
    await clickElement(findButtonByText(dialog ?? document.body, 'Delete page'))
    await flushUi(6)

    expect(
      container.querySelector('[data-testid="wireframe-frame"][data-frame-id="page_reports"]'),
    ).toBeNull()
    expect(container.querySelector('aside[aria-label="Page inspector"]')).toBeNull()
    expect(container.querySelectorAll('[data-testid="wireframe-frame"]')).toHaveLength(1)

    await flushUi(78)
    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: PROJECT_ID,
    })
    expect(persisted?.wireframeState?.pages.map((page) => page.pageId)).toEqual(['page_tickets'])
    expect(persisted?.featureCanvasState?.nodes.map((node) => node.id)).toContain('feat_inbox')
    expect(persisted?.featureCanvasState?.nodes.map((node) => node.id)).toContain('feat_reports')
  })

  it('adds and deletes sections directly in Wireframe without a Sitemap workflow', async () => {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [seedProject()] })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    const ticketsSurface = container.querySelector<HTMLElement>(
      '[data-testid="wireframe-surface-page_tickets"]',
    )
    await clickElement(ticketsSurface ?? null)
    await flushUi(2)
    await clickElement(findButtonByText(container, 'Add section'))
    await flushUi(3)
    const sections = Array.from(
      ticketsSurface?.querySelectorAll<HTMLElement>('[data-wireframe-section-id]') ?? [],
    )
    expect(sections).toHaveLength(3)
    const newSectionId = sections[2]?.dataset.wireframeSectionId
    expect(newSectionId).toBeDefined()
    expect(container.querySelector('[data-testid="wireframe-section-editor"]')).not.toBeNull()

    await clickElement(findButtonByText(container, 'Delete section'))
    await flushUi(3)
    expect(
      Array.from(
        ticketsSurface?.querySelectorAll<HTMLElement>('[data-wireframe-section-id]') ?? [],
      ),
    ).toHaveLength(2)
  })

  it('shows an honest not-applicable state for API-only projects without fabricating frames', async () => {
    const notApplicable: ProjectSitemapState = {
      projectId: PROJECT_ID,
      revision: 'sitemap_na',
      sourceHierarchyRevision: computeHierarchyRevision(featureNodes()),
      applicability: 'not-applicable',
      notApplicableReason: 'This backend-only service has no user-facing pages.',
      pages: [],
      positions: {},
      hasInitialLayout: true,
      viewport: null,
      generatorVersion: 2,
      updatedAt: NOW,
    }
    seedMockProjectLibrary({
      ownerId: TEST_USER.id,
      projects: [seedProject({ sitemapState: notApplicable })],
    })
    const projectService = createMockProjectService()
    await renderWireframeRoute({ projectService })
    await enterWireframe()

    expect(container.textContent).toContain('Wireframe is not applicable')
    expect(container.textContent).toContain('This backend-only service has no user-facing pages.')
    expect(container.querySelectorAll('[data-testid="wireframe-frame"]')).toHaveLength(0)
    expect(container.querySelector('[data-testid="wireframe-canvas"]')).toBeNull()
  })
})
