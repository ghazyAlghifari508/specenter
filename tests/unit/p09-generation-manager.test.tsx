// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import type {
  DesignFrameStatus,
  DesignProvisionalDocument,
} from '@/features/design/domain/generation/provisional-design'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectService } from '@/services/projects'
import { projectQueryKeys } from '@/features/projects/hooks/use-projects'
import { createMockProjectService } from '@/services/mock/projects'
import { serverDesignGenerationService } from '@/services/design-generation-client'
import {
  cancelAiOperationFn,
  getAiOperationStatusFn,
  recoverAcGenerationFn,
  recoverBuildGenerationFn,
  recoverDesignGenerationFn,
  recoverSpecGenerationFn,
  startDesignGenerationFn,
} from '@/services/ai-functions'

vi.mock('@/services/ai-functions', () => ({
  startSpecGenerationFn: vi.fn(),
  recoverSpecGenerationFn: vi.fn(),
  getAiOperationStatusFn: vi.fn(),
  cancelAiOperationFn: vi.fn(),
  startAcGenerationFn: vi.fn(),
  recoverAcGenerationFn: vi.fn(),
  startDesignGenerationFn: vi.fn(),
  recoverDesignGenerationFn: vi.fn(),
  startBuildGenerationFn: vi.fn(),
  recoverBuildGenerationFn: vi.fn(),
}))

import {
  cancelGeneration,
  configureGenerationProject,
  getGenerationOperations,
  recoverGenerationOperations,
  resetAllGenerationState,
  retryDesignFrame,
} from '@/features/generation/generation-manager'

const PROJECT_ID = 'proj_p09_manager'
const OWNER_ID = 'owner_p09_manager'
const OP_ID = '6d3c22b5-7e1b-4a2f-8c51-2a4f9b0d1e2f'
const NOW = '2026-12-21T00:00:00.000Z'

function fixtureProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Design Recovery Project',
    description: 'Design recovery test project.',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    revision: 5,
    prdWriteRevision: 1,
    acWriteRevision: 1,
    mainPreview: { kind: 'prd', documentLabel: 'Spec', overviewHeading: 'Overview' },
    acceptancePreview: null,
    taskGraphPreview: null,
    featureCanvasState: {
      projectId: PROJECT_ID,
      hierarchyRevision: 'hier_design',
      discoveryRevision: 'disc_design',
      stackRevision: 'stack_design',
      nodes: [
        {
          id: 'root',
          kind: 'project',
          parentId: null,
          title: 'Design Recovery Project',
          description: '',
          priority: null,
          order: 0,
        },
        {
          id: 'feat',
          kind: 'feature',
          parentId: 'root',
          title: 'Design feature',
          description: '',
          priority: null,
          order: 1,
        },
      ],
      positions: {},
      hasInitialLayout: false,
      collapsedIds: [],
      scopeExclusions: [],
      updatedAt: NOW,
    },
    prdWorkspaceState: {
      document: {
        id: 'prd_doc_design',
        projectId: PROJECT_ID,
        documentRevision: 'prdrev_design',
        meaningfulRevision: 'reqrev_design',
        content: { type: 'doc', content: [] },
        sectionMappings: [],
        sourceDiscoveryRevision: 'disc_design',
        sourceStackRevision: 'stack_design',
        sourceFeatureRevision: 'hier_design',
        updatedAt: NOW,
      },
      versions: [],
      conversations: [],
      activeConversationId: 'conv_prd_design',
    },
    acWorkspaceState: {
      projectId: PROJECT_ID,
      revision: 'acrev_design',
      criteria: [],
      versions: [],
      conversations: [],
      activeConversationId: 'conv_ac_design',
      source: null,
      nextDisplayNumber: 1,
    },
    ...overrides,
  }
}

function designArtifact(): ProjectDesignArtifact {
  return {
    id: 'artifact_design_recovery',
    projectId: PROJECT_ID,
    versionId: 'designver_recovery_1',
    sourceReferences: {
      specificationVersionId: 'prdrev_design',
      acceptanceCriteriaVersionId: 'acrev_design',
    },
    designDirection: {
      id: 'direction_recovery',
      source: 'deterministic-default',
      designSystemPreset: 'web-app-default',
      websiteTemplate: null,
      typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
      colorPalette: {
        primary: '#0f766e',
        background: '#ffffff',
        surface: '#f6fbf9',
        onSurface: '#16302b',
      },
      tokens: {},
      guidelines: [],
    },
    screens: [
      {
        id: 'screen_recovery',
        name: 'Recovery screen',
        featureIds: ['feat'],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        html: '<!DOCTYPE html><html><body><main><h1>Recovered</h1><p>Recovered design content.</p></main></body></html>',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    history: [],
    proposals: [],
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function acceptedProject(): ProjectRecord {
  return fixtureProject({
    designGenerationResult: designArtifact(),
    designWriteRevision: 1,
    designLayoutRevision: 1,
  })
}

function operationRecord(
  status: 'running' | 'succeeded' | 'failed',
  overrides: Partial<AiOperationPublicRecord> = {},
): AiOperationPublicRecord {
  return {
    id: OP_ID,
    projectId: PROJECT_ID,
    operationType: 'design.generate-screens',
    executionMode: 'worker',
    status,
    modelId: 'test-model',
    attemptCount: 2,
    result: null,
    errorCode: null,
    errorMessage: null,
    createdAt: NOW,
    startedAt: NOW,
    completedAt: status === 'succeeded' ? NOW : null,
    cancelledAt: null,
    ...overrides,
  }
}

/** Home is ready; the given states belong to Catalog and Checkout. */
function draft(
  catalog: DesignFrameStatus,
  checkout: DesignFrameStatus,
  updatedAt = NOW,
): DesignProvisionalDocument {
  const frame = (id: string, status: DesignFrameStatus) => ({
    id: `screen_${id}`,
    key: id,
    name: id,
    description: `The ${id} screen.`,
    screenType: 'application',
    featureIds: ['feat'],
    acceptanceCriterionIds: [],
    interactions: [],
    device: 'desktop' as const,
    viewport: { width: 1440, height: 900 },
    status,
  })
  return {
    screens: [
      {
        id: 'screen_home',
        name: 'home',
        featureIds: ['feat'],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        html: '<!DOCTYPE html><html><body><h1>Home</h1></body></html>',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    frames: [frame('home', 'ready'), frame('catalog', catalog), frame('checkout', checkout)],
    totalScreens: 3,
    completedScreens: 1,
    updatedAt,
  }
}

function frameStates() {
  return getGenerationOperations(PROJECT_ID).design?.progress?.design?.provisional.frames?.map(
    (frame) => frame.status,
  )
}

function configure(projectService: ProjectService, ownerId = OWNER_ID) {
  configureGenerationProject(PROJECT_ID, {
    ownerId,
    projectId: PROJECT_ID,
    queryClient: new QueryClient(),
    projectService,
  })
}

describe('P09 generation manager durable Design recovery', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    vi.mocked(recoverSpecGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(recoverAcGenerationFn).mockReset().mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(recoverDesignGenerationFn).mockReset()
    vi.mocked(startDesignGenerationFn).mockReset()
    vi.mocked(recoverBuildGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(getAiOperationStatusFn).mockReset()
    vi.mocked(cancelAiOperationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operation: operationRecord('running') })
  })

  afterEach(() => {
    resetAllGenerationState()
  })

  it('does not mark a running Design operation as interrupted after reload', async () => {
    window.sessionStorage.setItem(
      `specenter:generation:${OWNER_ID}:${PROJECT_ID}`,
      JSON.stringify([
        { target: 'design', operationId: OP_ID, status: 'generating', startedAt: NOW },
      ]),
    )
    const projectService = createMockProjectService()
    configure(projectService)
    vi.mocked(recoverDesignGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('running'),
    })

    await recoverGenerationOperations(fixtureProject())
    const operation = getGenerationOperations(PROJECT_ID).design
    expect(operation).toBeDefined()
    expect(operation?.status).not.toBe('failed')
    expect(operation?.failureKind).not.toBe('interrupted')

    cancelGeneration(PROJECT_ID, 'design')
    expect(cancelAiOperationFn).toHaveBeenCalledWith({ data: { operationId: OP_ID } })
  })

  it('recovers a successful unaccepted Design result without another provider call', async () => {
    const projectService = createMockProjectService()
    const acceptDesignGeneration = vi
      .spyOn(projectService, 'acceptDesignGeneration')
      .mockImplementation(async () => acceptedProject())
    configure(projectService)
    vi.mocked(recoverDesignGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('succeeded'),
    })

    await recoverGenerationOperations(fixtureProject())
    await vi.waitFor(() => {
      expect(acceptDesignGeneration).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: PROJECT_ID, operationId: OP_ID }),
      )
    })
    await vi.waitFor(() => {
      expect(getGenerationOperations(PROJECT_ID).design?.status).toBe('completed')
    })
  })

  it('isolates Design generation state when the authenticated account changes', async () => {
    const projectService = createMockProjectService()
    configure(projectService, OWNER_ID)
    vi.mocked(recoverDesignGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('running'),
    })
    await recoverGenerationOperations(fixtureProject())
    expect(getGenerationOperations(PROJECT_ID).design).toBeDefined()

    configure(projectService, 'owner_p09_switched')
    expect(getGenerationOperations(PROJECT_ID)).toEqual({})
  })
  describe('partially generated Design', () => {
    const RETRY_OP_ID = '7e4d33c6-8f2c-4b3a-9d62-3b5a0c1e2f30'

    /** A project returned to after a generation that ended with two frames missing. */
    async function openInterruptedProject() {
      const projectService = createMockProjectService()
      configure(projectService)
      const project = fixtureProject()
      project.acWorkspaceState?.criteria.push({
        id: 'ac_1',
        displayId: 'AC-1.1',
        projectId: PROJECT_ID,
        featureId: 'feat',
        moduleTitle: 'Design feature',
        sourceRequirementIds: [],
        title: 'Shows the catalog',
        givenText: 'The shop is open.',
        whenText: 'The visitor opens the catalog.',
        thenText: 'The products are listed.',
        additionalConditions: [],
        scenarioType: null,
        sourcePrdRevision: null,
        order: 0,
        createdAt: NOW,
        updatedAt: NOW,
      })
      const queryClient = new QueryClient()
      queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), project)
      configureGenerationProject(PROJECT_ID, {
        ownerId: OWNER_ID,
        projectId: PROJECT_ID,
        queryClient,
        projectService,
        designGenerationService: serverDesignGenerationService,
      })
      vi.mocked(recoverDesignGenerationFn).mockResolvedValue({
        ok: true,
        operationId: null,
        partialOperationId: OP_ID,
      })
      vi.mocked(getAiOperationStatusFn).mockResolvedValue({
        ok: true,
        operation: operationRecord('failed', {
          errorCode: 'invalid-output',
          errorMessage: 'The AI model returned an invalid response.',
          progress: { design: draft('failed', 'cancelled') },
        }),
      })
      await recoverGenerationOperations(project)
    }

    it('restores the finished frames and says what is missing', async () => {
      await openInterruptedProject()
      const operation = getGenerationOperations(PROJECT_ID).design
      expect(operation?.status).toBe('failed')
      expect(operation?.error).toBe('1 of 3 frames are ready. 2 frames need a retry.')
      expect(operation?.progress?.design?.provisional.screens).toHaveLength(1)
    })

    it('retries one frame once, and leaves every other frame as it was', async () => {
      await openInterruptedProject()
      const home =
        getGenerationOperations(PROJECT_ID).design?.progress?.design?.provisional.screens[0]
      vi.mocked(startDesignGenerationFn).mockResolvedValue({ ok: true, operationId: RETRY_OP_ID })

      const first = retryDesignFrame(PROJECT_ID, 'screen_catalog')
      expect(frameStates()).toEqual(['ready', 'queued', 'cancelled'])
      await expect(retryDesignFrame(PROJECT_ID, 'screen_catalog')).resolves.toMatchObject({
        alreadyRunning: true,
      })
      await first
      await vi.waitFor(() => expect(startDesignGenerationFn).toHaveBeenCalledTimes(1))
      expect(startDesignGenerationFn).toHaveBeenLastCalledWith({
        data: expect.objectContaining({
          retry: { operationId: OP_ID, frameIds: ['screen_catalog'] },
        }),
      })
      expect(
        getGenerationOperations(PROJECT_ID).design?.progress?.design?.provisional.screens[0],
      ).toEqual(home)
    })

    it('stops loading frames and keeps finished ones when the user cancels', async () => {
      const projectService = createMockProjectService()
      configure(projectService)
      vi.mocked(recoverDesignGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
      vi.mocked(getAiOperationStatusFn).mockResolvedValue({
        ok: true,
        operation: operationRecord('running', {
          progress: { design: draft('generating', 'queued') },
        }),
      })
      await recoverGenerationOperations(fixtureProject())
      expect(frameStates()).toEqual(['ready', 'generating', 'queued'])

      cancelGeneration(PROJECT_ID, 'design')
      expect(frameStates()).toEqual(['ready', 'cancelled', 'cancelled'])
      expect(getGenerationOperations(PROJECT_ID).design?.status).toBe('cancelled')
    })

    it('keeps the draft when the retry never reaches the server', async () => {
      await openInterruptedProject()
      vi.mocked(startDesignGenerationFn).mockResolvedValue({
        ok: false,
        reason: 'unavailable',
        message: 'Service unavailable.',
      })
      await retryDesignFrame(PROJECT_ID, 'screen_catalog')
      await vi.waitFor(() => {
        expect(getGenerationOperations(PROJECT_ID).design?.status).toBe('failed')
      })
      expect(frameStates()).toEqual(['ready', 'cancelled', 'cancelled'])

      // The next retry targets the frame that is asked for, from the same draft.
      await retryDesignFrame(PROJECT_ID, 'screen_checkout')
      await vi.waitFor(() => expect(startDesignGenerationFn).toHaveBeenCalledTimes(2))
      expect(startDesignGenerationFn).toHaveBeenLastCalledWith({
        data: expect.objectContaining({
          retry: { operationId: OP_ID, frameIds: ['screen_checkout'] },
        }),
      })
    })
  })
})
