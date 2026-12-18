// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildFeatureSeedNodes } from '@/features/tech-stack/content/recommendation-fixtures'
import {
  computeHierarchyRevision,
  type FeatureHierarchyNode,
  type ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  commandAddSection,
  commandApplySitemapAutoLayout,
  commandCommitSitemapLayout,
  commandDeletePage,
  commandDeleteSection,
  commandReorderPage,
  commandRenameSection,
  commandReorderSection,
  commandReparentPage,
  commandSetSitemapViewport,
  commandUpdatePageMeta,
} from '@/features/sitemap/domain/sitemap-commands'
import { generateSitemapFromScope } from '@/features/sitemap/domain/sitemap-generator'
import { resolveSitemapPositions } from '@/features/sitemap/domain/sitemap-selectors'
import type { ProjectSitemapState } from '@/features/sitemap/domain/sitemap-schema'
import { validateSitemap } from '@/features/sitemap/domain/sitemap-validation'
import {
  computeSitemapLayoutPositions,
  SITEMAP_NODE_WIDTH,
} from '@/features/sitemap/layout/sitemap-layout'
import {
  computeSitemapBounds,
  computeSitemapFitViewport,
  computeSitemapInitialViewport,
  getSitemapReadableZoom,
  isSitemapViewportRestorable,
  isSitemapViewportValid,
} from '@/features/sitemap/domain/sitemap-viewport'
import {
  buildWireframeSourceSnapshot,
  getProjectWireframeSource,
  resolveWireframePageSelection,
} from '@/features/sitemap/domain/wireframe-source'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'

const OWNER_ID = 'user_r3_sitemap'
const NOW = '2026-12-17T10:00:00.000Z'

function confirmed(options: {
  projectId?: string
  projectName?: string
  ideaText: string
  capabilities?: string[]
}): ConfirmedDiscoveryContext {
  const projectId = options.projectId ?? 'proj_r3'
  return {
    projectId,
    projectName: options.projectName ?? 'Plan Internal',
    ideaText: options.ideaText,
    categoryKey: 'generic',
    analysisSummary: 'Confirmed requirements for a support ticket application.',
    items: options.capabilities
      ? [
          {
            questionId: 'BL04',
            code: 'BL04',
            sectionTitle: 'Project basics',
            prompt: 'Which capabilities are essential for your first release?',
            displayValue: options.capabilities.join(', '),
            rawAnswer: {
              questionId: 'BL04',
              selectedIds: [],
              otherSelected: false,
              otherText: '',
              customItems: [],
              freeText: '',
              uncertain: false,
              optionalDeclined: false,
            },
          },
        ]
      : [],
    confirmedAt: NOW,
  }
}

function buildCanvas(context: ConfirmedDiscoveryContext): ProjectFeatureCanvasState {
  const seeds = buildFeatureSeedNodes({
    projectName: context.projectName,
    confirmedDiscovery: context,
  })
  const orderCounters = new Map<string, number>()
  const nodes: FeatureHierarchyNode[] = seeds.map((seed) => {
    const key = seed.parentId ?? '__root__'
    const order = orderCounters.get(key) ?? 0
    orderCounters.set(key, order + 1)
    return {
      id: seed.id,
      kind: seed.kind,
      parentId: seed.parentId,
      title: seed.title,
      description: seed.subtitle ?? '',
      priority: seed.kind === 'feature' || seed.kind === 'subfeature' ? 'must-have' : null,
      order,
    }
  })
  return {
    projectId: context.projectId,
    hierarchyRevision: computeHierarchyRevision(nodes),
    discoveryRevision: 'disc_r3',
    stackRevision: 'stack_r3',
    nodes,
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    viewport: null,
    partialGeneration: null,
    scopeExclusions: [],
    updatedAt: NOW,
  }
}

function supportContext(
  capabilities: string[] = [
    'Ticket management',
    'Assignment',
    'Priority and status management',
    'Internal notes',
    'Reporting',
    'Administration',
  ],
): ConfirmedDiscoveryContext {
  return confirmed({
    ideaText:
      'An internal support ticket application for a product team to manage tickets, assign owners, track priority and status, keep internal notes, and report on support work.',
    projectName: 'Plan Internal',
    capabilities,
  })
}

function supportSitemap(): {
  context: ConfirmedDiscoveryContext
  canvas: ProjectFeatureCanvasState
  state: ProjectSitemapState
} {
  const context = supportContext()
  const canvas = buildCanvas(context)
  const result = generateSitemapFromScope({
    projectId: context.projectId,
    confirmedDiscovery: context,
    featureCanvas: canvas,
  })
  if (result.status !== 'ready') {
    throw new Error(`Expected ready sitemap, got ${result.status}`)
  }
  return { context, canvas, state: result.state }
}

function makeProject(
  overrides: Partial<ProjectRecord> & { id: string; ownerId: string },
): ProjectRecord {
  return {
    name: 'Plan Internal',
    description: 'Internal support ticket application.',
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
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    ...overrides,
  }
}

beforeEach(() => {
  clearMockProjectLibrary()
})

afterEach(() => {
  clearMockProjectLibrary()
})

describe('R3 sitemap generation from confirmed scope', () => {
  it('creates separate connected pages from actual confirmed support workflows', () => {
    const { canvas, state } = supportSitemap()
    const byName = new Map(state.pages.map((page) => [page.name, page]))
    const root = byName.get('Ticket management')!
    const assignment = byName.get('Assignment')!
    const priority = byName.get('Priority and status management')!
    const internalNotes = byName.get('Internal notes')!
    const reporting = byName.get('Reporting')!
    const administration = byName.get('Administration')!

    expect(root).toBeDefined()
    expect(assignment).toBeDefined()
    expect(priority).toBeDefined()
    expect(internalNotes).toBeDefined()
    expect(reporting).toBeDefined()
    expect(administration).toBeDefined()
    expect(state.pages).toHaveLength(6)
    expect(state.pages.map((page) => page.name)).not.toEqual(
      expect.arrayContaining(['Dashboard', 'Ticket Inbox', 'Ticket Detail', 'Settings']),
    )
    expect(root.parentPageId).toBeNull()
    expect(assignment.parentPageId).toBe(root.id)
    expect(priority.parentPageId).toBe(root.id)
    expect(internalNotes.parentPageId).toBe(root.id)
    expect(reporting.parentPageId).toBe(root.id)
    expect(administration.parentPageId).toBe(root.id)
    expect(validateSitemap(state.pages)).toMatchObject({ valid: true, rootPageId: root.id })
    expect(state.sourceHierarchyRevision).toBe(canvas.hierarchyRevision)

    const activeIds = new Set(canvas.nodes.map((node) => node.id))
    for (const page of state.pages) {
      expect(page.sections.length).toBeGreaterThan(0)
      for (const link of page.linkedFeatureIds) {
        expect(activeIds.has(link)).toBe(true)
      }
      for (const section of page.sections) {
        for (const link of section.linkedFeatureIds) {
          expect(activeIds.has(link)).toBe(true)
        }
      }
    }
    expect(root.linkedFeatureIds).toHaveLength(1)
    expect(internalNotes.sections.map((section) => section.title)).toContain(
      'Write an internal note',
    )
    expect(reporting.sections.map((section) => section.title).join(' ')).toMatch(
      /report|metric|period/i,
    )
    expect(administration.sections.map((section) => section.title).join(' ')).toMatch(
      /administration|configuration/i,
    )

    const regenerated = generateSitemapFromScope({
      projectId: state.projectId,
      confirmedDiscovery: supportContext(),
      featureCanvas: canvas,
    })
    expect(regenerated.status).toBe('ready')
    if (regenerated.status === 'ready') {
      expect(regenerated.state.pages.map((page) => page.id)).toEqual(
        state.pages.map((page) => page.id),
      )
      expect(regenerated.state.revision).toBe(state.revision)
    }
  })

  it('keeps a genuine single-workflow project to one page tied to its source feature', () => {
    const single = confirmed({
      ideaText: 'A small support ticket application with one confirmed capability.',
      projectName: 'Single Desk',
      capabilities: ['Reporting'],
    })
    const singleCanvas = buildCanvas(single)
    const result = generateSitemapFromScope({
      projectId: 'proj_single',
      confirmedDiscovery: single,
      featureCanvas: singleCanvas,
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') {
      return
    }
    const feature = singleCanvas.nodes.find((node) => node.kind === 'feature')!
    expect(result.state.pages).toHaveLength(1)
    const [page] = result.state.pages
    expect(page?.parentPageId).toBeNull()
    expect(page?.linkedFeatureIds).toEqual([feature.id])
    expect(page?.description).toContain(feature.title)
    expect(page?.sections.length).toBeGreaterThan(0)
    expect(validateSitemap(result.state.pages).valid).toBe(true)
  })

  it('produces domain-specific structures and does not invent unsupported pages', () => {
    const supportOnlyTickets = confirmed({
      ideaText: 'An internal support ticket application for a small product team.',
      projectName: 'Helpdesk',
      capabilities: ['Ticket management', 'Reporting'],
    })
    const ticketResult = generateSitemapFromScope({
      projectId: 'proj_support',
      confirmedDiscovery: supportOnlyTickets,
      featureCanvas: buildCanvas(supportOnlyTickets),
    })
    expect(ticketResult.status).toBe('ready')
    if (ticketResult.status === 'ready') {
      const names = ticketResult.state.pages.map((page) => page.name)
      expect(names).toEqual(expect.arrayContaining(['Ticket management', 'Reporting']))
      expect(names).not.toContain('Dashboard')
      expect(names).not.toContain('Ticket Inbox')
      expect(names).not.toContain('Settings')
      expect(names).not.toContain('Ticket Detail')
      expect(names).not.toContain('About')
      expect(names).not.toContain('Pricing')
      expect(names).not.toContain('Contact')
    }

    const finance = confirmed({
      ideaText:
        'A personal finance web application where users track expenses, categorize transactions, set monthly budgets, and view spending reports.',
      projectName: 'Fintrack',
    })
    const financeResult = generateSitemapFromScope({
      projectId: 'proj_finance',
      confirmedDiscovery: finance,
      featureCanvas: buildCanvas(finance),
    })
    expect(financeResult.status).toBe('ready')
    if (financeResult.status === 'ready') {
      const names = financeResult.state.pages.map((page) => page.name)
      expect(names).toEqual(
        expect.arrayContaining([
          'Financial overview',
          'Add transaction',
          'Transaction history',
          'Monthly budget',
          'Expense reports',
        ]),
      )
      expect(names).not.toContain('Home')
      expect(names).not.toContain('Ticket Inbox')
      expect(names).not.toContain('Ticket Detail')
    }

    const booking = confirmed({
      ideaText: 'An appointment booking web app for independent salons.',
      projectName: 'Bookwise',
    })
    const bookingResult = generateSitemapFromScope({
      projectId: 'proj_booking',
      confirmedDiscovery: booking,
      featureCanvas: buildCanvas(booking),
    })
    expect(bookingResult.status).toBe('ready')
    if (bookingResult.status === 'ready') {
      const names = bookingResult.state.pages.map((page) => page.name)
      expect(names).toEqual(
        expect.arrayContaining([
          'View appointment availability',
          'Create an appointment booking',
          'Manage an existing booking',
        ]),
      )
      expect(names).not.toContain('Home')
      expect(names).not.toContain('Ticket Inbox')
    }
  })

  it('reports non-applicable and insufficient states honestly', () => {
    const api = confirmed({
      ideaText: 'A backend-only ledger API service exposing journal entries and balances.',
      projectName: 'Ledger API',
      capabilities: ['Create journal entries', 'Query account balances'],
    })
    const apiResult = generateSitemapFromScope({
      projectId: 'proj_api',
      confirmedDiscovery: api,
      featureCanvas: buildCanvas(api),
    })
    expect(apiResult.status).toBe('not-applicable')

    const thin = confirmed({
      ideaText: 'Something useful.',
      projectName: 'Unclear',
    })
    const thinResult = generateSitemapFromScope({
      projectId: 'proj_thin',
      confirmedDiscovery: thin,
      featureCanvas: buildCanvas(thin),
    })
    expect(thinResult.status).toBe('insufficient')
  })

  it('lays out the root above children with non-overlapping siblings and ignores layout in revisions', () => {
    const { state } = supportSitemap()
    const positions = resolveSitemapPositions(state)
    const root = state.pages.find((page) => page.parentPageId === null)!
    const assignment = state.pages.find((page) => page.name === 'Assignment')!
    const reporting = state.pages.find((page) => page.name === 'Reporting')!
    const administration = state.pages.find((page) => page.name === 'Administration')!

    expect(positions[root.id]!.y).toBeLessThan(positions[assignment.id]!.y)
    expect(positions[assignment.id]!.y).toBe(positions[reporting.id]!.y)
    expect(positions[reporting.id]!.y).toBe(positions[administration.id]!.y)
    expect(Math.abs(positions[assignment.id]!.x - positions[reporting.id]!.x)).toBeGreaterThan(200)
    expect(Math.abs(positions[reporting.id]!.x - positions[administration.id]!.x)).toBeGreaterThan(
      200,
    )
    const childXs = [assignment, reporting, administration].map((page) => positions[page.id]!.x)
    const parentCenter = positions[root.id]!.x + SITEMAP_NODE_WIDTH / 2
    const childSpanCenter = (Math.min(...childXs) + Math.max(...childXs) + SITEMAP_NODE_WIDTH) / 2
    expect(parentCenter).toBeCloseTo(childSpanCenter, 0)
    for (let index = 0; index < state.pages.length; index += 1) {
      for (let other = index + 1; other < state.pages.length; other += 1) {
        const first = state.pages[index]!
        const second = state.pages[other]!
        const firstPosition = positions[first.id]!
        const secondPosition = positions[second.id]!
        if (Math.abs(firstPosition.y - secondPosition.y) < 1) {
          expect(Math.abs(firstPosition.x - secondPosition.x)).toBeGreaterThanOrEqual(
            SITEMAP_NODE_WIDTH,
          )
        }
      }
    }

    const moved = commandCommitSitemapLayout(state, {
      [assignment.id]: { x: 900, y: 500 },
    })
    expect(moved.revision).toBe(state.revision)
    expect(moved.positions[assignment.id]).toEqual({ x: 900, y: 500 })
    expect(resolveSitemapPositions(moved)[assignment.id]).toEqual({ x: 900, y: 500 })
    const viewport = commandSetSitemapViewport(moved, { x: 20, y: 30, zoom: 0.8 })
    expect(viewport.revision).toBe(state.revision)
    const arranged = commandApplySitemapAutoLayout(
      state,
      computeSitemapLayoutPositions(state.pages),
    )
    expect(arranged.revision).toBe(state.revision)
    expect(arranged.hasInitialLayout).toBe(true)
  })

  it('fits the complete graph explicitly while keeping the initial narrow focus readable', () => {
    const { state } = supportSitemap()
    const positions = resolveSitemapPositions(state)
    const bounds = computeSitemapBounds(state.pages, positions)
    expect(bounds).not.toBeNull()
    if (!bounds) return
    const fit = computeSitemapFitViewport({
      bounds,
      canvasWidth: 1000,
      canvasHeight: 700,
    })
    expect(fit.zoom).toBeGreaterThanOrEqual(0.25)
    expect(fit.zoom).toBeLessThanOrEqual(1)
    expect((bounds.x + bounds.width / 2) * fit.zoom + fit.x).toBeCloseTo(500, 0)
    expect((bounds.y + bounds.height / 2) * fit.zoom + fit.y).toBeCloseTo(350, 0)
    expect(isSitemapViewportValid(fit)).toBe(true)
    expect(isSitemapViewportValid({ x: 0, y: 0, zoom: 5 })).toBe(false)
    expect(isSitemapViewportValid(null)).toBe(false)

    const readableZoom = getSitemapReadableZoom()
    const narrowFullFit = computeSitemapFitViewport({
      bounds,
      canvasWidth: 390,
      canvasHeight: 700,
    })
    expect(narrowFullFit.zoom).toBeLessThan(readableZoom)
    const narrowInitial = computeSitemapInitialViewport({
      pages: state.pages,
      positions,
      canvasWidth: 390,
      canvasHeight: 700,
    })
    expect(narrowInitial).not.toBeNull()
    expect(narrowInitial?.zoom).toBeGreaterThanOrEqual(readableZoom)
    expect(narrowInitial?.zoom).toBeGreaterThan(narrowFullFit.zoom)

    const desktopFullFit = computeSitemapFitViewport({
      bounds,
      canvasWidth: 1400,
      canvasHeight: 900,
    })
    const desktopInitial = computeSitemapInitialViewport({
      pages: state.pages,
      positions,
      canvasWidth: 1400,
      canvasHeight: 900,
    })
    expect(desktopInitial?.zoom).toBe(desktopFullFit.zoom)

    const compatibleSaved = {
      ...narrowInitial!,
      canvasWidth: 390,
      canvasHeight: 700,
    }
    expect(
      isSitemapViewportRestorable({
        viewport: compatibleSaved,
        pages: state.pages,
        positions,
        canvasWidth: 390,
        canvasHeight: 700,
      }),
    ).toBe(true)
    expect(
      isSitemapViewportRestorable({
        viewport: compatibleSaved,
        pages: state.pages,
        positions,
        canvasWidth: 844,
        canvasHeight: 700,
      }),
    ).toBe(false)
    expect(
      isSitemapViewportRestorable({
        viewport: { ...narrowFullFit, canvasWidth: 390, canvasHeight: 700 },
        pages: state.pages,
        positions,
        canvasWidth: 390,
        canvasHeight: 700,
      }),
    ).toBe(true)
    expect(
      isSitemapViewportRestorable({
        viewport: { x: narrowFullFit.x, y: narrowFullFit.y, zoom: narrowFullFit.zoom },
        pages: state.pages,
        positions,
        canvasWidth: 390,
        canvasHeight: 700,
      }),
    ).toBe(false)

    const assignment = state.pages.find((page) => page.name === 'Assignment')!
    const stale = commandCommitSitemapLayout(state, {
      [assignment.id]: { x: 99_999, y: 99_999 },
    })
    const renderable = resolveSitemapPositions(stale)
    expect(renderable[assignment.id]).not.toEqual({ x: 99_999, y: 99_999 })
    const staleBounds = computeSitemapBounds(stale.pages, renderable)
    expect(staleBounds).not.toBeNull()
    if (staleBounds) {
      const staleFit = computeSitemapFitViewport({
        bounds: staleBounds,
        canvasWidth: 1000,
        canvasHeight: 700,
      })
      expect(staleFit.zoom).toBe(fit.zoom)
    }
  })
})

describe('R3 sitemap page and section editing commands', () => {
  it('renames, reorders, reparents, and deletes pages and sections with validation', () => {
    const { state } = supportSitemap()
    const dashboard = state.pages.find((page) => page.name === 'Ticket management')!
    const inbox = state.pages.find((page) => page.name === 'Reporting')!
    const settings = state.pages.find((page) => page.name === 'Administration')!

    const renamed = commandUpdatePageMeta(state, {
      pageId: inbox.id,
      name: 'Support Queue',
      slug: '/support-queue',
      title: 'Support Queue | Plan Internal',
      description: 'Guides for support agents.',
    })
    expect(renamed.ok).toBe(true)
    const renamedPage = renamed.nextState!.pages.find((page) => page.id === inbox.id)!
    expect(renamedPage.id).toBe(inbox.id)
    expect(renamedPage.name).toBe('Support Queue')
    expect(renamedPage.slug).toBe('/support-queue')

    const duplicateSlug = commandUpdatePageMeta(renamed.nextState!, {
      pageId: settings.id,
      slug: '/support-queue',
    })
    expect(duplicateSlug.ok).toBe(false)
    expect(duplicateSlug.nextState).toBeUndefined()
    expect(renamed.nextState!.pages.find((page) => page.id === inbox.id)?.slug).toBe(
      '/support-queue',
    )

    const sectionAdded = commandAddSection(renamed.nextState!, {
      pageId: inbox.id,
      title: 'Saved views',
    })
    expect(sectionAdded.ok).toBe(true)
    const sectionId = sectionAdded.createdSectionId!
    const sectionRenamed = commandRenameSection(sectionAdded.nextState!, {
      pageId: inbox.id,
      sectionId,
      title: 'Team views',
    })
    const afterRename = commandAddSection(sectionRenamed.nextState!, {
      pageId: inbox.id,
      title: 'Popular filters',
    })
    const secondSectionId = afterRename.createdSectionId!
    const reorderedSections = commandReorderSection(afterRename.nextState!, {
      pageId: inbox.id,
      sectionId: secondSectionId,
      direction: 'up',
    })
    expect(reorderedSections.ok).toBe(true)
    const reorderedSectionTitles = reorderedSections
      .nextState!.pages.find((page) => page.id === inbox.id)!
      .sections.sort((a, b) => a.order - b.order)
      .map((section) => section.title)
    expect(reorderedSectionTitles.slice(-2)).toEqual(['Popular filters', 'Team views'])

    const deletedSection = commandDeleteSection(reorderedSections.nextState!, {
      pageId: inbox.id,
      sectionId,
    })
    expect(deletedSection.ok).toBe(true)
    expect(
      deletedSection
        .nextState!.pages.find((page) => page.id === inbox.id)!
        .sections.map((section) => section.id),
    ).not.toContain(sectionId)

    const reordered = commandReorderPage(renamed.nextState!, inbox.id, 'up')
    expect(reordered.ok).toBe(true)
    const siblingOrder = reordered
      .nextState!.pages.filter((page) => page.parentPageId === dashboard.id)
      .sort((a, b) => a.order - b.order)
      .map((page) => page.id)
    expect(siblingOrder.indexOf(inbox.id)).toBeGreaterThanOrEqual(0)
    expect(siblingOrder.indexOf(inbox.id)).toBeLessThan(siblingOrder.indexOf(settings.id))

    const nested = commandReparentPage(reordered.nextState!, settings.id, inbox.id)
    expect(nested.ok).toBe(true)
    expect(nested.nextState!.pages.find((page) => page.id === settings.id)?.parentPageId).toBe(
      inbox.id,
    )

    const cycle = commandReparentPage(nested.nextState!, inbox.id, settings.id)
    expect(cycle.ok).toBe(false)
    expect(cycle.error).toMatch(/descendant/i)
    const self = commandReparentPage(nested.nextState!, inbox.id, inbox.id)
    expect(self.ok).toBe(false)
    const rootMove = commandReparentPage(nested.nextState!, dashboard.id, inbox.id)
    expect(rootMove.ok).toBe(false)

    const restored = commandReparentPage(nested.nextState!, settings.id, dashboard.id)
    expect(restored.ok).toBe(true)
    const nestedAgain = commandReparentPage(restored.nextState!, settings.id, inbox.id)
    expect(nestedAgain.ok).toBe(true)
    const rootDelete = commandDeletePage(nestedAgain.nextState!, dashboard.id)
    expect(rootDelete.ok).toBe(false)
    const deleteInbox = commandDeletePage(nestedAgain.nextState!, inbox.id)
    expect(deleteInbox.ok).toBe(true)
    const remainingIds = deleteInbox.nextState!.pages.map((page) => page.id)
    expect(remainingIds).not.toContain(inbox.id)
    expect(remainingIds).not.toContain(settings.id)
    expect(validateSitemap(deleteInbox.nextState!.pages).valid).toBe(true)
  })
})

describe('R3 sitemap persistence and scope linking', () => {
  it('persists sitemap edits through the project service and keeps Scope features intact on page deletion', async () => {
    const service = createMockProjectService()
    const { canvas, state } = supportSitemap()
    const project = makeProject({
      id: canvas.projectId,
      ownerId: OWNER_ID,
      featureCanvasState: canvas,
      sitemapState: state,
    })
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })

    const inbox = state.pages.find((page) => page.name === 'Reporting')!
    const deleted = commandDeletePage(state, inbox.id)
    expect(deleted.ok).toBe(true)
    const saved = await service.saveSitemap({
      ownerId: OWNER_ID,
      projectId: project.id,
      sitemapState: deleted.nextState!,
    })
    expect(saved.sitemapState?.pages.some((page) => page.id === inbox.id)).toBe(false)
    // Deleting a sitemap page must not delete canonical Scope capabilities.
    expect(saved.featureCanvasState?.nodes).toEqual(canvas.nodes)

    const reloaded = await service.getProject({ ownerId: OWNER_ID, projectId: project.id })
    expect(reloaded?.sitemapState?.revision).toBe(deleted.nextState!.revision)

    const remainingPage = deleted.nextState!.pages[0]!
    const withSection = commandAddSection(deleted.nextState!, {
      pageId: remainingPage.id,
      title: 'Saved section edit',
    }).nextState!
    const renamedSection = commandRenameSection(withSection, {
      pageId: remainingPage.id,
      sectionId: withSection.pages
        .find((page) => page.id === remainingPage.id)!
        .sections.find((section) => section.title === 'Saved section edit')!.id,
      title: 'Renamed persisted section',
    }).nextState!
    await service.saveSitemap({
      ownerId: OWNER_ID,
      projectId: project.id,
      sitemapState: renamedSection,
    })
    const reloadedSectionEdit = await service.getProject({
      ownerId: OWNER_ID,
      projectId: project.id,
    })
    expect(
      reloadedSectionEdit?.sitemapState?.pages
        .find((page) => page.id === remainingPage.id)
        ?.sections.some((section) => section.title === 'Renamed persisted section'),
    ).toBe(true)

    const legacyProject = makeProject({
      id: 'proj_legacy_no_sitemap',
      ownerId: OWNER_ID,
      featureCanvasState: canvas,
    })
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [legacyProject] })
    const legacy = await service.getProject({
      ownerId: OWNER_ID,
      projectId: legacyProject.id,
    })
    expect(legacy).not.toBeNull()
    expect(legacy?.sitemapState).toBeUndefined()
    expect(getProjectWireframeSource(legacy!)).toBeNull()

    const generatedForLegacy = generateSitemapFromScope({
      projectId: legacy!.id,
      confirmedDiscovery: supportContext(),
      featureCanvas: legacy!.featureCanvasState!,
    })
    expect(generatedForLegacy.status).toBe('ready')
  })

  it('exposes a typed wireframe source contract with stable ids and revision tracking', () => {
    const { state } = supportSitemap()
    const snapshot = buildWireframeSourceSnapshot(state)
    expect(snapshot.version).toBe(1)
    expect(snapshot.sourceSitemapRevision).toBe(state.revision)
    expect(snapshot.applicability).toBe('applicable')
    expect(snapshot.pages.length).toBe(state.pages.length)
    expect(snapshot.pages.every((page) => page.sections.length > 0)).toBe(true)
    const reporting = state.pages.find((page) => page.name === 'Reporting')!
    expect(resolveWireframePageSelection(snapshot, reporting.id)).toBe(reporting.id)
    expect(resolveWireframePageSelection(snapshot, 'missing_page')).toBe(snapshot.pages[0]!.pageId)
  })
})
