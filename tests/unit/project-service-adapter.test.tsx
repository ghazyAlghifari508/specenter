// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlanningWorkflowLockedError } from '@/features/projects/domain/project-lifecycle'
import {
  projectQueryKeys,
  useProjectsQuery,
  useSaveDiscoveryDraftMutation,
} from '@/features/projects/hooks/use-projects'
import type { ConfirmedDiscoveryContext, DiscoveryDraft } from '@/schemas/discovery'
import type { CanonicalProjectRecord } from '@/schemas/project'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  type FeatureGenerationHandoff,
  type ProjectTechStackDraft,
} from '@/schemas/tech-stack'
import {
  TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
  applyProjectArtifactOverlay,
  applyProjectArtifactOverlays,
  readProjectArtifactOverlay,
  writeProjectArtifactOverlay,
} from '@/services/project-artifacts'
import { serverProjectService } from '@/services/project-client'
import {
  MOCK_PROJECTS_STORAGE_KEY,
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectRecord } from '@/schemas/project'

const projectFns = vi.hoisted(() => ({
  listProjectsFn: vi.fn(),
  getProjectFn: vi.fn(),
  createDraftProjectFn: vi.fn(),
  renameProjectFn: vi.fn(),
  archiveProjectFn: vi.fn(),
  restoreProjectFn: vi.fn(),
  deleteProjectFn: vi.fn(),
  saveDiscoveryDraftFn: vi.fn(),
  completeDiscoveryFn: vi.fn(),
  saveTechStackDraftFn: vi.fn(),
  completeTechStackAndGenerateFeaturesFn: vi.fn(),
  transitionProjectWorkspaceFn: vi.fn(),
  saveProjectAssistantStateFn: vi.fn(),
}))

vi.mock('@/services/project-functions', () => projectFns)

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const OWNER_A = '11111111-1111-4111-8111-111111111111'
const OWNER_B = '22222222-2222-4222-8222-222222222222'
const PROJECT_ID = 'proj_adapter_workspace'
const NOW = '2026-12-01T10:00:00.000Z'

interface RawArtifactEnvelope {
  owners?: Record<string, Record<string, Record<string, unknown>>>
}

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

function makeConfirmedDiscovery(
  overrides: Partial<ConfirmedDiscoveryContext> = {},
): ConfirmedDiscoveryContext {
  const draft = makeDiscoveryDraft()
  return {
    projectId: PROJECT_ID,
    projectName: 'Atlas Planner',
    ideaText: draft.ideaText,
    categoryKey: draft.categoryKey,
    analysisSummary: draft.analysisSummary,
    items: [],
    resolvedConflictIds: [],
    confirmedAt: NOW,
    ...overrides,
  }
}

function makeStackDraft(
  confirmedDiscovery: ConfirmedDiscoveryContext,
  overrides: Partial<ProjectTechStackDraft> = {},
): ProjectTechStackDraft {
  const categories = [
    {
      id: 'frontend',
      name: 'Frontend',
      description: 'Client UI',
      required: true,
      isCustom: false,
    },
  ]
  const selections = [
    {
      categoryId: 'frontend',
      technologyId: 'react',
      recommendationStatus: 'recommended' as const,
      rationale: 'Recommended frontend.',
    },
  ]
  const customTechnologies = {}
  const stackRevision = computeStackRevision({ categories, selections, customTechnologies })
  return {
    projectId: PROJECT_ID,
    discoveryRevision: computeDiscoveryRevision(confirmedDiscovery),
    stackRevision,
    categories,
    baseline: null,
    selections,
    customTechnologies,
    compatibility: { stackRevision, status: 'compatible', issues: [] },
    updatedAt: NOW,
    ...overrides,
  }
}

function makeHandoff(
  confirmedDiscovery: ConfirmedDiscoveryContext,
  draft: ProjectTechStackDraft,
  overrides: Partial<FeatureGenerationHandoff> = {},
): FeatureGenerationHandoff {
  return {
    operationId: 'gen_test_1',
    projectId: PROJECT_ID,
    projectName: 'Atlas Planner',
    discoveryRevision: computeDiscoveryRevision(confirmedDiscovery),
    stackRevision: draft.stackRevision,
    status: 'ready',
    confirmedDiscovery,
    categories: draft.categories,
    selections: draft.selections,
    customTechnologies: draft.customTechnologies,
    seedNodes: [
      { id: 'node_root', parentId: null, kind: 'project', title: 'Atlas Planner' },
      { id: 'mod_core', parentId: 'node_root', kind: 'module', title: 'Core' },
      { id: 'feat_home', parentId: 'mod_core', kind: 'feature', title: 'Home' },
      { id: 'sub_home', parentId: 'feat_home', kind: 'subfeature', title: 'Overview' },
    ],
    generatedAt: NOW,
    ...overrides,
  }
}

function makeCanonical(overrides: Partial<CanonicalProjectRecord> = {}): CanonicalProjectRecord {
  return {
    platform: 'web',
    id: PROJECT_ID,
    ownerId: OWNER_A,
    name: 'Atlas Planner',
    description: 'Initial idea text',
    lifecycle: 'active',
    planningStage: 'discovery',
    isDraft: true,
    revision: 0,
    discoveryWriteRevision: 0,
    techStackWriteRevision: 0,
    assistantWriteRevision: 0,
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
    techStackDraft: null,
    featureGenerationHandoff: null,
    ...overrides,
  }
}

function writeDeferredOverlay(ownerId = OWNER_A, projectId = PROJECT_ID) {
  writeProjectArtifactOverlay(ownerId, projectId, {
    projectAssistantState: {
      projectId,
      conversations: [],
      activeConversationId: 'conv_deferred',
    },
  })
}

function writeLegacyOverlay(
  ownerId: string,
  projectId: string,
  entry: Record<string, unknown>,
): void {
  window.localStorage.setItem(
    TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      owners: {
        [ownerId]: {
          [projectId]: entry,
        },
      },
    }),
  )
}

async function flushUi(rounds = 6) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

describe('P05 server project service adapter', () => {
  beforeEach(() => {
    window.localStorage.clear()
    clearMockProjectLibrary()
    vi.clearAllMocks()
  })

  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('delegates list/get to server transport, merges deferred artifacts only, keeps canonical P05 fields authoritative, and preserves legacy data', async () => {
    seedMockProjectLibrary({ ownerId: OWNER_A })
    const legacyBefore = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)
    expect(legacyBefore).not.toBeNull()

    // Existing v1 envelope contains both retired P05 fields and a valid deferred artifact.
    writeLegacyOverlay(OWNER_A, PROJECT_ID, {
      discoveryDraft: makeDiscoveryDraft({ ideaText: 'Legacy local discovery draft' }),
      confirmedDiscovery: makeConfirmedDiscovery({ ideaText: 'Legacy local confirmation' }),
      techStackDraft: null,
      featureGenerationHandoff: null,
      downstreamArtifactStatus: {
        acNeedsReview: true,
        tasksNeedsReview: false,
        affectedRequirementIds: ['REQ-1'],
      },
      mainPreview: {
        kind: 'prd',
        documentLabel: 'Stale local preview',
        overviewHeading: 'Local artifact preview',
        guidanceText: 'Deferred local artifact',
      },
    })

    const canonical = makeCanonical()
    projectFns.listProjectsFn.mockResolvedValue({ ok: true, projects: [canonical] })
    projectFns.getProjectFn.mockResolvedValue({ ok: true, project: canonical })

    const projects = await serverProjectService.listProjects({ ownerId: 'browser-spoofed-owner' })
    expect(projectFns.listProjectsFn).toHaveBeenCalledWith()
    expect(projects).toHaveLength(1)
    expect(projects[0]?.name).toBe('Atlas Planner')
    expect(projects[0]?.ownerId).toBe(OWNER_A)
    expect(projects[0]?.discoveryWriteRevision).toBe(0)
    // Canonical P05 fields and canonical discovery-stage preview win.
    expect(projects[0]?.discoveryDraft?.ideaText).toBe('Initial idea text')
    expect(projects[0]?.confirmedDiscovery).toBeNull()
    expect(projects[0]?.mainPreview.documentLabel).toBe('Idea Brief')
    // Legacy P08/P10 freshness fields are retired; the overlay no longer
    // supplies downstream status, so the canonical record stays authoritative.
    expect(projects[0]?.downstreamArtifactStatus).toBeUndefined()
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(legacyBefore)

    const project = await serverProjectService.getProject({
      ownerId: 'browser-spoofed-owner',
      projectId: PROJECT_ID,
    })
    expect(projectFns.getProjectFn).toHaveBeenCalledWith({ data: { projectId: PROJECT_ID } })
    expect(project?.discoveryDraft?.ideaText).toBe('Initial idea text')
    expect(project?.confirmedDiscovery).toBeNull()
    expect(project?.downstreamArtifactStatus).toBeUndefined()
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

  it('prevents local overlay data from overriding canonical metadata/P05 fields, isolates accounts, and salvages valid deferred fields', async () => {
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
              discoveryWriteRevision: 44,
              updatedAt: '2030-01-01T00:00:00.000Z',
              discoveryDraft: makeDiscoveryDraft({ ideaText: 'Hijacked draft' }),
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

    // Valid deferred overlay for Owner A is never attached to Owner B's project.
    writeDeferredOverlay(OWNER_A, PROJECT_ID)
    const canonicalForB = makeCanonical({ ownerId: OWNER_B })
    expect(applyProjectArtifactOverlay(canonicalForB).downstreamArtifactStatus).toBeUndefined()
    expect(applyProjectArtifactOverlay(canonical).downstreamArtifactStatus).toBeUndefined()

    // One malformed deferred field does not discard a valid sibling field.
    const corruptProjectId = 'proj_corrupt_deferred'
    window.localStorage.setItem(
      TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        owners: {
          [OWNER_A]: {
            [PROJECT_ID]: {
              featureCanvasState: { invalid: true },
              projectAssistantState: {
                projectId: PROJECT_ID,
                conversations: [],
                activeConversationId: 'conv_valid',
              },
            },
            [corruptProjectId]: {
              featureCanvasState: { invalid: true },
            },
          },
        },
      }),
    )
    const decoded = readProjectArtifactOverlay(OWNER_A, PROJECT_ID)
    expect(decoded?.featureCanvasState).toBeUndefined()
    expect(decoded?.projectAssistantState?.activeConversationId).toBe('conv_valid')

    // Batch decoding also keeps unrelated projects when one entry is corrupt.
    const fixtures = [canonical, makeCanonical({ id: corruptProjectId, planningStage: 'features' })]
    const merged = applyProjectArtifactOverlays(fixtures)
    expect(merged[0]?.projectAssistantState?.activeConversationId).toBe('conv_valid')
    expect(merged[1]?.featureCanvasState).toBeUndefined()
  })

  it('sends only allowed mutation fields, requires revision preconditions, and preserves/removes deferred overlay coherently', async () => {
    writeDeferredOverlay(OWNER_A, PROJECT_ID)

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
        platform: 'web',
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
    expect(renamed.downstreamArtifactStatus).toBeUndefined()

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
    expect(archived.downstreamArtifactStatus).toBeUndefined()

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
    expect(restored.downstreamArtifactStatus).toBeUndefined()
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)).not.toBeNull()

    projectFns.deleteProjectFn.mockResolvedValue({ ok: true, deletedId: PROJECT_ID })
    await serverProjectService.deleteProject({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      expectedRevision: 3,
    })
    expect(readProjectArtifactOverlay(OWNER_A, PROJECT_ID)).toBeNull()
  })

  it('routes all four P05 methods through authenticated server functions with write-revision preconditions and never writes P05 fields to the overlay', async () => {
    writeLegacyOverlay(OWNER_A, PROJECT_ID, {
      discoveryDraft: makeDiscoveryDraft({ ideaText: 'Legacy draft kept on disk' }),
      downstreamArtifactStatus: {
        acNeedsReview: true,
        tasksNeedsReview: false,
        affectedRequirementIds: ['REQ-1'],
      },
    })
    const rawBefore = window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)

    let serverProject = makeCanonical({
      planningStage: 'discovery',
      revision: 0,
      discoveryWriteRevision: 0,
      techStackWriteRevision: 0,
      updatedAt: NOW,
    })
    const nextTimestamp = (base: string, offsetMs: number) =>
      new Date(Date.parse(base) + offsetMs).toISOString()

    projectFns.getProjectFn.mockImplementation(async () => ({
      ok: true,
      project: serverProject,
    }))
    projectFns.saveDiscoveryDraftFn.mockImplementation(
      async ({
        data,
      }: {
        data: {
          projectId: string
          name?: string
          description?: string
          discoveryDraft: DiscoveryDraft
          expectedRevision: number
          expectedWriteRevision: number
        }
      }) => {
        const updatedAt = nextTimestamp(serverProject.updatedAt, 1000)
        serverProject = {
          ...serverProject,
          name: data.name ?? serverProject.name,
          description: data.description ?? serverProject.description,
          discoveryDraft: { ...data.discoveryDraft, updatedAt },
          discoveryWriteRevision: serverProject.discoveryWriteRevision + 1,
          updatedAt,
          mainPreview: {
            kind: 'brief',
            documentLabel: 'Discovery Brief',
            overviewHeading: 'Discovery progress',
            guidanceText: 'Saved discovery',
          },
        }
        return { ok: true, project: serverProject }
      },
    )
    projectFns.completeDiscoveryFn.mockImplementation(
      async ({
        data,
      }: {
        data: {
          projectId: string
          draft: DiscoveryDraft
          expectedRevision: number
          expectedWriteRevision: number
        }
      }) => {
        const updatedAt = nextTimestamp(serverProject.updatedAt, 1000)
        const confirmed = makeConfirmedDiscovery({
          confirmedAt: updatedAt,
          projectName: serverProject.name,
          ideaText: data.draft.ideaText,
        })
        serverProject = {
          ...serverProject,
          planningStage: 'tech-stack',
          isDraft: true,
          revision: serverProject.revision + 1,
          discoveryWriteRevision: serverProject.discoveryWriteRevision + 1,
          discoveryDraft: { ...data.draft, viewMode: 'review', updatedAt },
          confirmedDiscovery: confirmed,
          updatedAt,
          mainPreview: {
            kind: 'brief',
            documentLabel: 'Discovery Brief',
            overviewHeading: 'Confirmed discovery scope',
            guidanceText: confirmed.analysisSummary,
          },
        }
        return { ok: true, project: serverProject }
      },
    )
    projectFns.saveTechStackDraftFn.mockImplementation(
      async ({
        data,
      }: {
        data: {
          projectId: string
          techStackDraft: ProjectTechStackDraft
          expectedRevision: number
          expectedWriteRevision: number
        }
      }) => {
        const updatedAt = nextTimestamp(serverProject.updatedAt, 1000)
        serverProject = {
          ...serverProject,
          techStackDraft: { ...data.techStackDraft, updatedAt },
          techStackWriteRevision: serverProject.techStackWriteRevision + 1,
          updatedAt,
          mainPreview: {
            kind: 'brief',
            documentLabel: 'Tech Stack Brief',
            overviewHeading: 'Tech stack selection',
            guidanceText: '1 of 1 categories selected',
          },
        }
        return { ok: true, project: serverProject }
      },
    )
    projectFns.completeTechStackAndGenerateFeaturesFn.mockImplementation(
      async ({
        data,
      }: {
        data: {
          projectId: string
          techStackDraft: ProjectTechStackDraft
          featureGenerationHandoff: FeatureGenerationHandoff
          expectedRevision: number
          expectedWriteRevision: number
        }
      }) => {
        const updatedAt = nextTimestamp(serverProject.updatedAt, 1000)
        serverProject = {
          ...serverProject,
          planningStage: 'features',
          isDraft: true,
          revision: serverProject.revision + 1,
          techStackWriteRevision: serverProject.techStackWriteRevision + 1,
          techStackDraft: { ...data.techStackDraft, updatedAt },
          featureGenerationHandoff: {
            ...data.featureGenerationHandoff,
            projectName: serverProject.name,
            generatedAt: updatedAt,
          },
          updatedAt,
        }
        return { ok: true, project: serverProject }
      },
    )

    const draft = makeDiscoveryDraft({ ideaText: 'Updated discovery answers' })
    const saved = await serverProjectService.saveDiscoveryDraft({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      name: 'Atlas Planner',
      description: 'Updated discovery answers',
      discoveryDraft: draft,
      expectedRevision: 0,
      expectedWriteRevision: 0,
    })
    expect(projectFns.saveDiscoveryDraftFn).toHaveBeenCalledWith({
      data: {
        projectId: PROJECT_ID,
        name: 'Atlas Planner',
        description: 'Updated discovery answers',
        discoveryDraft: draft,
        expectedRevision: 0,
        expectedWriteRevision: 0,
      },
    })
    const saveDiscoveryPayload = projectFns.saveDiscoveryDraftFn.mock.calls[0]?.[0] as {
      data: Record<string, unknown>
    }
    expect('ownerId' in saveDiscoveryPayload.data).toBe(false)
    expect('planningStage' in saveDiscoveryPayload.data).toBe(false)
    expect(saved.discoveryWriteRevision).toBe(1)
    expect(saved.discoveryDraft?.ideaText).toBe('Updated discovery answers')
    // Deferred overlay still merges after server response; canonical
    // downstream freshness is absent for a planning-stage project.
    expect(saved.downstreamArtifactStatus).toBeUndefined()

    const completed = await serverProjectService.completeDiscovery({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      draft,
      expectedRevision: 0,
      expectedWriteRevision: 1,
    })
    expect(projectFns.completeDiscoveryFn).toHaveBeenCalledWith({
      data: {
        projectId: PROJECT_ID,
        draft,
        expectedRevision: 0,
        expectedWriteRevision: 1,
      },
    })
    const completeDiscoveryPayload = projectFns.completeDiscoveryFn.mock.calls[0]?.[0] as {
      data: Record<string, unknown>
    }
    expect('ownerId' in completeDiscoveryPayload.data).toBe(false)
    expect('confirmedDiscovery' in completeDiscoveryPayload.data).toBe(false)
    expect(completed.planningStage).toBe('tech-stack')
    expect(completed.confirmedDiscovery?.projectName).toBe('Atlas Planner')
    expect(completed.revision).toBe(1)

    const confirmed = completed.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery in response')
    const stackDraft = makeStackDraft(confirmed)
    const savedStack = await serverProjectService.saveTechStackDraft({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      techStackDraft: stackDraft,
      expectedRevision: 1,
      expectedWriteRevision: 0,
    })
    expect(projectFns.saveTechStackDraftFn).toHaveBeenCalledWith({
      data: {
        projectId: PROJECT_ID,
        techStackDraft: stackDraft,
        expectedRevision: 1,
        expectedWriteRevision: 0,
      },
    })
    const saveStackPayload = projectFns.saveTechStackDraftFn.mock.calls[0]?.[0] as {
      data: Record<string, unknown>
    }
    expect('ownerId' in saveStackPayload.data).toBe(false)
    expect('planningStage' in saveStackPayload.data).toBe(false)
    expect(savedStack.techStackWriteRevision).toBe(1)
    expect(savedStack.techStackDraft?.selections[0]?.technologyId).toBe('react')

    const handoff = makeHandoff(confirmed, stackDraft)
    const featureReady = await serverProjectService.completeTechStackAndGenerateFeatures({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      techStackDraft: stackDraft,
      featureGenerationHandoff: handoff,
      expectedRevision: 1,
      expectedWriteRevision: 1,
    })
    expect(projectFns.completeTechStackAndGenerateFeaturesFn).toHaveBeenCalledWith({
      data: {
        projectId: PROJECT_ID,
        techStackDraft: stackDraft,
        featureGenerationHandoff: handoff,
        expectedRevision: 1,
        expectedWriteRevision: 1,
      },
    })
    const completeStackPayload = projectFns.completeTechStackAndGenerateFeaturesFn.mock
      .calls[0]?.[0] as { data: Record<string, unknown> }
    expect('ownerId' in completeStackPayload.data).toBe(false)
    expect(featureReady.planningStage).toBe('features')
    expect(featureReady.featureGenerationHandoff?.operationId).toBe('gen_test_1')
    expect(featureReady.revision).toBe(2)
    expect(featureReady.techStackWriteRevision).toBe(2)

    // Retired P05/P10 fields were never written back to the active overlay;
    // the raw legacy content stays intact on disk for user-owned data
    // preservation.
    const activeOverlay = readProjectArtifactOverlay(OWNER_A, PROJECT_ID)
    expect(activeOverlay).toBeNull()
    expect('discoveryDraft' in (activeOverlay ?? {})).toBe(false)
    expect(window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)).toBe(rawBefore)

    // Deleted project rejects P05 operations through the server boundary.
    projectFns.saveDiscoveryDraftFn.mockResolvedValueOnce({ ok: false, reason: 'not-found' })
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: draft,
        expectedRevision: 2,
        expectedWriteRevision: 2,
      }),
    ).rejects.toThrow('Project not found.')
  })

  it('requires artifact write revisions and maps stale, archived, and planning-locked failures without writing the overlay', async () => {
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: makeDiscoveryDraft(),
      }),
    ).rejects.toThrow('revision is required')
    expect(projectFns.saveDiscoveryDraftFn).not.toHaveBeenCalled()

    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: makeDiscoveryDraft(),
        expectedRevision: 0,
      }),
    ).rejects.toThrow('artifact write revision is required')
    expect(projectFns.saveDiscoveryDraftFn).not.toHaveBeenCalled()

    projectFns.saveDiscoveryDraftFn.mockResolvedValueOnce({ ok: false, reason: 'stale' })
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: makeDiscoveryDraft(),
        expectedRevision: 0,
        expectedWriteRevision: 0,
      }),
    ).rejects.toThrow('This project changed in another tab. Reload before trying again.')

    projectFns.saveDiscoveryDraftFn.mockResolvedValueOnce({ ok: false, reason: 'planning-locked' })
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: makeDiscoveryDraft(),
        expectedRevision: 0,
        expectedWriteRevision: 0,
      }),
    ).rejects.toBeInstanceOf(PlanningWorkflowLockedError)

    projectFns.saveDiscoveryDraftFn.mockResolvedValueOnce({ ok: false, reason: 'archived' })
    await expect(
      serverProjectService.saveDiscoveryDraft({
        ownerId: OWNER_A,
        projectId: PROJECT_ID,
        discoveryDraft: makeDiscoveryDraft(),
        expectedRevision: 0,
        expectedWriteRevision: 0,
      }),
    ).rejects.toThrow('Archived projects cannot be modified directly.')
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

  it('ignores an older mutation response so out-of-order responses cannot downgrade newer project cache state', async () => {
    const baseService = createMockProjectService()
    const resolvers: Array<(project: ProjectRecord) => void> = []
    const guardedService = {
      ...baseService,
      saveDiscoveryDraft: vi.fn(
        () =>
          new Promise<ProjectRecord>((resolve) => {
            resolvers.push(resolve)
          }),
      ),
    }
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const initial = makeCanonical({
      revision: 0,
      discoveryWriteRevision: 0,
      updatedAt: '2026-12-01T10:00:00.000Z',
    })
    const older = makeCanonical({
      revision: 1,
      discoveryWriteRevision: 1,
      updatedAt: '2026-12-01T10:00:01.000Z',
      discoveryDraft: makeDiscoveryDraft({ ideaText: 'Older accepted edit' }),
    })
    const newer = makeCanonical({
      revision: 2,
      discoveryWriteRevision: 2,
      updatedAt: '2026-12-01T10:00:02.000Z',
      discoveryDraft: makeDiscoveryDraft({ ideaText: 'Newer accepted edit' }),
    })
    queryClient.setQueryData(projectQueryKeys.library(OWNER_A), [initial])
    queryClient.setQueryData(projectQueryKeys.detail(OWNER_A, PROJECT_ID), initial)

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root: Root = createRoot(container)
    const triggers: Array<() => Promise<ProjectRecord>> = []
    function Probe() {
      const mutation = useSaveDiscoveryDraftMutation(OWNER_A, guardedService)
      triggers[0] = () =>
        mutation.mutateAsync({
          projectId: PROJECT_ID,
          discoveryDraft: makeDiscoveryDraft(),
          expectedRevision: 0,
          expectedWriteRevision: 0,
        })
      return null
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Probe />
        </QueryClientProvider>,
      )
    })
    let first: Promise<ProjectRecord> | null = null
    let second: Promise<ProjectRecord> | null = null
    await act(async () => {
      const trigger = triggers[0]
      if (!trigger) throw new Error('Mutation trigger unavailable')
      first = trigger()
      second = trigger()
      await Promise.resolve()
    })
    if (!first || !second) throw new Error('Mutation promises unavailable')
    expect(resolvers).toHaveLength(2)
    const resolveSecond = resolvers[1]
    const resolveFirst = resolvers[0]
    if (!resolveSecond || !resolveFirst) throw new Error('Mutation resolvers unavailable')

    // The second (newer) response arrives first; the older response arrives last.
    await act(async () => {
      resolveSecond(newer)
      await Promise.resolve()
      await Promise.resolve()
    })
    await act(async () => {
      resolveFirst(older)
      await Promise.resolve()
      await Promise.resolve()
    })
    await Promise.all([first, second])

    expect(queryClient.getQueryData(projectQueryKeys.detail(OWNER_A, PROJECT_ID))).toEqual(newer)
    expect(
      queryClient.getQueryData<ProjectRecord[]>(projectQueryKeys.library(OWNER_A))?.[0],
    ).toEqual(newer)

    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it('later transitional workspace mutations preserve legacy retired raw fields and never write P05 fields into the active overlay', async () => {
    const legacyConfirmed = makeConfirmedDiscovery({ ideaText: 'Legacy local confirmation' })
    const legacyStack = makeStackDraft(legacyConfirmed)
    const legacyHandoff = makeHandoff(legacyConfirmed, legacyStack)
    writeLegacyOverlay(OWNER_A, PROJECT_ID, {
      discoveryDraft: makeDiscoveryDraft({ ideaText: 'Legacy local discovery work' }),
      confirmedDiscovery: legacyConfirmed,
      techStackDraft: legacyStack,
      featureGenerationHandoff: legacyHandoff,
      downstreamArtifactStatus: {
        acNeedsReview: true,
        tasksNeedsReview: false,
        affectedRequirementIds: ['REQ-LEGACY'],
      },
    })

    const assistantState = {
      projectId: PROJECT_ID,
      conversations: [
        {
          id: 'conv_1',
          projectId: PROJECT_ID,
          title: 'Planning',
          messages: [],
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      activeConversationId: 'conv_1',
    }
    const canonical = makeCanonical({ planningStage: 'discovery', revision: 0, updatedAt: NOW })
    projectFns.getProjectFn.mockResolvedValue({ ok: true, project: canonical })
    projectFns.saveProjectAssistantStateFn.mockResolvedValue({
      ok: true,
      project: makeCanonical({
        planningStage: 'discovery',
        revision: 1,
        assistantWriteRevision: 1,
        updatedAt: '2026-12-01T10:00:01.000Z',
        projectAssistantState: assistantState,
      }),
    })

    const result = await serverProjectService.saveProjectAssistantState({
      ownerId: OWNER_A,
      projectId: PROJECT_ID,
      expectedAssistantWriteRevision: 0,
      projectAssistantState: assistantState,
    })
    expect(projectFns.saveProjectAssistantStateFn).toHaveBeenCalledWith({
      data: {
        projectId: PROJECT_ID,
        expectedAssistantWriteRevision: 0,
        projectAssistantState: assistantState,
      },
    })
    expect(projectFns.transitionProjectWorkspaceFn).not.toHaveBeenCalled()
    expect(result.projectAssistantState).toEqual(assistantState)

    const raw: RawArtifactEnvelope = JSON.parse(
      window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY) ?? '{}',
    )
    const rawEntry = raw.owners?.[OWNER_A]?.[PROJECT_ID] ?? {}
    // Retired raw data is preserved on disk, not deleted or overwritten by deferring writes.
    expect(rawEntry.discoveryDraft).toBeDefined()
    expect(rawEntry.confirmedDiscovery).toBeDefined()
    expect(rawEntry.techStackDraft).toBeDefined()
    expect(rawEntry.featureGenerationHandoff).toBeDefined()
    expect(rawEntry.projectAssistantState).toBeUndefined()
    expect(rawEntry.downstreamArtifactStatus).toEqual({
      acNeedsReview: true,
      tasksNeedsReview: false,
      affectedRequirementIds: ['REQ-LEGACY'],
    })

    const activeOverlay = readProjectArtifactOverlay(OWNER_A, PROJECT_ID)
    expect(activeOverlay?.projectAssistantState).toBeUndefined()
    for (const retiredKey of [
      'discoveryDraft',
      'confirmedDiscovery',
      'techStackDraft',
      'featureGenerationHandoff',
    ]) {
      expect(Object.hasOwn(activeOverlay ?? {}, retiredKey)).toBe(false)
    }

    // Old Discovery/Tech Stack previews in legacy overlays cannot supersede the
    // canonical preview for deferred stages either.
    const legacyPreviewCanonical = makeCanonical({
      planningStage: 'features',
      mainPreview: {
        kind: 'features',
        documentLabel: 'Feature Seed',
        overviewHeading: 'Prepared modules',
        featureItems: ['Core'],
        guidanceText: '4 hierarchy nodes prepared for Feature Canvas.',
      },
    })
    writeLegacyOverlay(OWNER_A, PROJECT_ID, {
      discoveryDraft: makeDiscoveryDraft({ ideaText: 'Legacy local discovery work' }),
      downstreamArtifactStatus: {
        acNeedsReview: true,
        tasksNeedsReview: false,
        affectedRequirementIds: ['REQ-LEGACY'],
      },
      mainPreview: {
        kind: 'brief',
        documentLabel: 'Discovery Brief',
        overviewHeading: 'Discovery progress',
        guidanceText: 'Old local preview',
      },
    })
    expect(applyProjectArtifactOverlay(legacyPreviewCanonical).mainPreview.documentLabel).toBe(
      'Feature Seed',
    )
  })

  it('keeps prototype fixture storage separate from the transitional artifact key', () => {
    writeDeferredOverlay()
    const raw = window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
    expect(raw).not.toBeNull()
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBeNull()
    expect((raw ?? '').includes(PROJECT_ID)).toBe(true)
    expect(Array.isArray(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY))).toBe(false)
  })
})
