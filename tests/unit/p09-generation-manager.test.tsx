// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import type { ProjectDesignArtifact } from '@/schemas/design'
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

function operationRecord(status: 'running' | 'succeeded'): AiOperationPublicRecord {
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

describe('P09 generation manager durable Design recovery', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    vi.mocked(recoverSpecGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(recoverAcGenerationFn).mockReset().mockResolvedValue({ ok: true, operationId: null })
    vi.mocked(recoverDesignGenerationFn).mockReset()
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
})
