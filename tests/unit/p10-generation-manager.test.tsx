// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectService } from '@/services/projects'
import { createMockProjectService } from '@/services/mock/projects'
import {
  cancelAiOperationFn,
  getAiOperationStatusFn,
  recoverAcGenerationFn,
  recoverBuildGenerationFn,
  recoverDesignGenerationFn,
  recoverSpecGenerationFn,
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
} from '@/features/generation/generation-manager'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'

const PROJECT_ID = 'proj_p10_manager'
const OWNER_ID = 'owner_p10_manager'
const OP_ID = '6d3c22b5-7e1b-4a2f-8c51-2a4f9b0d1e2f'
const NOW = '2026-12-21T00:00:00.000Z'

function fixtureProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Build Recovery Project',
    description: 'Build recovery test project.',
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
      hierarchyRevision: 'hier_build',
      discoveryRevision: 'disc_build',
      stackRevision: 'stack_build',
      nodes: [
        {
          id: 'root',
          kind: 'project',
          parentId: null,
          title: 'Build Recovery Project',
          description: '',
          priority: null,
          order: 0,
        },
        {
          id: 'feat',
          kind: 'feature',
          parentId: 'root',
          title: 'Build feature',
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
        id: 'prd_doc_build',
        projectId: PROJECT_ID,
        documentRevision: 'prdrev_build',
        meaningfulRevision: 'reqrev_build',
        content: { type: 'doc', content: [] },
        sectionMappings: [],
        sourceDiscoveryRevision: 'disc_build',
        sourceStackRevision: 'stack_build',
        sourceFeatureRevision: 'hier_build',
        updatedAt: NOW,
      },
      versions: [],
      conversations: [],
      activeConversationId: 'conv_prd_build',
    },
    acWorkspaceState: {
      projectId: PROJECT_ID,
      revision: 'acrev_build',
      criteria: [],
      versions: [],
      conversations: [],
      activeConversationId: 'conv_ac_build',
      source: null,
      nextDisplayNumber: 1,
    },
    ...overrides,
  }
}

function operationRecord(status: 'running' | 'succeeded'): AiOperationPublicRecord {
  return {
    id: OP_ID,
    projectId: PROJECT_ID,
    operationType: 'build.generate-plan',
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
  }
}

function configure(projectService: ProjectService, ownerId = OWNER_ID) {
  configureGenerationProject(PROJECT_ID, {
    ownerId,
    projectId: PROJECT_ID,
    queryClient: new QueryClient(),
    projectService,
  })
}

describe('P10 generation manager durable Build recovery', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    vi.mocked(recoverSpecGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(recoverAcGenerationFn).mockReset().mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(recoverDesignGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: null })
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

  it('does not mark a running Build operation as interrupted after reload', async () => {
    const projectService = createMockProjectService()
    configure(projectService)
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('running'),
    })

    await recoverGenerationOperations(fixtureProject())
    const operation = getGenerationOperations(PROJECT_ID).tasks
    expect(operation).toBeDefined()
    expect(operation?.status).not.toBe('failed')
    expect(operation?.failureKind).not.toBe('interrupted')

    cancelGeneration(PROJECT_ID, 'tasks')
    expect(cancelAiOperationFn).toHaveBeenCalledWith({ data: { operationId: OP_ID } })
  })

  it('recovers a successful unaccepted Build result without another provider call', async () => {
    const projectService = createMockProjectService()
    const workspace = {
      ...initializeTaskWorkspace(
        PROJECT_ID,
        {
          operationId: OP_ID,
          projectId: PROJECT_ID,
          sourcePrdRevision: 'prdrev_build',
          sourceAcRevision: 'acrev_build',
          sourceFeatureRevision: 'hier_build',
          sourceStackRevision: 'stack_build',
          tasks: [
            {
              id: 'task_001',
              displayId: 'T-001',
              title: 'Recovered task',
              description: 'Recovered objective.',
              groupId: 'foundation',
              featureIds: [],
              sourceRequirementIds: [],
              sourceCriterionIds: [],
              prerequisiteTaskIds: [],
              status: 'To do',
            },
          ],
          generatedAt: NOW,
        },
        NOW,
      ),
      planWriteRevision: 1,
      progressWriteRevision: 1,
      layoutRevision: 1,
    }
    const accepted = fixtureProject({ taskWorkspaceState: workspace })
    const acceptBuildGeneration = vi
      .spyOn(projectService, 'acceptBuildGeneration')
      .mockImplementation(async () => accepted)
    configure(projectService)
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('succeeded'),
    })

    await recoverGenerationOperations(fixtureProject())
    await vi.waitFor(() => {
      expect(acceptBuildGeneration).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: PROJECT_ID, operationId: OP_ID }),
      )
    })
    await vi.waitFor(() => {
      expect(getGenerationOperations(PROJECT_ID).tasks?.status).toBe('completed')
    })
  })

  it('isolates Build generation state when the authenticated account changes', async () => {
    const projectService = createMockProjectService()
    configure(projectService, OWNER_ID)
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('running'),
    })
    await recoverGenerationOperations(fixtureProject())
    expect(getGenerationOperations(PROJECT_ID).tasks).toBeDefined()

    configure(projectService, 'owner_p10_switched')
    expect(getGenerationOperations(PROJECT_ID)).toEqual({})
  })
})
