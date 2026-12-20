// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlanningWorkflowLockedError } from '@/features/projects/domain/project-lifecycle'
import { useProjectsQuery } from '@/features/projects/hooks/use-projects'
import type { DiscoveryDraft } from '@/schemas/discovery'
import type { CanonicalProjectRecord } from '@/schemas/project'
import {
  TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
  applyProjectArtifactOverlay,
  readProjectArtifactOverlay,
  removeProjectArtifactOverlayEverywhere,
  writeProjectArtifactOverlay,
} from '@/services/project-artifacts'
import { serverProjectService } from '@/services/project-client'
import {
  MOCK_PROJECTS_STORAGE_KEY,
  clearMockProjectLibrary,
  seedMockProjectLibrary,
} from '@/services/mock/projects'

const projectFns = vi.hoisted(() => ({
  listProjectsFn: vi.fn(),
  getProjectFn: vi.fn(),
  createDraftProjectFn: vi.fn(),
  renameProjectFn: vi.fn(),
  archiveProjectFn: vi.fn(),
  restoreProjectFn: vi.fn(),
  deleteProjectFn: vi.fn(),
  transitionProjectWorkspaceFn: vi.fn(),
}))

vi.mock('@/services/project-functions', () => projectFns)

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const OWNER_A = '11111111-1111-4111-8111-111111111111'
const OWNER_B = '22222222-2222-4222-8222-222222222222'
const PROJECT_ID = 'proj_adapter_workspace'
const NOW = '2026-12-01T10:00:00.000Z'

function makeDiscoveryDraft(overrides: Partial<DiscoveryDraft> = {}): DiscoveryDraft {
  return {
    ideaText: 'Initial idea text',
    categoryKey: 'generic',
    inferredName: 'Atlas Planner',
    analysisSummary: 'Initial summary',
    currentQuestionIndex: 0,
    viewMode: 'questions',
    questions: [],
    answers: {},
    updatedAt: NOW,
    ...overrides,
  }
}

function makeCanonical(overrides: Partial<CanonicalProjectRecord> = {}): CanonicalProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_A,
    name: 'Atlas Planner',
    description: 'Initial idea text',
    lifecycle: 'active',
    planningStage: 'discovery',
    isDraft: true,
    revision: 0,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    mainPreview: {
      kind: 'brief',
      documentLabel: 'Idea Brief',
      overviewHeading: 'Idea summary',
      guidanceText: 'Initial summary',
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    discoveryDraft: makeDiscoveryDraft(),
    confirmedDiscovery: null,
    ...overrides,
  }
}

function seedLocalArtifactPreview(ownerId = OWNER_A, projectId = PROJECT_ID) {
  writeProjectArtifactOverlay(ownerId, projectId, {
    mainPreview: {
      kind: 'prd',
      documentLabel: 'Spec',
      overviewHeading: 'Local artifact preview',
      guidanceText: 'Deferred local artifact',
    },
    discoveryDraft: makeDiscoveryDraft({ ideaText: 'Locally edited discovery draft' }),
  })
}

async function flushUi(rounds = 6) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

describe('P04 server project service adapter', () => {
  beforeEach(() => {
    window.localStorage.clear()
    clearMockProjectLibrary()
    vi.clearAllMocks()
  })

  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('delegates list/get to server transport, attaches only the canonical owner overlay, and preserves legacy data', async () => {
    seedMockProjectLibrary({ ownerId: OWNER_A })
    const legacyBefore = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)
    expect(legacyBefore).not.toBeNull()
    seedLocalArtifactPreview()
    const canonical = makeCanonical()
    projectFns.listProjectsFn.mockResolvedValue({ ok: true, projects: [canonical] })
    projectFns.getProjectFn.mockResolvedValue({ ok: true, project: canonical })

    const projects = await serverProjectService.listProjects({ ownerId: 'browser-spoofed-owner' })
    expect(projectFns.listProjectsFn).toHaveBeenCalledWith()
    expect(projects).toHaveLength(1)
    expect(projects[0]?.name).toBe('Atlas Planner')
    expect(projects[0]?.ownerId).toBe(OWNER_A)
    expect(projects[0]?.revision).toBe(0)
    expect(projects[0]?.mainPreview.documentLabel).toBe('Spec')
    expect(projects[0]?.discoveryDraft?.ideaText).toBe('Locally edited discovery draft')
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(legacyBefore)

    const project = await serverProjectService.getProject({
      ownerId: 'browser-spoofed-owner',
      projectId: PROJECT_ID,
    })
    expect(projectFns.getProjectFn).toHaveBeenCalledWith({ data: { projectId: PROJECT_ID } })
    expect(project?.name).toBe('Atlas Planner')
    expect(project?.mainPreview.documentLabel).toBe('Spec')
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(legacyBefore)

    // Missing project returns null; database failure surfaces an error and never
    // falls back to fixtures or browser-local prototype projects.
    projectFns.getProjectFn.mockResolvedValueOnce({ ok: false, reason: 'not-found' })
    expect(
      await serverProjectService.getProject({ ownerId: OWNER_A, projectId: 'proj_missing' }),
    ).toBeNull()

    projectFns.listProjectsFn.mockResolvedValueOnce({ ok: false, reason: 'unavailable' })
    await expect(serverProjectService.listProjects({ ownerId: OWNER_A })).rejects.toThrow(
      'Could not load projects',
    )

    projectFns.getProjectFn.mockResolvedValueOnce({ ok: false, reason: 'unavailable' })
    await expect(
      serverProjectService.getProject({ ownerId: OWNER_A, projectId: PROJECT_ID }),
    ).rejects.toThrow('Could not load project')
  })

  it('prevents local overlay data from overriding canonical metadata and isolates accounts', async () => {
    // Corrupt/hostile overlay attempting to set canonical columns is rejected
    // outright by the artifact-only schema.
    window.localStorage.setItem(
      TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        owners: {
          [OWNER_A]: {
            [PROJECT_ID]: {
              name: 'Hijacked Name',
              ownerId: OWNER_B,
              lifecycle: 'archived',
              planningStage: 'workspace',
              revision: 99,
              updatedAt: '2030-01-01T00:00:00.000Z',
            },
          },
        },
      }),
    )
    const canonical = makeCanonical()
    projectFns.getProjectFn.mockResolvedValue({ ok: true, project: canonical })
    const project = await serverProjectService.getProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
    })
    expect(project).toEqual(canonical)

    // Valid overlay for Owner A is never attached to Owner B's canonical project.
    seedLocalArtifactPreview(OWNER_A, PROJECT_ID)
    const canonicalForB = makeCanonical({ ownerId: OWNER_B })
    expect(applyProjectArtifactOverlay(canonicalForB).mainPreview.documentLabel).toBe('Idea Brief')
    expect(applyProjectArtifactOverlay(canonical).mainPreview.documentLabel).toBe('Spec')
  })

  it('sends only allowed mutation fields, requires revision, and preserves/removes overlay coherently', async () => {
    seedLocalArtifactPreview(OWNER_A, PROJECT_ID)

    projectFns.createDraftProjectFn.mockResolvedValue({
      ok: true,
      project: makeCanonical({ id: 'proj_created', revision: 0 }),
    })
    await serverProjectService.createDraftProject({
      ownerId: 'spoofed',
      projectId: 'proj_created',
      name: 'Created',
      description: 'Created description',
      discoveryDraft: makeDiscoveryDraft(),
      delayMs: 10,
    })
    expect(projectFns.createDraftProjectFn).toHaveBeenCalledWith({
      data: {
        projectId: 'proj_created',
        name: 'Created',
        description: 'Created description',
        discoveryDraft: makeDiscoveryDraft(),
      },
    })
    const createPayload = projectFns.createDraftProjectFn.mock.calls[0]?.[0] as {
      data: Record<string, unknown>
    }
    expect('ownerId' in createPayload.data).toBe(false)
    expect('delayMs' in createPayload.data).toBe(false)

    await expect(
      serverProjectService.renameProject({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        name: 'No revision',
      }),
    ).rejects.toThrow('revision is required')
    expect(projectFns.renameProjectFn).not.toHaveBeenCalled()

    projectFns.renameProjectFn.mockResolvedValue({
      ok: true,
      project: makeCanonical({
        name: 'Renamed',
        revision: 1,
        updatedAt: '2026-12-02T00:00:00.000Z',
      }),
    })
    const renamed = await serverProjectService.renameProject({
      ownerId: 'spoofed',
      projectId: PROJECT_ID,
      name: '  Renamed  ',
      expectedRevision: 0,
    })
    expect(projectFns.renameProjectFn).toHaveBeenCalledWith({
      data: { projectId: PROJECT_ID, name: 'Renamed', expectedRevision: 0 },
    })
    expect(renamed.name).toBe('Renamed')
    expect(renamed.revision).toBe(1)
    expect(renamed.mainPreview.documentLabel).toBe('Spec')

    projectFns.archiveProjectFn.mockResolvedValue({
      ok: true,
      project: makeCanonical({
        lifecycle: 'archived',
        archivedAt: '2026-12-03T00:00:00.000Z',
        revision: 2,
      }),
    })
    const archived = await serverProjectService.archiveProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      expectedRevision: 1,
    })
    expect(projectFns.archiveProjectFn).toHaveBeenCalledWith({
      data: { projectId: PROJECT_ID, expectedRevision: 1 },
    })
    expect(archived.lifecycle).toBe('archived')
    expect(archived.mainPreview.documentLabel).toBe('Spec')

    projectFns.restoreProjectFn.mockResolvedValue({
      ok: true,
      project: makeCanonical({ lifecycle: 'active', revision: 3 }),
    })
    const restored = await serverProjectService.restoreProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      expectedRevision: 2,
    })
    expect(restored.lifecycle).toBe('active')
    expect(restored.mainPreview.documentLabel).toBe('Spec')
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)).not.toBeNull()

    projectFns.deleteProjectFn.mockResolvedValue({ ok: true, deletedId: PROJECT_ID })
    await serverProjectService.deleteProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      expectedRevision: 3,
    })
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)).toBeNull()
  })

  it('runs the workspace compatibility flow through narrow server transitions and the local overlay', async () => {
    let serverProject = makeCanonical({
      planningStage: 'discovery',
      revision: 0,
      updatedAt: NOW,
    })
    projectFns.getProjectFn.mockImplementation(async () => ({
      ok: true,
      project: serverProject,
    }))
    projectFns.transitionProjectWorkspaceFn.mockImplementation(
      async ({
        data,
      }: {
        data: {
          projectId: string
          transition: { type: string; name?: string; description?: string }
        }
      }) => {
        const { transition } = data
        const nextRevision = serverProject.revision + 1
        const nextUpdatedAt = new Date(Date.parse(serverProject.updatedAt) + 1000).toISOString()
        if (transition.type === 'discovery-draft') {
          serverProject = {
            ...serverProject,
            name: transition.name ?? serverProject.name,
            description: transition.description ?? serverProject.description,
            planningStage: 'discovery',
            revision: nextRevision,
            updatedAt: nextUpdatedAt,
          }
        } else if (transition.type === 'discovery-completed') {
          serverProject = {
            ...serverProject,
            planningStage: 'tech-stack',
            revision: nextRevision,
            updatedAt: nextUpdatedAt,
          }
        } else if (transition.type === 'workspace-saved') {
          serverProject = { ...serverProject, revision: nextRevision, updatedAt: nextUpdatedAt }
        }
        return { ok: true, project: serverProject }
      },
    )
    projectFns.renameProjectFn.mockImplementation(async ({ data }: { data: { name: string } }) => {
      serverProject = {
        ...serverProject,
        name: data.name,
        revision: serverProject.revision + 1,
        updatedAt: new Date(Date.parse(serverProject.updatedAt) + 1000).toISOString(),
      }
      return { ok: true, project: serverProject }
    })

    // Existing workspace consumer receives a valid project contract from create/get.
    projectFns.createDraftProjectFn.mockResolvedValue({ ok: true, project: serverProject })
    const created = await serverProjectService.createDraftProject({
      ownerId: OWNER_A,
      name: 'Atlas Planner',
      description: 'Initial idea text',
      discoveryDraft: makeDiscoveryDraft(),
    })
    expect(created.discoveryDraft?.ideaText).toBe('Initial idea text')

    const opened = await serverProjectService.getProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
    })
    expect(opened?.planningStage).toBe('discovery')

    // Discovery draft save updates canonical metadata via a narrow transition and
    // stores the deferred draft/preview in the local overlay.
    const draft = makeDiscoveryDraft({
      ideaText: 'Updated discovery answers',
      inferredName: 'Atlas Planner',
    })
    const saved = await serverProjectService.saveDiscoveryDraft({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      name: 'Atlas Planner',
      description: 'Updated discovery answers',
      discoveryDraft: draft,
      planningStage: 'discovery',
    })
    expect(projectFns.getProjectFn).toHaveBeenCalledWith({ data: { projectId: PROJECT_ID } })
    expect(projectFns.transitionProjectWorkspaceFn).toHaveBeenCalledWith({
      data: {
        projectId: PROJECT_ID,
        transition: {
          type: 'discovery-draft',
          name: 'Atlas Planner',
          description: 'Updated discovery answers',
        },
      },
    })
    expect(saved.revision).toBe(1)
    expect(saved.planningStage).toBe('discovery')
    expect(saved.discoveryDraft?.ideaText).toBe('Updated discovery answers')
    expect(saved.mainPreview.documentLabel).toBe('Discovery Brief')

    // Refresh returns canonical metadata + persisted local artifacts.
    const refreshed = await serverProjectService.getProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
    })
    expect(refreshed?.revision).toBe(1)
    expect(refreshed?.discoveryDraft?.ideaText).toBe('Updated discovery answers')

    // Rename preserves deferred artifact state without regenerating it.
    const renamed = await serverProjectService.renameProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      name: 'Atlas Planner V2',
      expectedRevision: 1,
    })
    expect(renamed.name).toBe('Atlas Planner V2')
    expect(renamed.discoveryDraft?.ideaText).toBe('Updated discovery answers')
    expect(renamed.mainPreview.documentLabel).toBe('Discovery Brief')

    // Completing discovery moves the canonical stage and keeps local artifacts.
    const completed = await serverProjectService.completeDiscovery({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      draft,
      confirmedDiscovery: {
        projectId: PROJECT_ID,
        projectName: 'Atlas Planner V2',
        ideaText: draft.ideaText,
        categoryKey: draft.categoryKey,
        analysisSummary: draft.analysisSummary,
        items: [],
        confirmedAt: NOW,
      },
    })
    expect(completed.planningStage).toBe('tech-stack')
    expect(completed.confirmedDiscovery?.projectName).toBe('Atlas Planner V2')
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)?.confirmedDiscovery?.projectName).toBe(
      'Atlas Planner V2',
    )

    // Deleted projects reject stale workspace mutations and are never resurrected.
    removeProjectArtifactOverlayEverywhere(PROJECT_ID)
    projectFns.getProjectFn.mockResolvedValue({ ok: false, reason: 'not-found' })
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: draft,
      }),
    ).rejects.toThrow('Draft project no longer exists.')
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)).toBeNull()
  })

  it('rejects archived and planning-locked workspace transitions without writing overlay', async () => {
    projectFns.getProjectFn.mockResolvedValue({
      ok: true,
      project: makeCanonical({ planningStage: 'workspace', lifecycle: 'active' }),
    })
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: makeDiscoveryDraft(),
      }),
    ).rejects.toBeInstanceOf(PlanningWorkflowLockedError)
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)).toBeNull()
    expect(projectFns.transitionProjectWorkspaceFn).not.toHaveBeenCalled()

    projectFns.getProjectFn.mockResolvedValue({
      ok: true,
      project: makeCanonical({
        planningStage: 'discovery',
        lifecycle: 'archived',
        archivedAt: NOW,
      }),
    })
    projectFns.transitionProjectWorkspaceFn.mockResolvedValueOnce({
      ok: false,
      reason: 'archived',
    })
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: makeDiscoveryDraft(),
      }),
    ).rejects.toThrow('Archived projects cannot be modified')
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)).toBeNull()
  })

  it('default runtime query hooks use the server transport and never fall back to mock fixtures', async () => {
    seedMockProjectLibrary({ ownerId: 'hook-owner' })
    const canonical = makeCanonical({ ownerId: 'hook-owner', name: 'Server Project' })
    projectFns.listProjectsFn.mockResolvedValue({ ok: true, projects: [canonical] })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root: Root = createRoot(container)

    function Probe() {
      const query = useProjectsQuery('hook-owner')
      if (query.isError) return <div>library-error</div>
      if (query.isLoading) return <div>library-loading</div>
      return <div>library:{query.data?.map((item) => item.name).join(',')}</div>
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Probe />
        </QueryClientProvider>,
      )
    })
    await flushUi()

    expect(projectFns.listProjectsFn).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('library:Server Project')
    expect(container.textContent).not.toContain('Fintrack')

    // Database failure renders an error state, not an empty successful result or
    // the legacy fixture library.
    projectFns.listProjectsFn.mockResolvedValueOnce({ ok: false, reason: 'unavailable' })
    queryClient.removeQueries({ queryKey: ['projects'] })
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Probe />
        </QueryClientProvider>,
      )
    })
    await flushUi()
    expect(container.textContent).toContain('library-error')
    expect(container.textContent).not.toContain('Fintrack')

    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it('keeps prototype fixture storage separate from the transitional artifact key', () => {
    seedLocalArtifactPreview()
    const raw = window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
    expect(raw).not.toBeNull()
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBeNull()
    expect((raw ?? '').includes(PROJECT_ID)).toBe(true)
    expect(Array.isArray(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY))).toBe(false)
  })
})
