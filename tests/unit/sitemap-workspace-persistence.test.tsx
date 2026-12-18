// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CanvasSaveStatus } from '@/features/feature-canvas/store/feature-canvas-store'
import { computeHierarchyRevision } from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeSitemapRevision } from '@/features/sitemap/domain/sitemap-commands'
import type { ProjectSitemapState, SitemapPage } from '@/features/sitemap/domain/sitemap-schema'
import {
  useSitemapWorkspace,
  type SitemapWorkspace,
} from '@/features/sitemap/hooks/use-sitemap-workspace'
import { ProjectRecordSchema, type ProjectRecord } from '@/schemas/project'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER_ID = 'user_r3_status'
const PROJECT_ID = 'proj_r3_status'
const NOW = '2026-12-18T10:00:00.000Z'

async function flushUi(rounds = 10) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 10))
    })
  }
}

function seedProject(): ProjectRecord {
  const pages: SitemapPage[] = [
    {
      id: 'page_tickets',
      parentPageId: null,
      name: 'Tickets',
      slug: '/tickets',
      title: 'Tickets | Helpdesk',
      description: 'Ticket queue.',
      sections: [
        {
          id: 'sec_list',
          title: 'Ticket list',
          linkedFeatureIds: [],
          order: 0,
        },
      ],
      linkedFeatureIds: [],
      order: 0,
    },
  ]
  const sitemapState: ProjectSitemapState = {
    projectId: PROJECT_ID,
    revision: computeSitemapRevision(pages),
    sourceHierarchyRevision: computeHierarchyRevision([]),
    applicability: 'applicable',
    notApplicableReason: '',
    pages,
    positions: { page_tickets: { x: 96, y: 96 } },
    hasInitialLayout: true,
    viewport: null,
    generatorVersion: 2,
    updatedAt: NOW,
  }
  return ProjectRecordSchema.parse({
    id: PROJECT_ID,
    ownerId: TEST_USER_ID,
    name: 'Helpdesk',
    description: 'Support workspace.',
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
      featureItems: ['Tickets'],
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    sitemapState,
  })
}

function WorkspaceProbe({
  project,
  projectService,
  onWorkspace,
}: {
  project: ProjectRecord
  projectService: ProjectService
  onWorkspace: (workspace: SitemapWorkspace) => void
}) {
  const workspace = useSitemapWorkspace({
    project,
    canvasState: null,
    ownerId: TEST_USER_ID,
    projectService,
    referenceMode: false,
  })
  onWorkspace(workspace)
  return null
}

describe('Sitemap workspace layout persistence', () => {
  let container: HTMLDivElement
  let root: Root
  let queryClient: QueryClient

  beforeEach(() => {
    clearMockProjectLibrary()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    queryClient.clear()
    container.remove()
    clearMockProjectLibrary()
    vi.restoreAllMocks()
  })

  it('persists pan, zoom, and node position changes without reporting content edits', async () => {
    const seeded = seedProject()
    seedMockProjectLibrary({ ownerId: TEST_USER_ID, projects: [seeded] })
    const projectService = createMockProjectService()
    const saveSpy = vi.spyOn(projectService, 'saveSitemap')

    const workspaceRef: { current: SitemapWorkspace | null } = { current: null }
    const statuses: CanvasSaveStatus[] = []
    let lastStatus: CanvasSaveStatus | null = null
    const onWorkspace = (next: SitemapWorkspace) => {
      workspaceRef.current = next
      if (lastStatus !== null && next.saveStatus !== lastStatus) {
        statuses.push(next.saveStatus)
      }
      lastStatus = next.saveStatus
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <WorkspaceProbe
            project={seeded}
            projectService={projectService}
            onWorkspace={onWorkspace}
          />
        </QueryClientProvider>,
      )
    })
    await flushUi(3)
    expect(workspaceRef.current?.saveStatus).toBe('saved')
    expect(workspaceRef.current?.state?.revision).toBe(seeded.sitemapState?.revision)
    lastStatus = workspaceRef.current?.saveStatus ?? null
    statuses.length = 0

    const viewport = { x: 42, y: -18, zoom: 0.8, canvasWidth: 1200, canvasHeight: 800 }
    await act(async () => {
      workspaceRef.current?.setViewport(viewport)
    })
    await flushUi(2)
    expect(workspaceRef.current?.saveStatus).toBe('saved')
    expect(statuses).toEqual([])

    await flushUi(40)
    expect(statuses).toEqual([])
    expect(workspaceRef.current?.saveStatus).toBe('saved')
    expect(saveSpy).toHaveBeenCalledTimes(1)

    const afterViewport = await projectService.getProject({
      ownerId: TEST_USER_ID,
      projectId: PROJECT_ID,
    })
    expect(afterViewport?.sitemapState?.viewport).toEqual(viewport)
    expect(afterViewport?.sitemapState?.revision).toBe(seeded.sitemapState?.revision)

    // Dragging a page changes layout only and stays silent as well.
    await act(async () => {
      workspaceRef.current?.movePagePosition({ page_tickets: { x: 333, y: 222 } })
    })
    await flushUi(2)
    expect(workspaceRef.current?.saveStatus).toBe('saved')
    expect(statuses).toEqual([])
    await flushUi(40)
    expect(statuses).toEqual([])
    const afterMove = await projectService.getProject({
      ownerId: TEST_USER_ID,
      projectId: PROJECT_ID,
    })
    expect(afterMove?.sitemapState?.positions.page_tickets).toEqual({ x: 333, y: 222 })
    expect(afterMove?.sitemapState?.viewport).toEqual(viewport)

    // A real content edit still reports dirty -> saving -> saved and persists.
    await act(async () => {
      workspaceRef.current?.renamePage('page_tickets', 'Support queue')
    })
    expect(workspaceRef.current?.saveStatus).toBe('dirty')
    await flushUi(70)
    expect(statuses).toContain('dirty')
    expect(workspaceRef.current?.saveStatus).toBe('saved')
    const afterRename = await projectService.getProject({
      ownerId: TEST_USER_ID,
      projectId: PROJECT_ID,
    })
    expect(afterRename?.sitemapState?.pages[0]?.name).toBe('Support queue')
    expect(afterRename?.sitemapState?.viewport).toEqual(viewport)
    expect(afterRename?.sitemapState?.positions.page_tickets).toEqual({ x: 333, y: 222 })
  })
})
