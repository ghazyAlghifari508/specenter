// @vitest-environment jsdom
/** P11 generation-manager truthfulness: interruption, status retry, acceptance retry. */
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectService } from '@/services/projects'
import { createMockProjectService } from '@/services/mock/projects'
import {
  getAiOperationStatusFn,
  recoverBuildGenerationFn,
  recoverSpecGenerationFn,
  recoverAcGenerationFn,
  recoverDesignGenerationFn,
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
  configureGenerationProject,
  getGenerationOperations,
  recoverGenerationOperations,
  resetAllGenerationState,
  retryGeneration,
} from '@/features/generation/generation-manager'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { projectQueryKeys } from '@/features/projects/hooks/use-projects'

const PROJECT_ID = 'proj_p11_manager'
const OWNER_ID = 'owner_p11_manager'
const OP_ID = '7b2a11c4-8a1d-4c6e-9f02-3d5b7a9c1e44'
const NOW = '2026-12-21T00:00:00.000Z'

function fixtureProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'P11 Recovery Project',
    description: 'P11 recovery test project.',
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
      hierarchyRevision: 'hier_p11',
      discoveryRevision: 'disc_p11',
      stackRevision: 'stack_p11',
      nodes: [
        {
          id: 'root',
          kind: 'project',
          parentId: null,
          title: 'P11 Recovery Project',
          description: '',
          priority: null,
          order: 0,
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
        id: 'prd_doc_p11',
        projectId: PROJECT_ID,
        documentRevision: 'prdrev_p11',
        meaningfulRevision: 'reqrev_p11',
        content: { type: 'doc', content: [] },
        sectionMappings: [],
        sourceDiscoveryRevision: 'disc_p11',
        sourceStackRevision: 'stack_p11',
        sourceFeatureRevision: 'hier_p11',
        updatedAt: NOW,
      },
      versions: [],
      conversations: [],
      activeConversationId: 'conv_prd_p11',
    },
    acWorkspaceState: {
      projectId: PROJECT_ID,
      revision: 'acrev_p11',
      criteria: [],
      versions: [],
      conversations: [],
      activeConversationId: 'conv_ac_p11',
      source: null,
      nextDisplayNumber: 1,
    },
    ...overrides,
  }
}

function operationRecord(
  status: 'running' | 'succeeded' | 'failed',
  overrides: Partial<AiOperationPublicRecord> = {},
): AiOperationPublicRecord {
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
    completedAt: status === 'running' ? null : NOW,
    cancelledAt: null,
    ...overrides,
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

describe('P11 generation manager recovery truthfulness', () => {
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
  })

  afterEach(() => {
    resetAllGenerationState()
    vi.useRealTimers()
  })

  it('presents an interrupted durable operation honestly instead of as running', async () => {
    const projectService = createMockProjectService()
    configure(projectService)
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('failed', {
        errorCode: 'interrupted',
        errorMessage: 'Generation was interrupted before it completed. Retry to generate again.',
      }),
    })

    await recoverGenerationOperations(fixtureProject())
    const operation = getGenerationOperations(PROJECT_ID).tasks
    expect(operation?.status).toBe('failed')
    expect(operation?.failureKind).toBe('interrupted')
    expect(operation?.error).toContain('interrupted')
  })

  it('does not treat one failed status request as operation failure', async () => {
    vi.useFakeTimers()
    const projectService = createMockProjectService()
    configure(projectService)
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    const status = vi.mocked(getAiOperationStatusFn)
    status
      .mockResolvedValueOnce({ ok: true, operation: operationRecord('running') })
      .mockRejectedValueOnce(new Error('temporary database outage'))
      .mockResolvedValueOnce({ ok: true, operation: operationRecord('running') })

    await recoverGenerationOperations(fixtureProject())
    await vi.advanceTimersByTimeAsync(0)
    // Recovery status fetch, then the first poll which fails.
    expect(status).toHaveBeenCalledTimes(2)
    const during = getGenerationOperations(PROJECT_ID).tasks
    expect(during?.status).not.toBe('failed')

    // Bounded backoff applies before the next request, which succeeds.
    await vi.advanceTimersByTimeAsync(1_500)
    expect(status).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(500)
    expect(status).toHaveBeenCalledTimes(3)
    expect(getGenerationOperations(PROJECT_ID).tasks?.failureKind).not.toBe('interrupted')
  })

  it('retries canonical acceptance after a save failure without a new provider request', async () => {
    const projectService = createMockProjectService()
    const workspace = {
      ...initializeTaskWorkspace(
        PROJECT_ID,
        {
          operationId: OP_ID,
          projectId: PROJECT_ID,
          sourcePrdRevision: 'prdrev_p11',
          sourceAcRevision: 'acrev_p11',
          sourceFeatureRevision: 'hier_p11',
          sourceStackRevision: 'stack_p11',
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
    const acceptBuildGeneration = vi
      .spyOn(projectService, 'acceptBuildGeneration')
      .mockRejectedValueOnce(new Error('Acceptance network failure'))
      .mockResolvedValueOnce(fixtureProject({ taskWorkspaceState: workspace }))
    configure(projectService)
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('succeeded'),
    })

    await recoverGenerationOperations(fixtureProject())
    await vi.waitFor(() => {
      expect(getGenerationOperations(PROJECT_ID).tasks?.failureKind).toBe('save-failed')
    })
    expect(acceptBuildGeneration).toHaveBeenCalledTimes(1)

    const retried = await retryGeneration(PROJECT_ID, 'tasks')
    expect(retried.ok).toBe(true)
    await vi.waitFor(() => {
      expect(acceptBuildGeneration).toHaveBeenCalledTimes(2)
    })
    await vi.waitFor(() => {
      expect(getGenerationOperations(PROJECT_ID).tasks?.status).toBe('completed')
    })
  })

  it('starts a new generation when retrying a terminal durable failure', async () => {
    const queryClient = new QueryClient()
    const project = fixtureProject()
    queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), project)
    const generateTasks = vi.fn(async (): Promise<never> => {
      throw new Error('fake provider invoked for the new generation')
    })
    configureGenerationProject(PROJECT_ID, {
      ownerId: OWNER_ID,
      projectId: PROJECT_ID,
      queryClient,
      projectService: createMockProjectService(),
      taskGenerationService: { generateTasks },
    })
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('failed', {
        errorCode: 'interrupted',
        errorMessage: 'Generation was interrupted before it completed. Retry to generate again.',
      }),
    })

    await recoverGenerationOperations(project)
    expect(getGenerationOperations(PROJECT_ID).tasks?.failureKind).toBe('interrupted')

    const retried = await retryGeneration(PROJECT_ID, 'tasks')
    expect(retried.ok).toBe(true)
    // The dead operation is not polled again; a fresh generation starts.
    await vi.waitFor(() => expect(generateTasks).toHaveBeenCalledTimes(1))
  })
})
