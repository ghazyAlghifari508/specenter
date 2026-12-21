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
  recoverDesignGenerationFn: vi.fn(async () => ({ ok: true, operationId: null })),
  startBuildGenerationFn: vi.fn(),
  recoverBuildGenerationFn: vi.fn(async () => ({ ok: true, operationId: null })),
}))

import {
  cancelGeneration,
  configureGenerationProject,
  getGenerationOperations,
  recoverGenerationOperations,
  resetAllGenerationState,
} from '@/features/generation/generation-manager'

const PROJECT_ID = 'proj_p08_manager'
const OWNER_ID = 'owner_p08_manager'
const OP_ID = '0d6b12b4-6f0a-4b0e-9c43-9f9d0f1a2b3c'
const NOW = '2026-12-21T00:00:00.000Z'

function fixtureProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Recovery Project',
    description: 'Recovery test project.',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    revision: 3,
    mainPreview: {
      kind: 'prd',
      documentLabel: 'Spec',
      overviewHeading: 'Overview',
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    featureCanvasState: {
      projectId: PROJECT_ID,
      hierarchyRevision: 'hier_recovery',
      discoveryRevision: 'disc_recovery',
      stackRevision: 'stack_recovery',
      nodes: [
        {
          id: 'root',
          kind: 'project',
          parentId: null,
          title: 'Recovery Project',
          description: '',
          priority: null,
          order: 0,
        },
        {
          id: 'mod',
          kind: 'module',
          parentId: 'root',
          title: 'Core',
          description: '',
          priority: null,
          order: 1,
        },
        {
          id: 'feat',
          kind: 'feature',
          parentId: 'mod',
          title: 'Recover',
          description: '',
          priority: null,
          order: 2,
        },
      ],
      positions: {},
      hasInitialLayout: false,
      collapsedIds: [],
      scopeExclusions: [],
      updatedAt: NOW,
    },
    ...overrides,
  }
}

function acceptedProject(): ProjectRecord {
  return fixtureProject({
    prdWriteRevision: 1,
    prdWorkspaceState: {
      document: {
        id: 'prd_doc_1',
        projectId: PROJECT_ID,
        documentRevision: 'prdrev_1',
        meaningfulRevision: 'reqrev_1',
        content: { type: 'doc', content: [] },
        sectionMappings: [],
        sourceDiscoveryRevision: 'disc_recovery',
        sourceStackRevision: 'stack_recovery',
        sourceFeatureRevision: 'hier_recovery',
        updatedAt: NOW,
      },
      versions: [],
      conversations: [],
      activeConversationId: 'conv_1',
    },
  })
}

function operationRecord(status: 'running' | 'succeeded'): AiOperationPublicRecord {
  return {
    id: OP_ID,
    projectId: PROJECT_ID,
    operationType: 'spec.generate-document' as const,
    executionMode: 'worker' as const,
    status,
    modelId: 'test-model',
    attemptCount: 1,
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

describe('P08 generation manager durable recovery', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    vi.mocked(recoverSpecGenerationFn).mockReset()
    vi.mocked(recoverAcGenerationFn).mockReset().mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(getAiOperationStatusFn).mockReset()
    vi.mocked(cancelAiOperationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operation: operationRecord('running') })
  })

  afterEach(() => {
    resetAllGenerationState()
  })

  it('does not mark a running durable operation as interrupted after reload', async () => {
    // Legacy SessionStorage entry for a Spec target must not produce a false
    // "interrupted" failure now that the server record is authoritative.
    window.sessionStorage.setItem(
      `specenter:generation:${OWNER_ID}:${PROJECT_ID}`,
      JSON.stringify([{ target: 'prd', operationId: OP_ID, status: 'generating', startedAt: NOW }]),
    )
    const projectService = createMockProjectService()
    configure(projectService)
    vi.mocked(recoverSpecGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('running'),
    })

    await recoverGenerationOperations(fixtureProject())
    const operation = getGenerationOperations(PROJECT_ID).prd
    expect(operation).toBeDefined()
    expect(operation?.status).not.toBe('failed')
    expect(operation?.failureKind).not.toBe('interrupted')

    cancelGeneration(PROJECT_ID, 'prd')
    expect(cancelAiOperationFn).toHaveBeenCalledWith({ data: { operationId: OP_ID } })
  })

  it('recovers a successful unaccepted result and accepts it without another provider call', async () => {
    const projectService = createMockProjectService()
    const acceptSpecGeneration = vi
      .spyOn(projectService, 'acceptSpecGeneration')
      .mockImplementation(async () => acceptedProject())
    configure(projectService)
    vi.mocked(recoverSpecGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('succeeded'),
    })

    await recoverGenerationOperations(fixtureProject())
    await vi.waitFor(() => {
      expect(acceptSpecGeneration).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: PROJECT_ID, operationId: OP_ID }),
      )
    })
    await vi.waitFor(() => {
      expect(getGenerationOperations(PROJECT_ID).prd?.status).toBe('completed')
    })
  })

  it('isolates generation state when the authenticated account changes', async () => {
    const projectService = createMockProjectService()
    configure(projectService, OWNER_ID)
    vi.mocked(recoverSpecGenerationFn).mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.mocked(getAiOperationStatusFn).mockResolvedValue({
      ok: true,
      operation: operationRecord('running'),
    })
    await recoverGenerationOperations(fixtureProject())
    expect(getGenerationOperations(PROJECT_ID).prd).toBeDefined()

    configure(projectService, 'owner_p08_switched')
    expect(getGenerationOperations(PROJECT_ID)).toEqual({})
  })
})
