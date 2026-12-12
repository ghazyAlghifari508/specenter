// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { detectUpstreamContextDrift } from '@/features/prd/domain/context-sync'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import { EMPTY_NAME_ERROR, validateProjectName } from '@/schemas/project'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  MOCK_PROJECTS_STORAGE_KEY,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { getAccountInitials } from '@/lib/account-identity'
import {
  filterProjects,
  formatProjectCount,
  formatProjectMetadataLabel,
  sortProjects,
} from '@/features/projects/project-library-utils'

const OWNER_A = 'mock-user-google-01'
const OWNER_B = 'mock-user-github-01'

describe('F10 Project Data Foundation, Search & Sorting', () => {
  beforeEach(() => {
    window.localStorage.clear()
    clearMockProjectLibrary()
  })

  it('initializes the 8 FigCraft fixture projects (6 active, 2 archived) with coherent artifacts', async () => {
    const service = createMockProjectService()
    const projects = await service.listProjects({ ownerId: OWNER_A })

    const active = projects.filter((item) => item.lifecycle === 'active')
    const archived = projects.filter((item) => item.lifecycle === 'archived')

    expect(projects).toHaveLength(8)
    expect(active).toHaveLength(6)
    expect(archived).toHaveLength(2)

    const fintrack = projects.find((item) => item.id === 'proj_fintrack')
    expect(fintrack?.name).toBe('Fintrack')
    expect(fintrack?.mainPreview.kind).toBe('prd')
    expect(fintrack?.acceptancePreview?.code).toBe('AC-01')
    expect(fintrack?.taskGraphPreview?.outcomeLabel).toBe('Expenses')

    const learnspace = projects.find((item) => item.id === 'proj_learnspace')
    expect(learnspace?.acceptancePreview?.code).toBe('AC-04')
    expect(learnspace?.taskGraphPreview).toBeNull()

    const shoplane = projects.find((item) => item.id === 'proj_shoplane')
    expect(shoplane?.mainPreview.kind).toBe('features')
    expect(shoplane?.isDraft).toBe(true)
    expect(shoplane?.acceptancePreview).toBeNull()
    expect(shoplane?.taskGraphPreview).toBeNull()

    const booknest = projects.find((item) => item.id === 'proj_booknest')
    expect(booknest?.mainPreview.kind).toBe('brief')
    expect(booknest?.mainPreview.guidanceText).toBe(
      'Continue discovery to generate features and Spec',
    )
    expect(booknest?.isDraft).toBe(true)
    expect(fintrack?.featureCanvasState?.nodes.some((node) => node.id === 'feat_add_tx')).toBe(true)
  })

  it.each([
    { label: 'before feature seeding', alreadySeeded: false },
    { label: 'after an earlier feature-only migration', alreadySeeded: true },
  ])(
    'repairs legacy Fintrack feature hierarchy and avoids a false PRD drift notice $label',
    async ({ alreadySeeded }) => {
      const legacyProjects = createSourceProjectFixtures(OWNER_A).map((project) => {
        if (project.id !== 'proj_fintrack') return project

        const projectWithoutFeatures = { ...project, featureCanvasState: null }
        const initialPrd = initializePrdWorkspaceFromProject(projectWithoutFeatures)
        if (!initialPrd.ok) throw new Error(initialPrd.error)
        const legacyPrdState = {
          ...initialPrd.state,
          document: { ...initialPrd.state.document, sectionMappings: [] },
        }

        return {
          ...projectWithoutFeatures,
          featureCanvasState: alreadySeeded ? project.featureCanvasState : null,
          prdWorkspaceState: legacyPrdState,
        }
      })
      seedMockProjectLibrary({ ownerId: OWNER_A, projects: legacyProjects })

      const projects = await createMockProjectService().listProjects({ ownerId: OWNER_A })
      const fintrack = projects.find((project) => project.id === 'proj_fintrack')

      expect(fintrack?.featureCanvasState?.nodes.some((node) => node.id === 'feat_add_tx')).toBe(
        true,
      )
      expect(fintrack?.prdWorkspaceState?.document.sourceFeatureRevision).toBe(
        fintrack?.featureCanvasState?.hierarchyRevision,
      )
      if (!fintrack?.prdWorkspaceState) throw new Error('Expected the saved PRD workspace state')
      expect(
        fintrack.prdWorkspaceState.document.sectionMappings.some((mapping) =>
          mapping.sourceFeatureIds.includes('feat_add_tx'),
        ),
      ).toBe(true)
      expect(
        detectUpstreamContextDrift(fintrack, fintrack.prdWorkspaceState.document).changed,
      ).toBe(false)
    },
  )

  it('distinguishes an intentionally initialized empty collection from uninitialized storage and never reseeds it', async () => {
    seedMockProjectLibrary({
      ownerId: OWNER_A,
      initialized: true,
      projects: [],
    })

    const service = createMockProjectService()
    const listFirst = await service.listProjects({ ownerId: OWNER_A })
    const listSecond = await service.listProjects({ ownerId: OWNER_A })

    expect(listFirst).toEqual([])
    expect(listSecond).toEqual([])
  })

  it('handles corrupt persisted JSON safely and isolates owners cleanly', async () => {
    window.localStorage.setItem(MOCK_PROJECTS_STORAGE_KEY, '{corrupt-json')
    const service = createMockProjectService()

    const projectsA = await service.listProjects({ ownerId: OWNER_A })
    expect(projectsA).toHaveLength(8)

    await service.deleteProject({ ownerId: OWNER_A, projectId: 'proj_fintrack' })
    const projectsAAfterDelete = await service.listProjects({ ownerId: OWNER_A })
    expect(projectsAAfterDelete).toHaveLength(7)

    // Deleting for Owner A does not delete Owner B's collection
    const projectsB = await service.listProjects({ ownerId: OWNER_B })
    expect(projectsB).toHaveLength(8)
  })

  it('validates names, enforces lifecycle boundaries, and persists rename/archive/restore/delete across fresh service instances', async () => {
    const emptyCheck = validateProjectName('   ')
    expect(emptyCheck.valid).toBe(false)
    expect(emptyCheck.error).toBe(EMPTY_NAME_ERROR)

    const intlCheck = validateProjectName('  Keuangan 日本語  ')
    expect(intlCheck.valid).toBe(true)
    expect(intlCheck.trimmed).toBe('Keuangan 日本語')

    const service = createMockProjectService()
    await service.listProjects({ ownerId: OWNER_A })

    const renamed = await service.renameProject({
      ownerId: OWNER_A,
      projectId: 'proj_fintrack',
      name: 'Fintrack Pro',
    })
    expect(renamed.name).toBe('Fintrack Pro')
    expect(renamed.id).toBe('proj_fintrack')

    const archived = await service.archiveProject({
      ownerId: OWNER_A,
      projectId: 'proj_fintrack',
    })
    expect(archived.lifecycle).toBe('archived')
    expect(archived.archivedAt).not.toBeNull()

    await expect(
      service.archiveProject({ ownerId: OWNER_A, projectId: 'proj_fintrack' }),
    ).rejects.toThrow('already archived')

    const restored = await service.restoreProject({
      ownerId: OWNER_A,
      projectId: 'proj_fintrack',
    })
    expect(restored.lifecycle).toBe('active')
    expect(restored.archivedAt).toBeNull()
    expect(restored.name).toBe('Fintrack Pro')

    await expect(
      service.restoreProject({ ownerId: OWNER_A, projectId: 'proj_fintrack' }),
    ).rejects.toThrow('Only archived projects')

    await service.deleteProject({ ownerId: OWNER_A, projectId: 'proj_shoplane' })

    // Fresh service instance reads persisted mutations cleanly
    const freshService = createMockProjectService()
    const reloaded = await freshService.listProjects({ ownerId: OWNER_A })
    expect(reloaded).toHaveLength(7)
    expect(reloaded.find((item) => item.id === 'proj_fintrack')?.name).toBe('Fintrack Pro')
    expect(reloaded.find((item) => item.id === 'proj_shoplane')).toBeUndefined()
  })

  it('filters case-insensitively with whitespace normalization without mixing archived items into active search', async () => {
    const service = createMockProjectService()
    const projects = await service.listProjects({ ownerId: OWNER_A })

    const activeFin = filterProjects(projects, { lifecycle: 'active', searchQuery: '  FIN ' })
    expect(activeFin.map((item) => item.name)).toEqual(['Fintrack'])

    // Pulseboard is archived, so active search for "pulse" returns 0 while archived returns 1
    expect(filterProjects(projects, { lifecycle: 'active', searchQuery: 'pulse' })).toHaveLength(0)
    expect(
      filterProjects(projects, { lifecycle: 'archived', searchQuery: 'pulse' }).map((p) => p.name),
    ).toEqual(['Pulseboard'])
  })

  it('sorts projects accurately without mutating source array and applies deterministic tie-breakers', async () => {
    const service = createMockProjectService()
    const projects = await service.listProjects({ ownerId: OWNER_A })
    const active = filterProjects(projects, { lifecycle: 'active', searchQuery: '' })
    const originalIds = active.map((item) => item.id)

    const byNameAsc = sortProjects(active, 'name-asc')
    expect(byNameAsc.map((item) => item.name)).toEqual([
      'Booknest',
      'Campus Hub',
      'Fintrack',
      'Learnspace',
      'Shoplane',
      'Sprintboard',
    ])

    const byNameDesc = sortProjects(active, 'name-desc')
    expect(byNameDesc.map((item) => item.name)).toEqual([
      'Sprintboard',
      'Shoplane',
      'Learnspace',
      'Fintrack',
      'Campus Hub',
      'Booknest',
    ])

    const byLastModified = sortProjects(active, 'last-modified')
    expect(byLastModified[0]?.name).toBe('Fintrack')

    const byRecentlyCreated = sortProjects(active, 'recently-created')
    expect(byRecentlyCreated[0]?.name).toBe('Booknest')

    // Source array was never mutated
    expect(active.map((item) => item.id)).toEqual(originalIds)

    // Equal timestamps resolve deterministically by stable project ID
    const identicalTime = '2026-11-29T10:00:00.000Z'
    const tied = [
      { ...active[1]!, id: 'proj_z', updatedAt: identicalTime },
      { ...active[0]!, id: 'proj_a', updatedAt: identicalTime },
    ]
    expect(sortProjects(tied, 'last-modified').map((item) => item.id)).toEqual(['proj_a', 'proj_z'])
  })

  it('derives initials, counts, and metadata labels coherently', () => {
    expect(getAccountInitials('Jordan Lee')).toBe('JL')
    expect(getAccountInitials('Alex')).toBe('A')
    expect(getAccountInitials('   ')).toBeNull()
    expect(formatProjectCount(1)).toBe('1 project')
    expect(formatProjectCount(6)).toBe('6 projects')

    const now = Date.parse('2026-11-29T12:00:00.000Z')
    expect(
      formatProjectMetadataLabel(
        { lifecycle: 'archived', isDraft: false, updatedAt: '2026-11-28T12:00:00.000Z' },
        now,
      ),
    ).toBe('Archived')
    expect(
      formatProjectMetadataLabel(
        { lifecycle: 'active', isDraft: true, updatedAt: '2026-11-28T12:00:00.000Z' },
        now,
      ),
    ).toBe('Draft')
    expect(
      formatProjectMetadataLabel(
        { lifecycle: 'active', isDraft: false, updatedAt: '2026-11-29T10:00:00.000Z' },
        now,
      ),
    ).toBe('Edited 2h ago')
    expect(
      formatProjectMetadataLabel(
        { lifecycle: 'active', isDraft: false, updatedAt: '2026-11-29T11:59:50.000Z' },
        now,
      ),
    ).toBe('Edited just now')
  })
})
