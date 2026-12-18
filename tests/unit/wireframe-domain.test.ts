// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import { ProjectRecordSchema } from '@/schemas/project'
import {
  buildWireframeSourceSnapshot,
  getProjectWireframeSource,
} from '@/features/sitemap/domain/wireframe-source'
import {
  commandAddSection,
  commandDeletePage,
  commandDeleteSection,
  commandRenameSection,
  commandReorderSection,
  commandUpdatePageMeta,
  computeSitemapRevision,
} from '@/features/sitemap/domain/sitemap-commands'
import type { ProjectSitemapState, SitemapPage } from '@/features/sitemap/domain/sitemap-schema'
import { computeWireframePositions } from '@/features/wireframe/domain/wireframe-composer'
import {
  commandResetWireframeSectionToDefault,
  commandSetWireframeDevice,
  commandUpdateWireframeSectionContent,
  commandUpdateWireframeSectionLayout,
  initializeWireframeState,
  reconcileWireframeWithSitemap,
  wireframeNeedsReconcile,
} from '@/features/wireframe/domain/wireframe-commands'
import type { ProjectWireframeState } from '@/features/wireframe/domain/wireframe-schema'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'

const OWNER_ID = 'user_r4_wireframe'
const NOW = '2026-12-18T10:00:00.000Z'

function confirmedDiscovery(options: {
  projectId?: string
  ideaText: string
  projectName?: string
}): ConfirmedDiscoveryContext {
  return {
    projectId: options.projectId ?? 'proj_r4',
    projectName: options.projectName ?? 'Service Desk',
    ideaText: options.ideaText,
    categoryKey: 'generic',
    analysisSummary: 'Confirmed requirements.',
    items: [],
    confirmedAt: NOW,
  }
}

function sitemapPage(
  id: string,
  name: string,
  options: {
    slug?: string
    parentPageId?: string | null
    order?: number
    description?: string
    sections?: { id: string; title: string; order?: number }[]
  } = {},
): SitemapPage {
  return {
    id,
    parentPageId: options.parentPageId ?? null,
    name,
    slug: options.slug ?? `/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title: `${name} | Project`,
    description: options.description ?? `${name} page`,
    sections: (options.sections ?? [{ id: `${id}_section`, title: `${name} list` }]).map(
      (section, index) => ({
        id: section.id,
        title: section.title,
        linkedFeatureIds: [],
        order: section.order ?? index,
      }),
    ),
    linkedFeatureIds: [],
    order: options.order ?? 0,
    ...(options.parentPageId !== undefined ? { parentPageId: options.parentPageId } : {}),
  }
}

function sitemapState(
  projectId: string,
  pages: SitemapPage[],
  options: { applicability?: 'applicable' | 'not-applicable'; reason?: string } = {},
): ProjectSitemapState {
  return {
    projectId,
    revision: computeSitemapRevision(pages),
    sourceHierarchyRevision: 'hier_r4',
    applicability: options.applicability ?? 'applicable',
    notApplicableReason: options.reason ?? '',
    pages,
    positions: {},
    hasInitialLayout: true,
    viewport: null,
    generatorVersion: 2,
    updatedAt: NOW,
  }
}

function buildProject(
  overrides: Partial<ProjectRecord> & { id: string; ownerId: string },
): ProjectRecord {
  return {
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
    ...overrides,
  }
}

function initializeFromSitemap(state: ProjectSitemapState): ProjectWireframeState {
  return initializeWireframeState(buildWireframeSourceSnapshot(state), NOW)
}

beforeEach(() => {
  clearMockProjectLibrary()
})

afterEach(() => {
  clearMockProjectLibrary()
})

describe('R4 wireframe canonical model and composition', () => {
  it('maps every Sitemap page id to the correct wireframe frame and derives layout revisions', () => {
    const pages = [
      sitemapPage('page_dashboard', 'Dashboard', {
        sections: [
          { id: 'sec_metrics', title: 'Summary metrics' },
          { id: 'sec_recent', title: 'Recent tickets' },
        ],
      }),
      sitemapPage('page_tickets', 'Ticket Inbox', {
        order: 1,
        sections: [
          { id: 'sec_search', title: 'Search and filters' },
          { id: 'sec_ticket_list', title: 'Ticket list' },
        ],
      }),
      sitemapPage('page_reporting', 'Reports', {
        order: 2,
        sections: [
          { id: 'sec_volume', title: 'Ticket volume' },
          { id: 'sec_breakdown', title: 'Category breakdown' },
        ],
      }),
    ]
    const sitemap = sitemapState('proj_r4', pages)
    const wireframe = initializeFromSitemap(sitemap)

    expect(wireframe.projectId).toBe('proj_r4')
    expect(wireframe.sourceSitemapRevision).toBe(sitemap.revision)
    expect(wireframe.pages.map((page) => page.pageId)).toEqual(pages.map((page) => page.id))
    for (const page of wireframe.pages) {
      expect(page.sourceSitemapRevision).toBe(sitemap.revision)
      expect(page.device).toBe('desktop')
      expect(page.position).toBeDefined()
      expect(page.sectionLayouts.map((section) => section.sectionId)).toEqual(
        pages
          .find((candidate) => candidate.id === page.pageId)!
          .sections.sort((a, b) => a.order - b.order)
          .map((section) => section.id),
      )
    }
    expect(wireframe.layoutRevision).toBe(1)
    expect(wireframe.revision).toMatch(/^wire_/)
    expect(wireframe.pages[0]?.layout).toBe('dashboard')
    expect(wireframe.pages[1]?.layout).toBe('table-list')
    expect(wireframe.pages[2]?.layout).toBe('reporting')
  })

  it('selects page-specific compositions for finance, commerce, booking, auth, and settings pages', () => {
    const financeSitemap = sitemapState('proj_finance', [
      sitemapPage('page_overview', 'Financial overview', {
        sections: [{ id: 'sec_overview', title: 'Spending summary' }],
      }),
      sitemapPage('page_add', 'Add transaction', {
        order: 1,
        sections: [{ id: 'sec_form', title: 'Transaction details' }],
      }),
      sitemapPage('page_history', 'Transaction history', {
        order: 2,
        sections: [{ id: 'sec_history', title: 'Transaction list' }],
      }),
      sitemapPage('page_budget', 'Monthly budget', {
        order: 3,
        sections: [{ id: 'sec_budget', title: 'Budget reporting' }],
      }),
      sitemapPage('page_reports', 'Expense reports', {
        order: 4,
        sections: [{ id: 'sec_reports', title: 'Spending breakdown' }],
      }),
    ])
    const finance = initializeWireframeState(
      buildWireframeSourceSnapshot(financeSitemap, {
        confirmedDiscovery: confirmedDiscovery({
          ideaText:
            'A personal finance web application for expense tracking, monthly budgets, and spending reports.',
        }),
      }),
      NOW,
    )
    const financeLayouts = Object.fromEntries(
      finance.pages.map((page) => [page.pageId, page.layout]),
    )
    expect(financeLayouts.page_overview).toBe('dashboard')
    expect(financeLayouts.page_add).toBe('form')
    expect(financeLayouts.page_history).toBe('table-list')
    expect(financeLayouts.page_budget).toBe('reporting')
    expect(financeLayouts.page_reports).toBe('reporting')

    const bookingSitemap = sitemapState('proj_booking', [
      sitemapPage('page_availability', 'View appointment availability', {
        sections: [{ id: 'sec_calendar', title: 'Availability calendar' }],
      }),
      sitemapPage('page_create', 'Create an appointment booking', {
        order: 1,
        sections: [{ id: 'sec_details', title: 'Appointment details' }],
      }),
      sitemapPage('page_manage', 'Manage an existing booking', {
        order: 2,
        sections: [{ id: 'sec_bookings', title: 'Booking list' }],
      }),
    ])
    const booking = initializeWireframeState(
      buildWireframeSourceSnapshot(bookingSitemap, {
        confirmedDiscovery: confirmedDiscovery({
          ideaText: 'An appointment booking web app for independent salons.',
        }),
      }),
      NOW,
    )
    expect(booking.pages.map((page) => page.layout)).toEqual([
      'calendar-scheduling',
      'form',
      'table-list',
    ])

    const mixed = initializeFromSitemap(
      sitemapState('proj_mixed', [
        sitemapPage('page_products', 'Product catalog', {
          sections: [{ id: 'sec_grid', title: 'Product grid' }],
        }),
        sitemapPage('page_signin', 'Sign in', {
          order: 1,
          sections: [{ id: 'sec_auth', title: 'Login form' }],
        }),
        sitemapPage('page_settings', 'Profile settings', {
          order: 2,
          sections: [{ id: 'sec_prefs', title: 'Profile settings' }],
        }),
        sitemapPage('page_detail', 'Ticket Detail', {
          order: 3,
          sections: [{ id: 'sec_conversation', title: 'Conversation' }],
        }),
        sitemapPage('page_unknown', 'Partner portal', {
          order: 4,
          sections: [
            { id: 'sec_unknown', title: 'Partner onboarding steps' },
            { id: 'sec_notes', title: 'Internal notes' },
          ],
        }),
      ]),
    )
    expect(mixed.pages.find((page) => page.pageId === 'page_products')?.layout).toBe('catalog-grid')
    expect(mixed.pages.find((page) => page.pageId === 'page_signin')?.layout).toBe('authentication')
    expect(mixed.pages.find((page) => page.pageId === 'page_settings')?.layout).toBe('settings')
    expect(mixed.pages.find((page) => page.pageId === 'page_detail')?.layout).toBe('detail')
    const unknownPage = mixed.pages.find((page) => page.pageId === 'page_unknown')!
    expect(
      unknownPage.sectionLayouts.find((section) => section.sectionId === 'sec_unknown')?.layoutType,
    ).toBe('generic')
    expect(
      unknownPage.sectionLayouts.find((section) => section.sectionId === 'sec_notes')?.layoutType,
    ).toBe('detail')
  })

  it('keeps legacy and API-only projects loadable without fabricating UI wireframes', async () => {
    const apiSitemap = sitemapState('proj_api', [], {
      applicability: 'not-applicable',
      reason: 'This project is an API-only service, so it has no user-facing pages or screens.',
    })
    const legacyProject = buildProject({
      id: 'proj_api',
      ownerId: OWNER_ID,
      sitemapState: apiSitemap,
    })
    const parsedLegacy = ProjectRecordSchema.safeParse(legacyProject)
    expect(parsedLegacy.success).toBe(true)
    expect(parsedLegacy.success ? parsedLegacy.data.wireframeState : null).toBeUndefined()

    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [legacyProject] })
    const service = createMockProjectService()
    const loaded = await service.getProject({ ownerId: OWNER_ID, projectId: 'proj_api' })
    if (!loaded) {
      throw new Error('Expected the legacy project to remain loadable.')
    }
    expect(loaded.wireframeState).toBeUndefined()
    const source = getProjectWireframeSource(loaded)
    if (!source) {
      throw new Error('Expected a wireframe source for the loaded project.')
    }
    expect(source.applicability).toBe('not-applicable')
    const state = initializeWireframeState(source, NOW)
    expect(state.applicability).toBe('not-applicable')
    expect(state.pages).toEqual([])
    expect(state.notApplicableReason).toContain('API-only')

    const noSitemapProject = buildProject({ id: 'proj_no_sitemap', ownerId: OWNER_ID })
    expect(getProjectWireframeSource(noSitemapProject)).toBeNull()
  })
})

describe('R4 sitemap and wireframe synchronization', () => {
  function baseSitemap(): ProjectSitemapState {
    return sitemapState('proj_sync', [
      sitemapPage('page_inbox', 'Ticket Inbox', {
        description: 'Browse support tickets.',
        sections: [
          { id: 'sec_search', title: 'Search and filters', order: 0 },
          { id: 'sec_list', title: 'Ticket list', order: 1 },
          { id: 'sec_notes', title: 'Internal notes', order: 2 },
        ],
      }),
      sitemapPage('page_reports', 'Reports', {
        parentPageId: 'page_inbox',
        order: 1,
        sections: [{ id: 'sec_volume', title: 'Ticket volume' }],
      }),
    ])
  }

  it('renames pages and sections without losing manual wireframe content, and reconciles additions/reorders by stable id', () => {
    const original = baseSitemap()
    const wireframe = initializeFromSitemap(original)
    const editedSection = wireframe.pages[0]!.sectionLayouts.find(
      (section) => section.sectionId === 'sec_list',
    )!
    const manualContent = commandUpdateWireframeSectionContent(
      wireframe,
      buildWireframeSourceSnapshot(original),
      {
        pageId: 'page_inbox',
        sectionId: 'sec_list',
        content: { description: 'Custom ticket list placeholder.' },
      },
    )
    expect(manualContent.ok).toBe(true)
    const manualLayout = commandUpdateWireframeSectionLayout(
      manualContent.nextState!,
      buildWireframeSourceSnapshot(original),
      {
        pageId: 'page_inbox',
        sectionId: 'sec_notes',
        layoutType: 'form',
      },
    )
    expect(manualLayout.ok).toBe(true)
    expect(editedSection.sectionId).toBe('sec_list')

    const renamedPage = commandUpdatePageMeta(original, {
      pageId: 'page_inbox',
      name: 'Support Queue',
      description: 'Manage support requests.',
    })
    expect(renamedPage.ok).toBe(true)
    const renamedSection = commandRenameSection(renamedPage.nextState!, {
      pageId: 'page_inbox',
      sectionId: 'sec_list',
      title: 'Open ticket table',
    })
    const addedSection = commandAddSection(renamedSection.nextState!, {
      pageId: 'page_inbox',
      title: 'Saved views',
    })
    expect(addedSection.createdSectionId).toBeDefined()
    const reordered = commandReorderSection(addedSection.nextState!, {
      pageId: 'page_inbox',
      sectionId: addedSection.createdSectionId!,
      direction: 'up',
    })
    expect(reordered.ok).toBe(true)
    const updatedSitemap = reordered.nextState!
    const snapshot = buildWireframeSourceSnapshot(updatedSitemap)

    expect(wireframeNeedsReconcile(manualLayout.nextState!, snapshot)).toBe(true)
    const reconciled = reconcileWireframeWithSitemap(manualLayout.nextState, snapshot, NOW)
    const page = reconciled.pages.find((candidate) => candidate.pageId === 'page_inbox')!
    expect(page.layout).toBe('table-list')
    expect(reconciled.sourceSitemapRevision).toBe(updatedSitemap.revision)
    expect(buildWireframeSourceSnapshot(updatedSitemap).pages[0]?.name).toBe('Support Queue')

    const listSection = page.sectionLayouts.find((section) => section.sectionId === 'sec_list')!
    expect(listSection.content.description).toBe('Custom ticket list placeholder.')
    expect(listSection.manuallyEdited).toBe(true)
    const notesSection = page.sectionLayouts.find((section) => section.sectionId === 'sec_notes')!
    expect(notesSection.layoutType).toBe('form')
    expect(notesSection.manuallyEdited).toBe(true)

    expect(page.sectionLayouts.map((section) => section.sectionId)).toEqual([
      'sec_search',
      'sec_list',
      addedSection.createdSectionId,
      'sec_notes',
    ])
    expect(page.sectionLayouts.map((section) => section.order)).toEqual([0, 1, 2, 3])
    const savedViews = page.sectionLayouts.find(
      (section) => section.sectionId === addedSection.createdSectionId,
    )!
    expect(savedViews.manuallyEdited).toBe(false)
    expect(savedViews.layoutType).not.toBe('overview')
  })

  it('removes deleted pages and sections safely while preserving unrelated manual content and reporting conflicts', () => {
    const original = baseSitemap()
    const wireframe = initializeFromSitemap(original)
    const snapshot = buildWireframeSourceSnapshot(original)
    const withManual = commandUpdateWireframeSectionContent(wireframe, snapshot, {
      pageId: 'page_inbox',
      sectionId: 'sec_search',
      content: { description: 'My custom search copy.' },
    }).nextState!
    const pageDeleted = commandDeletePage(original, 'page_reports')
    expect(pageDeleted.ok).toBe(true)
    const sectionDeleted = commandDeleteSection(pageDeleted.nextState!, {
      pageId: 'page_inbox',
      sectionId: 'sec_notes',
    })
    expect(sectionDeleted.ok).toBe(true)
    const nextSnapshot = buildWireframeSourceSnapshot(sectionDeleted.nextState!)
    const reconciled = reconcileWireframeWithSitemap(withManual, nextSnapshot, NOW)

    expect(reconciled.pages.map((page) => page.pageId)).toEqual(['page_inbox'])
    expect(reconciled.positions.page_reports).toBeUndefined()
    expect(
      reconciled.pages[0]?.sectionLayouts.some((section) => section.sectionId === 'sec_notes'),
    ).toBe(false)
    expect(
      reconciled.pages[0]?.sectionLayouts.find((section) => section.sectionId === 'sec_search')
        ?.content.description,
    ).toBe('My custom search copy.')
    expect(reconciled.conflicts.map((conflict) => conflict.kind)).toEqual(
      expect.arrayContaining(['missing-page', 'orphaned-section']),
    )
  })

  it('restores a section default explicitly and keeps device changes content-stable', () => {
    const original = baseSitemap()
    const snapshot = buildWireframeSourceSnapshot(original)
    const wireframe = initializeFromSitemap(original)
    const manual = commandUpdateWireframeSectionContent(wireframe, snapshot, {
      pageId: 'page_inbox',
      sectionId: 'sec_list',
      content: { description: 'Custom copy.' },
    }).nextState!
    const manualLayout = commandUpdateWireframeSectionLayout(manual, snapshot, {
      pageId: 'page_inbox',
      sectionId: 'sec_list',
      layoutType: 'form',
    }).nextState!
    const restored = commandResetWireframeSectionToDefault(manualLayout, snapshot, {
      pageId: 'page_inbox',
      sectionId: 'sec_list',
    })
    expect(restored.ok).toBe(true)
    const restoredSection = restored.nextState!.pages[0]!.sectionLayouts.find(
      (section) => section.sectionId === 'sec_list',
    )!
    expect(restoredSection.layoutType).toBe('table-list')
    expect(restoredSection.manuallyEdited).toBe(false)
    expect(restoredSection.content.description).not.toBe('Custom copy.')

    const revisionBeforeDevice = manualLayout.revision
    const layoutRevisionBefore = manualLayout.layoutRevision
    const deviceResult = commandSetWireframeDevice(manualLayout, {
      pageId: 'page_inbox',
      device: 'mobile',
    })
    expect(deviceResult.ok).toBe(true)
    const mobileState = deviceResult.nextState!
    const mobilePage = mobileState.pages.find((page) => page.pageId === 'page_inbox')!
    expect(mobilePage.device).toBe('mobile')
    expect(mobilePage.sectionLayouts).toEqual(manualLayout.pages[0]!.sectionLayouts)
    expect(mobileState.revision).toBe(revisionBeforeDevice)
    expect(mobileState.layoutRevision).toBe(layoutRevisionBefore + 1)
    const positions = computeWireframePositions(mobileState.pages)
    expect(positions.page_inbox?.x).toBe(mobileState.positions.page_inbox?.x)
    expect(positions.page_reports?.x).toBe(mobileState.positions.page_reports?.x)
    expect(mobileState.pages[1]!.position!.x).toBeGreaterThan(
      mobileState.pages[0]!.position!.x + 390,
    )
  })
})

describe('R4 wireframe service persistence and revision conflicts', () => {
  it('persists canonical wireframe edits, device preferences, and viewport updates across reloads', async () => {
    const sitemap = sitemapState('proj_persist', [
      sitemapPage('page_inbox', 'Ticket Inbox', {
        sections: [{ id: 'sec_list', title: 'Ticket list' }],
      }),
    ])
    const project = buildProject({
      id: 'proj_persist',
      ownerId: OWNER_ID,
      sitemapState: sitemap,
    })
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const service = createMockProjectService()
    const snapshot = buildWireframeSourceSnapshot(sitemap)
    const initial = initializeFromSitemap(sitemap)
    const edited = commandUpdateWireframeSectionContent(initial, snapshot, {
      pageId: 'page_inbox',
      sectionId: 'sec_list',
      content: { description: 'Persisted custom copy.' },
    }).nextState!
    const withDevice = commandSetWireframeDevice(edited, {
      pageId: 'page_inbox',
      device: 'tablet',
    }).nextState!
    const revision = withDevice.revision

    const saved = await service.saveWireframe({
      ownerId: OWNER_ID,
      projectId: 'proj_persist',
      wireframeState: withDevice,
    })
    expect(saved.wireframeState?.pages[0]?.sectionLayouts[0]?.content.description).toBe(
      'Persisted custom copy.',
    )
    expect(saved.wireframeState?.pages[0]?.device).toBe('tablet')

    const viewport = { x: 12, y: -8, zoom: 0.75, canvasWidth: 1200, canvasHeight: 800 }
    const withViewport = await service.updateWireframeCanvas({
      ownerId: OWNER_ID,
      projectId: 'proj_persist',
      canvasState: { viewport },
    })
    expect(withViewport.wireframeState?.revision).toBe(revision)
    expect(withViewport.wireframeState?.canvasState.viewport).toEqual(viewport)

    const reloaded = await service.getProject({ ownerId: OWNER_ID, projectId: 'proj_persist' })
    expect(reloaded?.wireframeState?.revision).toBe(revision)
    expect(reloaded?.wireframeState?.pages[0]?.device).toBe('tablet')
    expect(reloaded?.wireframeState?.pages[0]?.sectionLayouts[0]?.content.description).toBe(
      'Persisted custom copy.',
    )
    expect(reloaded?.wireframeState?.canvasState.viewport).toEqual(viewport)
    expect(reloaded?.sitemapState?.pages[0]?.id).toBe('page_inbox')
  })

  it('rejects stale source revisions without overwriting newer manual edits, and keeps Scope features on page deletion', async () => {
    const original = sitemapState('proj_conflict', [
      sitemapPage('page_inbox', 'Ticket Inbox', {
        sections: [{ id: 'sec_list', title: 'Ticket list' }],
      }),
      sitemapPage('page_reports', 'Reports', { parentPageId: 'page_inbox', order: 1 }),
    ])
    const project = buildProject({
      id: 'proj_conflict',
      ownerId: OWNER_ID,
      sitemapState: original,
      featureCanvasState: {
        projectId: 'proj_conflict',
        hierarchyRevision: 'hier_conflict',
        discoveryRevision: 'disc',
        stackRevision: 'stack',
        nodes: [
          {
            id: 'root_conflict',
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
            parentId: 'root_conflict',
            title: 'Support',
            description: '',
            priority: null,
            order: 0,
          },
        ],
        positions: {},
        hasInitialLayout: true,
        collapsedIds: [],
        viewport: null,
        partialGeneration: null,
        scopeExclusions: [],
        updatedAt: NOW,
      },
    })
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const service = createMockProjectService()
    const initialSnapshot = buildWireframeSourceSnapshot(original)
    const initial = initializeFromSitemap(original)
    const manualOld = commandUpdateWireframeSectionContent(initial, initialSnapshot, {
      pageId: 'page_inbox',
      sectionId: 'sec_list',
      content: { description: 'Manual copy survives.' },
    }).nextState!

    // Sitemap advances to a newer revision while the wireframe still points at the old one.
    const renamed = commandUpdatePageMeta(original, {
      pageId: 'page_inbox',
      name: 'Support Queue',
    }).nextState!
    await service.saveSitemap({
      ownerId: OWNER_ID,
      projectId: 'proj_conflict',
      sitemapState: renamed,
    })

    await expect(
      service.saveWireframe({
        ownerId: OWNER_ID,
        projectId: 'proj_conflict',
        wireframeState: manualOld,
      }),
    ).rejects.toThrow(/out of sync/i)
    const afterRejected = await service.getProject({
      ownerId: OWNER_ID,
      projectId: 'proj_conflict',
    })
    expect(afterRejected?.wireframeState).toBeUndefined()

    const reconciled = reconcileWireframeWithSitemap(
      manualOld,
      buildWireframeSourceSnapshot(renamed),
      NOW,
    )
    expect(reconciled.pages[0]?.sectionLayouts[0]?.content.description).toBe(
      'Manual copy survives.',
    )
    await service.saveWireframe({
      ownerId: OWNER_ID,
      projectId: 'proj_conflict',
      wireframeState: reconciled,
    })
    await expect(
      service.saveWireframe({
        ownerId: OWNER_ID,
        projectId: 'proj_conflict',
        wireframeState: manualOld,
      }),
    ).rejects.toThrow(/out of sync/i)
    const persisted = await service.getProject({
      ownerId: OWNER_ID,
      projectId: 'proj_conflict',
    })
    const persistedWireframe = persisted?.wireframeState
    if (!persistedWireframe) {
      throw new Error('Expected the reconciled wireframe to be persisted.')
    }
    expect(persistedWireframe.sourceSitemapRevision).toBe(renamed.revision)
    expect(persistedWireframe.pages[0]?.sectionLayouts[0]?.content.description).toBe(
      'Manual copy survives.',
    )

    // Deleting a Sitemap page removes only the wireframe frame, never Scope features.
    const deleted = commandDeletePage(renamed, 'page_reports').nextState!
    const deletedSnapshot = buildWireframeSourceSnapshot(deleted)
    const afterDelete = reconcileWireframeWithSitemap(persistedWireframe, deletedSnapshot, NOW)
    expect(afterDelete.pages.map((page) => page.pageId)).toEqual(['page_inbox'])
    expect(afterDelete.positions.page_reports).toBeUndefined()
    expect(afterDelete.conflicts.some((conflict) => conflict.kind === 'missing-page')).toBe(true)
    const savedDeletion = await service.saveSitemap({
      ownerId: OWNER_ID,
      projectId: 'proj_conflict',
      sitemapState: deleted,
    })
    const finalProject = await service.saveWireframe({
      ownerId: OWNER_ID,
      projectId: 'proj_conflict',
      wireframeState: afterDelete,
    })
    expect(finalProject.featureCanvasState?.nodes).toEqual(savedDeletion.featureCanvasState?.nodes)
    expect(finalProject.wireframeState?.pages.map((page) => page.pageId)).toEqual(['page_inbox'])
  })
})
