// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import { ProjectRecordSchema } from '@/schemas/project'
import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeHierarchyRevision } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  commandAddWireframeSection,
  commandDeleteWireframePage,
  commandDeleteWireframeSection,
  commandRenameWireframeSection,
  commandReorderWireframeSection,
  commandResetWireframeSectionToDefault,
  commandSetWireframeDevice,
  commandUpdateWireframePageMeta,
  commandUpdateWireframeSectionContent,
  commandUpdateWireframeSectionLayout,
} from '@/features/wireframe/domain/wireframe-commands'
import { resolveProjectWireframe } from '@/features/wireframe/domain/wireframe-migration'
import {
  computeWireframeFitViewport,
  computeWireframePositions,
  getWireframePageBounds,
} from '@/features/wireframe/domain/wireframe-composer'
import {
  computeWireframeInitialFocusView,
  isWireframeViewportCompatible,
  WIREFRAME_MIN_ZOOM,
} from '@/features/wireframe/domain/wireframe-viewport'
import type { WireframePage } from '@/features/wireframe/domain/wireframe-schema'
import {
  buildWireframeSourceSnapshot,
  getSavedWireframeScreens,
} from '@/features/wireframe/domain/wireframe-source'
import type { ProjectWireframeState } from '@/features/wireframe/domain/wireframe-schema'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import { buildDesignScreensFromState } from '@/features/design/domain/design-generation'
import { resolveDesignDirection } from '@/features/design/domain/design-generation'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'

const OWNER_ID = 'user_wireframe_domain'
const NOW = '2026-12-18T10:00:00.000Z'

function confirmedDiscovery(projectId = 'proj_wire'): ConfirmedDiscoveryContext {
  return {
    projectId,
    projectName: 'Service Desk',
    ideaText: 'Support ticket workspace for product teams.',
    categoryKey: 'generic',
    analysisSummary: 'Confirmed requirements.',
    items: [],
    confirmedAt: NOW,
  }
}

function featureNodes(projectId = 'proj_wire'): FeatureHierarchyNode[] {
  return [
    {
      id: `root_${projectId}`,
      kind: 'project',
      parentId: null,
      title: 'Service Desk',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'mod_support',
      kind: 'module',
      parentId: `root_${projectId}`,
      title: 'Support',
      description: 'Support workflows.',
      priority: null,
      order: 1,
    },
    {
      id: 'feat_tickets',
      kind: 'feature',
      parentId: 'mod_support',
      title: 'Ticket Inbox',
      description: 'Browse support tickets.',
      priority: 'must-have',
      order: 1,
    },
    {
      id: 'sub_search',
      kind: 'subfeature',
      parentId: 'feat_tickets',
      title: 'Search and filters',
      description: '',
      priority: 'must-have',
      order: 1,
    },
    {
      id: 'sub_list',
      kind: 'subfeature',
      parentId: 'feat_tickets',
      title: 'Ticket list',
      description: '',
      priority: 'must-have',
      order: 2,
    },
    {
      id: 'mod_reporting',
      kind: 'module',
      parentId: `root_${projectId}`,
      title: 'Reporting',
      description: '',
      priority: null,
      order: 2,
    },
    {
      id: 'feat_reports',
      kind: 'feature',
      parentId: 'mod_reporting',
      title: 'Support Reports',
      description: 'Support volume trends.',
      priority: 'should-have',
      order: 1,
    },
  ]
}

function canvasState(projectId = 'proj_wire'): ProjectFeatureCanvasState {
  const nodes = featureNodes(projectId)
  return {
    projectId,
    hierarchyRevision: computeHierarchyRevision(nodes),
    discoveryRevision: 'disc',
    stackRevision: 'stack',
    nodes,
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    viewport: null,
    scopeExclusions: [],
    updatedAt: NOW,
  }
}

function legacyWireframe(): ProjectWireframeState {
  return {
    projectId: 'proj_wire',
    revision: 'wire_legacy',
    layoutRevision: 1,
    sourceRevision: 'map_legacy',
    applicability: 'applicable',
    notApplicableReason: '',
    pages: [
      {
        pageId: 'page_tickets',
        sourceRevision: 'map_legacy',
        layout: 'table-list',
        linkedFeatureIds: [],
        manuallyEdited: true,
        device: 'tablet',
        position: { x: 120, y: 140 },
        updatedAt: NOW,
        sectionLayouts: [
          {
            sectionId: 'sec_search',
            linkedFeatureIds: [],
            layoutType: 'form',
            content: { description: 'Custom search copy.', placeholder: { rows: 3 } },
            order: 0,
            manuallyEdited: true,
          },
          {
            sectionId: 'sec_list',
            linkedFeatureIds: [],
            layoutType: 'reporting',
            content: { description: 'Custom list copy.', placeholder: { rows: 4 } },
            order: 1,
            manuallyEdited: true,
          },
        ],
      },
      {
        pageId: 'page_reports',
        sourceRevision: 'map_legacy',
        parentPageId: 'page_tickets',
        layout: 'reporting',
        linkedFeatureIds: [],
        manuallyEdited: false,
        device: 'desktop',
        updatedAt: NOW,
        sectionLayouts: [
          {
            sectionId: 'sec_volume',
            linkedFeatureIds: [],
            layoutType: 'table-list',
            content: { description: 'Volume copy.', placeholder: { rows: 5 } },
            order: 0,
            manuallyEdited: false,
          },
        ],
      },
    ],
    positions: {
      page_tickets: { x: 120, y: 140 },
      page_reports: { x: 1400, y: 140 },
    },
    canvasState: {
      viewport: { x: 12, y: -8, zoom: 0.75, canvasWidth: 1200, canvasHeight: 800 },
      selectedPageId: 'page_tickets',
    },
    conflicts: [],
    generatorVersion: 1,
    updatedAt: NOW,
  }
}

function buildProject(
  overrides: Partial<ProjectRecord> & { id?: string; ownerId?: string } = {},
): ProjectRecord {
  const id = overrides.id ?? 'proj_wire'
  return ProjectRecordSchema.parse({
    id,
    ownerId: overrides.ownerId ?? OWNER_ID,
    name: 'Service Desk',
    description: 'Support ticket workspace.',
    lifecycle: 'active',
    planningStage: 'features',
    isDraft: true,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    mainPreview: { kind: 'features', documentLabel: 'Feature Canvas', overviewHeading: 'Scope' },
    acceptancePreview: null,
    taskGraphPreview: null,
    confirmedDiscovery: confirmedDiscovery(id),
    featureCanvasState: canvasState(id),
    ...overrides,
  })
}

beforeEach(() => {
  clearMockProjectLibrary()
})

afterEach(() => {
  clearMockProjectLibrary()
})

describe('Wireframe canonical screen model and scope derivation', () => {
  it('derives screens and sections directly from confirmed Scope', () => {
    const project = buildProject()
    const resolution = resolveProjectWireframe({
      project,
      canvasState: canvasState(),
      nowIso: NOW,
    })
    expect(resolution.insufficientReason).toBeNull()
    expect(resolution.needsPersistence).toBe(true)
    const state = resolution.state!
    expect(state.applicability).toBe('applicable')
    expect(state.pages.map((page) => page.name).sort()).toEqual(['Reporting', 'Support'])
    const support = state.pages.find((page) => page.name === 'Support')!
    expect(support.layout).toBe('table-list')
    expect(support.sectionLayouts.map((section) => section.title)).toEqual([
      'Search and filters',
      'Ticket list',
    ])
    expect(support.linkedFeatureIds).toEqual(['feat_tickets'])
    expect(support.slug).toBe('/support')
    expect(state.pages.some((page) => page.parentPageId === null)).toBe(true)
    expect(state.conflicts).toEqual([])
  })

  it('keeps API-only projects explicitly not applicable and does not invent screens', () => {
    const project = buildProject({
      confirmedDiscovery: {
        ...confirmedDiscovery(),
        ideaText: 'Backend-only REST API service for internal billing.',
      },
    })
    const resolution = resolveProjectWireframe({ project, canvasState: canvasState(), nowIso: NOW })
    expect(resolution.state?.applicability).toBe('not-applicable')
    expect(resolution.state?.pages).toEqual([])
    expect(resolution.state?.notApplicableReason).toContain('API-only')
  })
})

describe('Wireframe-owned page and section commands', () => {
  function canonicalState(): ProjectWireframeState {
    const project = buildProject({ wireframeState: legacyWireframe() })
    return resolveProjectWireframe({ project, canvasState: canvasState(), nowIso: NOW }).state!
  }

  it('edits page metadata, guards duplicate slugs, and keeps stable ids', () => {
    const state = canonicalState()
    const renamed = commandUpdateWireframePageMeta(state, {
      pageId: 'page_tickets',
      name: 'Support Queue',
      description: 'Manage support requests.',
    })
    expect(renamed.ok).toBe(true)
    expect(renamed.nextState?.pages[0]?.name).toBe('Support Queue')
    expect(renamed.nextState?.pages[0]?.slug).toBe('/tickets')

    const duplicateSlug = commandUpdateWireframePageMeta(renamed.nextState!, {
      pageId: 'page_reports',
      slug: '/tickets',
    })
    expect(duplicateSlug.ok).toBe(false)
    expect(duplicateSlug.error).toContain('already used')

    const emptyName = commandUpdateWireframePageMeta(state, {
      pageId: 'page_tickets',
      name: '   ',
    })
    expect(emptyName.ok).toBe(false)
  })

  it('adds, renames, reorders, resets, and deletes sections inside the owning page', () => {
    const state = canonicalState()
    const snapshot = buildWireframeSourceSnapshot(state, {
      confirmedDiscovery: confirmedDiscovery(),
      featureNodes: featureNodes(),
    })
    const added = commandAddWireframeSection(state, snapshot, {
      pageId: 'page_tickets',
      title: 'Saved views',
    })
    expect(added.ok).toBe(true)
    const addedId = added.createdSectionId!
    expect(addedId).toMatch(/^section_/)
    expect(added.nextState?.pages[0]?.sectionLayouts.map((section) => section.title)).toContain(
      'Saved views',
    )

    const renamed = commandRenameWireframeSection(added.nextState!, {
      pageId: 'page_tickets',
      sectionId: 'sec_list',
      title: 'Open ticket table',
    })
    expect(renamed.ok).toBe(true)
    const reordered = commandReorderWireframeSection(renamed.nextState!, {
      pageId: 'page_tickets',
      sectionId: addedId,
      direction: 'up',
    })
    expect(reordered.ok).toBe(true)
    expect(
      reordered.nextState?.pages[0]?.sectionLayouts
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((section) => section.sectionId),
    ).toEqual(['sec_search', addedId, 'sec_list'])

    const reset = commandResetWireframeSectionToDefault(
      reordered.nextState!,
      buildWireframeSourceSnapshot(reordered.nextState!),
      { pageId: 'page_tickets', sectionId: 'sec_list' },
    )
    expect(reset.ok).toBe(true)
    const resetSection = reset.nextState?.pages[0]?.sectionLayouts.find(
      (section) => section.sectionId === 'sec_list',
    )!
    expect(resetSection.title).toBe('Open ticket table')
    expect(resetSection.layoutType).toBe('table-list')

    const deleted = commandDeleteWireframeSection(reset.nextState!, {
      pageId: 'page_tickets',
      sectionId: addedId,
    })
    expect(deleted.ok).toBe(true)
    expect(deleted.nextState?.pages[0]?.sectionLayouts).toHaveLength(2)
  })

  it('edits section layout/content and device without changing unrelated content', () => {
    const state = canonicalState()
    const snapshot = buildWireframeSourceSnapshot(state)
    const content = commandUpdateWireframeSectionContent(state, {
      pageId: 'page_tickets',
      sectionId: 'sec_list',
      content: { description: 'Ticket trends and resolution metrics.' },
    })
    expect(content.ok).toBe(true)
    const layout = commandUpdateWireframeSectionLayout(content.nextState!, {
      pageId: 'page_tickets',
      sectionId: 'sec_list',
      layoutType: 'reporting',
    })
    expect(layout.ok).toBe(true)

    const revisionBeforeDevice = layout.nextState!.revision
    const layoutRevisionBefore = layout.nextState!.layoutRevision
    const device = commandSetWireframeDevice(layout.nextState!, {
      pageId: 'page_tickets',
      device: 'mobile',
    })
    expect(device.ok).toBe(true)
    expect(device.nextState?.pages[0]?.device).toBe('mobile')
    expect(device.nextState?.revision).toBe(revisionBeforeDevice)
    expect(device.nextState?.layoutRevision).toBe(layoutRevisionBefore + 1)
    expect(
      device.nextState?.pages[0]?.sectionLayouts.find((section) => section.sectionId === 'sec_list')
        ?.content.description,
    ).toBe('Ticket trends and resolution metrics.')
    expect(snapshot.pages.length).toBe(2)
  })

  it('removes child pages with descendants while keeping the root page and related Scope nodes', () => {
    const state = canonicalState()
    expect(commandDeleteWireframePage(state, 'page_tickets').ok).toBe(false)
    const deleted = commandDeleteWireframePage(state, 'page_reports')
    expect(deleted.ok).toBe(true)
    expect(deleted.nextState?.pages.map((page) => page.pageId)).toEqual(['page_tickets'])
    expect(deleted.nextState?.positions.page_reports).toBeUndefined()
    expect(featureNodes().map((node) => node.id)).toContain('feat_reports')
  })
})

describe('Wireframe persistence and generation context', () => {
  it('persists canonical wireframe edits and viewport across reloads via project service', async () => {
    const project = buildProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const service = createMockProjectService()
    const initial = resolveProjectWireframe({
      project,
      canvasState: canvasState(),
      nowIso: NOW,
    }).state!
    const edited = commandUpdateWireframeSectionContent(initial, {
      pageId: initial.pages[0]!.pageId,
      sectionId: initial.pages[0]!.sectionLayouts[0]!.sectionId,
      content: { description: 'Persisted custom copy.' },
    }).nextState!
    const withDevice = commandSetWireframeDevice(edited, {
      pageId: initial.pages[0]!.pageId,
      device: 'tablet',
    }).nextState!
    const revision = withDevice.revision

    const saved = await service.saveWireframe({
      ownerId: OWNER_ID,
      projectId: project.id,
      wireframeState: withDevice,
    })
    expect(saved.wireframeState?.pages[0]?.device).toBe('tablet')
    expect(saved.wireframeState?.pages[0]?.sectionLayouts[0]?.content.description).toBe(
      'Persisted custom copy.',
    )

    const viewport = { x: 12, y: -8, zoom: 0.75, canvasWidth: 1200, canvasHeight: 800 }
    const withViewport = await service.updateWireframeCanvas({
      ownerId: OWNER_ID,
      projectId: project.id,
      canvasState: { viewport },
    })
    expect(withViewport.wireframeState?.revision).toBe(revision)
    expect(withViewport.wireframeState?.canvasState.viewport).toEqual(viewport)

    const reloaded = await service.getProject({ ownerId: OWNER_ID, projectId: project.id })
    expect(reloaded?.wireframeState?.pages[0]?.name).toBe('Support')
    expect(reloaded?.wireframeState?.pages[0]?.sectionLayouts[0]?.content.description).toBe(
      'Persisted custom copy.',
    )
    expect(reloaded?.wireframeState?.canvasState.viewport).toEqual(viewport)
  })

  it('feeds saved wireframe screens and sections into Spec and Design generation', () => {
    const project = buildProject()
    const wireframeState: ProjectWireframeState = {
      projectId: project.id,
      revision: 'wire_feeds',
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
          title: 'Ticket Inbox',
          description: 'Browse support tickets.',
          parentPageId: null,
          order: 0,
          linkedFeatureIds: ['feat_tickets'],
          layout: 'table-list',
          sectionLayouts: [
            {
              sectionId: 'sec_search',
              title: 'Search and filters',
              linkedFeatureIds: ['sub_search'],
              layoutType: 'form',
              content: { description: '', placeholder: { rows: 3 } },
              order: 0,
              manuallyEdited: false,
            },
            {
              sectionId: 'sec_list',
              title: 'Ticket list',
              linkedFeatureIds: ['sub_list'],
              layoutType: 'reporting',
              content: { description: '', placeholder: { rows: 4 } },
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
          title: 'Reports',
          description: 'Support volume trends.',
          parentPageId: null,
          order: 1,
          linkedFeatureIds: ['feat_reports'],
          layout: 'reporting',
          sectionLayouts: [
            {
              sectionId: 'sec_volume',
              title: 'Ticket volume',
              linkedFeatureIds: [],
              layoutType: 'table-list',
              content: { description: '', placeholder: { rows: 5 } },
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
      positions: { page_tickets: { x: 96, y: 96 }, page_reports: { x: 500, y: 96 } },
      canvasState: {},
      conflicts: [],
      generatorVersion: 2,
      updatedAt: NOW,
    }
    const savedProject = { ...project, wireframeState }
    const screenNames = getSavedWireframeScreens(savedProject).map((screen) => screen.name)
    expect(screenNames).toEqual(expect.arrayContaining(['Ticket Inbox', 'Reports']))

    const built = buildAdaptivePrd({
      project: savedProject,
      canvasState: canvasState(),
      operationId: 'op_spec_screens',
      generatedAt: NOW,
    })
    const userFlow = built.handoff.sections.find((section) => section.id === 'sec_user_flow')!
    expect(userFlow.content).toContain('Saved wireframe screens')
    expect(userFlow.content).toContain('Ticket Inbox')
    expect(userFlow.content).toContain('Search and filters')
    expect(userFlow.content).toContain('Reports')

    const direction = resolveDesignDirection(savedProject)
    const screens = buildDesignScreensFromState({
      projectId: savedProject.id,
      featureCanvasState: canvasState(),
      criteria: [],
      platform: 'web',
      direction,
      nowIso: NOW,
      savedScreens: getSavedWireframeScreens(savedProject),
    })
    expect(screens.map((screen) => screen.name)).toEqual(
      expect.arrayContaining(['Ticket Inbox', 'Reports']),
    )
    const inbox = screens.find((screen) => screen.name === 'Ticket Inbox')!
    expect(inbox.html).toContain('Search and filters')
    expect(inbox.html).toContain('Ticket list')
  })
})

describe('Wireframe initial viewport framing', () => {
  function desktopPages(count: number): WireframePage[] {
    const pages: WireframePage[] = Array.from({ length: count }, (_, index) => ({
      pageId: `page_${index}`,
      sourceRevision: 'scope',
      name: `Screen ${index + 1}`,
      slug: `/screen-${index + 1}`,
      title: `Screen ${index + 1}`,
      description: '',
      parentPageId: index === 0 ? null : 'page_0',
      order: index,
      linkedFeatureIds: [],
      layout: 'table-list',
      device: 'desktop',
      sectionLayouts: [],
      manuallyEdited: false,
      updatedAt: NOW,
    }))
    const positions = computeWireframePositions(pages)
    return pages.map((page) => ({ ...page, position: positions[page.pageId] }))
  }

  function mobilePages(count: number): WireframePage[] {
    const mobile = desktopPages(count).map((page, index) => ({
      ...page,
      device: 'mobile' as const,
      layout: 'form' as const,
      sectionLayouts: [],
      order: index,
    }))
    const positions = computeWireframePositions(mobile)
    return mobile.map((page) => ({ ...page, position: positions[page.pageId] }))
  }

  function screenRect(
    bound: { x: number; y: number; width: number; height: number },
    view: { zoom: number; pan: { x: number; y: number } },
  ) {
    return {
      left: view.pan.x + bound.x * view.zoom,
      top: view.pan.y + bound.y * view.zoom,
      right: view.pan.x + (bound.x + bound.width) * view.zoom,
      bottom: view.pan.y + (bound.y + bound.height) * view.zoom,
    }
  }

  it('focuses the first readable desktop screen instead of shrinking the whole row to Fit All', () => {
    const pages = desktopPages(6).map((page, index) => ({
      ...page,
      position: { x: 96 + index * (1440 + 96), y: 96 },
    }))
    const bounds = pages.map((page) => getWireframePageBounds(page))
    const available = { width: 1200, height: 800 }
    const initial = computeWireframeInitialFocusView(bounds, available)
    const fit = computeWireframeFitViewport(pages, available.width, available.height)
    const firstRect = screenRect(bounds[0]!, initial)

    expect(initial.zoom).toBeGreaterThan(WIREFRAME_MIN_ZOOM)
    expect(initial.zoom).toBeGreaterThan(fit.zoom * 1.5)
    expect(firstRect.left).toBeGreaterThanOrEqual(48)
    expect(firstRect.top).toBeGreaterThanOrEqual(48)
    expect(firstRect.right).toBeLessThanOrEqual(available.width - 48)
    expect(firstRect.bottom).toBeLessThanOrEqual(available.height - 48)
  })

  it('shows two mobile screens when both fit at a readable zoom and adapts to viewport size', () => {
    const pages = mobilePages(2)
    const bounds = pages.map((page) => getWireframePageBounds(page))
    const initial = computeWireframeInitialFocusView(bounds, { width: 1200, height: 800 })
    const first = screenRect(bounds[0]!, initial)
    const second = screenRect(bounds[1]!, initial)
    expect(first.left).toBeGreaterThanOrEqual(48)
    expect(second.right).toBeLessThanOrEqual(1200 - 48)
    expect(initial.zoom).toBeGreaterThanOrEqual(0.5)

    const smaller = computeWireframeInitialFocusView(bounds, { width: 800, height: 600 })
    const larger = computeWireframeInitialFocusView(bounds, { width: 1600, height: 1000 })
    expect(smaller.zoom).toBeLessThan(larger.zoom)
    expect(larger.zoom).toBeLessThanOrEqual(1.25)
  })

  it('validates saved viewports and detects incompatible canvas dimensions', () => {
    const viewport = { x: 12, y: -8, zoom: 0.75, canvasWidth: 1200, canvasHeight: 800 }
    expect(isWireframeViewportCompatible(viewport, { width: 1100, height: 760 })).toBe(true)
    expect(isWireframeViewportCompatible(viewport, { width: 400, height: 300 })).toBe(false)
    expect(
      isWireframeViewportCompatible(
        { ...viewport, zoom: Number.NaN },
        { width: 1200, height: 800 },
      ),
    ).toBe(false)
    expect(
      isWireframeViewportCompatible(
        { x: 0, y: 0, zoom: -1, canvasWidth: 1200, canvasHeight: 800 },
        { width: 1200, height: 800 },
      ),
    ).toBe(false)
    expect(
      isWireframeViewportCompatible(
        { x: 0, y: 0, zoom: 0.5, canvasWidth: Number.POSITIVE_INFINITY, canvasHeight: 800 },
        { width: 1200, height: 800 },
      ),
    ).toBe(false)
    expect(
      isWireframeViewportCompatible(
        { x: 0, y: 0, zoom: 0.5, canvasWidth: 1200, canvasHeight: 800 },
        { width: 1200, height: 800 },
      ),
    ).toBe(true)
  })
})
