// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildFeatureSeedNodes } from '@/features/tech-stack/content/recommendation-fixtures'
import {
  computeHierarchyRevision,
  type FeatureHierarchyNode,
  type ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  commandAddPage,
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
import { reconcileSitemapWithScope } from '@/features/sitemap/domain/sitemap-reconcile'
import {
  getSitemapSourceStatus,
  resolveSitemapPositions,
} from '@/features/sitemap/domain/sitemap-selectors'
import {
  normalizeSitemapSlug,
  type ProjectSitemapState,
} from '@/features/sitemap/domain/sitemap-schema'
import { validateSitemap } from '@/features/sitemap/domain/sitemap-validation'
import { computeSitemapLayoutPositions } from '@/features/sitemap/layout/sitemap-layout'
import {
  computeSitemapBounds,
  computeSitemapFitViewport,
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

  it('fits the camera to all Sitemap node bounds and rejects stale cameras or coordinates', () => {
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
    expect(
      isSitemapViewportValid({
        viewport: fit,
        bounds,
        canvasWidth: 1000,
        canvasHeight: 700,
      }),
    ).toBe(true)
    expect(
      isSitemapViewportValid({
        viewport: { x: 99_999, y: 99_999, zoom: 1 },
        bounds,
        canvasWidth: 1000,
        canvasHeight: 700,
      }),
    ).toBe(false)
    expect(
      isSitemapViewportValid({
        viewport: { x: 0, y: 0, zoom: 5 },
        bounds,
        canvasWidth: 1000,
        canvasHeight: 700,
      }),
    ).toBe(false)
    expect(
      isSitemapViewportValid({
        viewport: null,
        bounds,
        canvasWidth: 1000,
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
  it('adds, renames, reorders, reparents, and deletes pages and sections with validation', () => {
    const { state } = supportSitemap()
    const dashboard = state.pages.find((page) => page.name === 'Ticket management')!
    const inbox = state.pages.find((page) => page.name === 'Reporting')!
    const settings = state.pages.find((page) => page.name === 'Administration')!

    const added = commandAddPage(state, { name: 'Knowledge Base', parentPageId: dashboard.id })
    expect(added.ok).toBe(true)
    expect(added.createdPageId).toBeTruthy()
    const addedState = added.nextState!
    const addedPage = addedState.pages.find((page) => page.id === added.createdPageId)!
    expect(addedPage.slug).toBe('/knowledge-base')
    expect(normalizeSitemapSlug('  /Tickets//New  ')).toBe('/tickets/new')

    const renamed = commandUpdatePageMeta(addedState, {
      pageId: addedPage.id,
      name: 'Help Library',
      slug: '/help',
      title: 'Help Library | Plan Internal',
      description: 'Guides for support agents.',
    })
    expect(renamed.ok).toBe(true)
    const renamedPage = renamed.nextState!.pages.find((page) => page.id === addedPage.id)!
    expect(renamedPage.id).toBe(addedPage.id)
    expect(renamedPage.name).toBe('Help Library')
    expect(renamedPage.slug).toBe('/help')

    const duplicateSlug = commandUpdatePageMeta(renamed.nextState!, {
      pageId: addedPage.id,
      slug: '/reporting',
    })
    expect(duplicateSlug.ok).toBe(false)
    expect(duplicateSlug.nextState).toBeUndefined()
    expect(renamed.nextState!.pages.find((page) => page.id === addedPage.id)?.slug).toBe('/help')

    const sectionAdded = commandAddSection(renamed.nextState!, {
      pageId: addedPage.id,
      title: 'Search articles',
    })
    expect(sectionAdded.ok).toBe(true)
    const sectionId = sectionAdded.createdSectionId!
    const sectionRenamed = commandRenameSection(sectionAdded.nextState!, {
      pageId: addedPage.id,
      sectionId: sectionId,
      title: 'Search help articles',
    })
    const afterRename = commandAddSection(sectionRenamed.nextState!, {
      pageId: addedPage.id,
      title: 'Popular topics',
    })
    const secondSectionId = afterRename.createdSectionId!
    const reorderedSections = commandReorderSection(afterRename.nextState!, {
      pageId: addedPage.id,
      sectionId: secondSectionId,
      direction: 'up',
    })
    expect(reorderedSections.ok).toBe(true)
    const reorderedSectionTitles = reorderedSections
      .nextState!.pages.find((page) => page.id === addedPage.id)!
      .sections.sort((a, b) => a.order - b.order)
      .map((section) => section.title)
    expect(reorderedSectionTitles).toEqual(['Popular topics', 'Search help articles'])

    const deletedSection = commandDeleteSection(reorderedSections.nextState!, {
      pageId: addedPage.id,
      sectionId,
    })
    expect(deletedSection.ok).toBe(true)
    expect(
      deletedSection
        .nextState!.pages.find((page) => page.id === addedPage.id)!
        .sections.map((section) => section.id),
    ).not.toContain(sectionId)

    const reordered = commandReorderPage(renamed.nextState!, addedPage.id, 'up')
    expect(reordered.ok).toBe(true)
    const siblingOrder = reordered
      .nextState!.pages.filter((page) => page.parentPageId === dashboard.id)
      .sort((a, b) => a.order - b.order)
      .map((page) => page.id)
    expect(siblingOrder.indexOf(addedPage.id)).toBeGreaterThanOrEqual(0)
    expect(siblingOrder.indexOf(addedPage.id)).toBeLessThan(siblingOrder.indexOf(settings.id))

    const childAdded = commandAddPage(reordered.nextState!, {
      name: 'Report Details',
      parentPageId: inbox.id,
    })
    expect(childAdded.ok).toBe(true)
    const childId = childAdded.createdPageId!
    const withChild = childAdded.nextState!

    const cycle = commandReparentPage(withChild, inbox.id, childId)
    expect(cycle.ok).toBe(false)
    expect(cycle.error).toMatch(/descendant/i)
    const self = commandReparentPage(withChild, inbox.id, inbox.id)
    expect(self.ok).toBe(false)
    const rootMove = commandReparentPage(withChild, dashboard.id, inbox.id)
    expect(rootMove.ok).toBe(false)

    const reparented = commandReparentPage(withChild, addedPage.id, dashboard.id)
    expect(reparented.ok).toBe(true)
    const rootDelete = commandDeletePage(reparented.nextState!, dashboard.id)
    expect(rootDelete.ok).toBe(false)
    const deleteInbox = commandDeletePage(reparented.nextState!, inbox.id)
    expect(deleteInbox.ok).toBe(true)
    const remainingIds = deleteInbox.nextState!.pages.map((page) => page.id)
    expect(remainingIds).not.toContain(inbox.id)
    expect(remainingIds).not.toContain(childId)
    expect(validateSitemap(deleteInbox.nextState!.pages).valid).toBe(true)
  })
})

describe('R3 sitemap persistence, scope linking, and reconciliation', () => {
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

  it('flags stale scope references and reconciles without overwriting manual sitemap edits', () => {
    const serviceProject = makeProject({
      id: 'proj_scope_change',
      ownerId: OWNER_ID,
    })
    const { context, canvas, state } = supportSitemap()
    const inbox = state.pages.find((page) => page.name === 'Reporting')!
    const manual = commandUpdatePageMeta(state, {
      pageId: inbox.id,
      name: 'Support Queue',
      slug: '/support-queue',
      title: 'Support Queue | Plan Internal',
      description: 'Manually edited queue description.',
    }).nextState!
    const withSection = commandAddSection(manual, {
      pageId: inbox.id,
      title: 'Saved views',
    }).nextState!
    const withManualPosition = commandCommitSitemapLayout(withSection, {
      [inbox.id]: { x: 777, y: 333 },
    })

    // Simulate a Scope change: remove one feature and add a new capability.
    const removedFeature = canvas.nodes.find(
      (node) => node.kind === 'feature' && /internal notes/i.test(node.title),
    )!
    const nextNodes: FeatureHierarchyNode[] = canvas.nodes
      .filter((node) => node.id !== removedFeature.id && node.parentId !== removedFeature.id)
      .map((node) => {
        if (node.id !== 'node_root') {
          return node
        }
        return node
      })
    const ticketModule = nextNodes.find((node) => node.title === 'Ticket Management')!
    nextNodes.push({
      id: 'feat_ctx_knowledge_base',
      kind: 'feature',
      parentId: ticketModule.id,
      title: 'Knowledge base',
      description: 'Confirmed help articles for support agents.',
      priority: 'should-have',
      order: 99,
    })
    nextNodes.push({
      id: 'sub_ctx_kb_search',
      kind: 'subfeature',
      parentId: 'feat_ctx_knowledge_base',
      title: 'Search articles',
      description: 'Find confirmed help articles.',
      priority: 'should-have',
      order: 0,
    })
    const nextCanvas: ProjectFeatureCanvasState = {
      ...canvas,
      nodes: nextNodes,
      hierarchyRevision: computeHierarchyRevision(nextNodes),
    }

    const status = getSitemapSourceStatus(
      withManualPosition,
      nextCanvas.nodes,
      nextCanvas.hierarchyRevision,
    )
    expect(status.scopeChanged).toBe(true)
    expect(status.hasReferenceIssues).toBe(true)
    expect(status.missingFeatureIds).toContain(removedFeature.id)

    const reconciled = reconcileSitemapWithScope({
      projectId: serviceProject.id,
      confirmedDiscovery: context,
      featureCanvas: nextCanvas,
      existing: withManualPosition,
    })
    expect(reconciled.status).toBe('ready')
    if (reconciled.status !== 'ready') {
      return
    }
    const nextInbox = reconciled.state.pages.find((page) => page.id === inbox.id)!
    expect(nextInbox.name).toBe('Support Queue')
    expect(nextInbox.slug).toBe('/support-queue')
    expect(nextInbox.title).toBe('Support Queue | Plan Internal')
    expect(nextInbox.description).toBe('Manually edited queue description.')
    expect(nextInbox.sections.some((section) => section.title === 'Saved views')).toBe(true)
    expect(reconciled.state.positions[inbox.id]).toEqual({ x: 777, y: 333 })
    expect(reconciled.state.sourceHierarchyRevision).toBe(nextCanvas.hierarchyRevision)
    expect(reconciled.state.revision).not.toBe(withManualPosition.revision)

    const allLinks = [
      ...reconciled.state.pages.flatMap((page) => page.linkedFeatureIds),
      ...reconciled.state.pages.flatMap((page) =>
        page.sections.flatMap((section) => section.linkedFeatureIds),
      ),
    ]
    expect(allLinks).not.toContain(removedFeature.id)
    expect(allLinks).toContain('feat_ctx_knowledge_base')
    expect(
      reconciled.state.pages.some(
        (page) =>
          page.linkedFeatureIds.includes('feat_ctx_knowledge_base') ||
          page.sections.some((section) =>
            section.linkedFeatureIds.includes('feat_ctx_knowledge_base'),
          ),
      ),
    ).toBe(true)
    expect(validateSitemap(reconciled.state.pages).valid).toBe(true)

    // Media/route state used by persistence must still round-trip the reconciled edits.
    expect(nextInbox.slug).not.toBe('/tickets')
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
