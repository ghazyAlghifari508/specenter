// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  configureGenerationProject,
  getGenerationOperations,
  resetAllGenerationState,
  retryGeneration,
  startSpecGeneration,
} from '@/features/generation/generation-manager'
import { resolveCommittedArtifactRevision } from '@/features/generation/domain/generation-conversation'
import { projectQueryKeys } from '@/features/projects/hooks/use-projects'
import type { ProjectRecord } from '@/schemas/project'
import type { PrdGenerationOutcome } from '@/services/prd-generation'
import type { ProjectService } from '@/services/projects'
import { createMockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { createMockDesignGenerationService } from '@/services/mock/design-generation'
import { createMockPrdGenerationService } from '@/services/mock/prd-generation'
import { createMockTaskGenerationService } from '@/services/mock/task-generation'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'

const OWNER_ID = 'owner-r1-events'
const PROJECT_ID = 'proj_fintrack'

function createUncommittedProject(): ProjectRecord {
  const [fixture] = createSourceProjectFixtures(OWNER_ID)
  if (!fixture) throw new Error('Expected Fintrack fixture.')
  return {
    ...fixture,
    planningStage: 'features',
    initialPrdHandoff: null,
    prdWorkspaceState: null,
    acceptanceCriteriaGenerationResult: null,
    acWorkspaceState: null,
    designGenerationResult: null,
    taskGenerationResult: null,
    taskWorkspaceState: null,
    projectAssistantState: null,
  }
}

function configureSpecGeneration(options: {
  project: ProjectRecord
  projectService: ProjectService
  simulatePrdOutcome?: PrdGenerationOutcome
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), options.project)
  const generateInitialPrd = vi.fn(createMockPrdGenerationService().generateInitialPrd)
  configureGenerationProject(PROJECT_ID, {
    ownerId: OWNER_ID,
    projectId: PROJECT_ID,
    projectService: options.projectService,
    queryClient,
    prdGenerationService: { generateInitialPrd },
    acGenerationService: createMockAcceptanceCriteriaGenerationService(),
    designGenerationService: createMockDesignGenerationService(),
    taskGenerationService: createMockTaskGenerationService(),
    prdDelayMs: 0,
    acDelayMs: 0,
    designGenerationDelayMs: 0,
    taskGenerationDelayMs: 0,
    simulatePrdOutcome: options.simulatePrdOutcome,
  })
  return { generateInitialPrd }
}

async function waitForArtifactMessage(projectService: ProjectService): Promise<ProjectRecord> {
  let saved: ProjectRecord | null = null
  await vi.waitFor(async () => {
    saved = await projectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
    const messages = saved?.projectAssistantState?.conversations.flatMap((c) => c.messages) ?? []
    expect(messages.some((message) => message.generation?.kind === 'artifact')).toBe(true)
  })
  if (!saved) throw new Error('Expected saved project.')
  return saved
}

describe('generation conversation events', () => {
  beforeEach(() => {
    clearMockProjectLibrary()
    resetAllGenerationState()
  })

  afterEach(() => {
    resetAllGenerationState()
    clearMockProjectLibrary()
    vi.restoreAllMocks()
  })

  it('publishes one contextual request, responses, and a committed artifact card per operation', async () => {
    const project = createUncommittedProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const projectService = createMockProjectService()
    const { generateInitialPrd } = configureSpecGeneration({ project, projectService })
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')

    const started = startSpecGeneration(PROJECT_ID, { project, canvasState })
    expect(started.ok).toBe(true)
    const saved = await waitForArtifactMessage(projectService)
    const operation = getGenerationOperations(PROJECT_ID).prd
    expect(operation?.status).toBe('completed')
    expect(generateInitialPrd).toHaveBeenCalledTimes(1)
    expect(saved.planningStage).toBe('workspace')
    expect(saved.initialPrdHandoff).not.toBeNull()

    const messages =
      saved.projectAssistantState?.conversations.flatMap((conversation) => conversation.messages) ??
      []
    const generationMessages = messages.filter(
      (message) => message.generation?.operationId === operation?.operationId,
    )
    expect(generationMessages.map((message) => message.generation?.kind)).toEqual([
      'request',
      'preparation',
      'completion',
      'artifact',
    ])
    const request = generationMessages[0]!
    expect(request.role).toBe('user')
    expect(request.content).toContain('Fintrack')
    expect(request.content).toContain('Record transactions')
    expect(request.generation?.kind === 'request' && request.generation.sourceRevision).toBe(
      canvasState.hierarchyRevision,
    )
    const preparation = generationMessages[1]!
    expect(preparation.role).toBe('assistant')
    expect(preparation.content).toContain('Record transactions')
    const completion = generationMessages[2]!
    expect(completion.role).toBe('assistant')
    expect(completion.content).toContain('The Spec is ready for Fintrack')
    const artifact = generationMessages[3]!
    if (artifact.generation?.kind !== 'artifact') throw new Error('Expected artifact metadata.')
    expect(artifact.generation.target).toBe('prd')
    expect(artifact.generation.projectId).toBe(PROJECT_ID)
    expect(artifact.generation.operationId).toBe(operation?.operationId)
    expect(artifact.generation.artifactRevision).toBe(
      resolveCommittedArtifactRevision(saved, 'prd'),
    )

    const retried = await retryGeneration(PROJECT_ID, 'prd')
    expect(retried).toMatchObject({ ok: false })
    expect(startSpecGeneration(PROJECT_ID, { project: saved, canvasState }).ok).toBe(false)
    expect(generateInitialPrd).toHaveBeenCalledTimes(1)
    const afterRetry =
      saved.projectAssistantState?.conversations.flatMap((conversation) => conversation.messages) ??
      []
    expect(afterRetry.length).toBe(messages.length)
  })

  it('withholds the completion response and card when saving fails, then publishes once on retry', async () => {
    const project = createUncommittedProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const baseService = createMockProjectService()
    let failNextSave = true
    const completeFeaturesAndGeneratePrd = vi.fn(async (request) => {
      if (failNextSave) {
        failNextSave = false
        throw new Error('Storage unavailable')
      }
      return baseService.completeFeaturesAndGeneratePrd(request)
    })
    const projectService: ProjectService = {
      ...baseService,
      completeFeaturesAndGeneratePrd,
    }
    const { generateInitialPrd } = configureSpecGeneration({ project, projectService })
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')

    const started = startSpecGeneration(PROJECT_ID, { project, canvasState })
    expect(started.ok).toBe(true)
    await vi.waitFor(() => {
      const operation = getGenerationOperations(PROJECT_ID).prd
      expect(operation?.status).toBe('failed')
      expect(operation?.failureKind).toBe('save-failed')
    })
    const afterFailure = await projectService.getProject({
      ownerId: OWNER_ID,
      projectId: PROJECT_ID,
    })
    const failureMessages =
      afterFailure?.projectAssistantState?.conversations.flatMap(
        (conversation) => conversation.messages,
      ) ?? []
    expect(failureMessages.map((message) => message.generation?.kind)).toEqual([
      'request',
      'preparation',
    ])
    expect(afterFailure?.planningStage).toBe('features')

    const retried = await retryGeneration(PROJECT_ID, 'prd')
    expect(retried.ok).toBe(true)
    const saved = await waitForArtifactMessage(projectService)
    expect(generateInitialPrd).toHaveBeenCalledTimes(1)
    expect(completeFeaturesAndGeneratePrd).toHaveBeenCalledTimes(2)
    const messages =
      saved.projectAssistantState?.conversations.flatMap((conversation) => conversation.messages) ??
      []
    expect(messages.map((message) => message.generation?.kind)).toEqual([
      'request',
      'preparation',
      'completion',
      'artifact',
    ])
    expect(saved.planningStage).toBe('workspace')
  })

  it('does not publish a completion response or card when generation fails', async () => {
    const project = createUncommittedProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const projectService = createMockProjectService()
    configureSpecGeneration({ project, projectService, simulatePrdOutcome: 'failed' })
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')

    expect(startSpecGeneration(PROJECT_ID, { project, canvasState }).ok).toBe(true)
    await vi.waitFor(() => {
      const operation = getGenerationOperations(PROJECT_ID).prd
      expect(operation?.status).toBe('failed')
      expect(operation?.failureKind).toBe('generation')
    })
    const saved = await projectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
    const messages =
      saved?.projectAssistantState?.conversations.flatMap(
        (conversation) => conversation.messages,
      ) ?? []
    expect(messages.map((message) => message.generation?.kind)).toEqual(['request', 'preparation'])
    expect(saved?.planningStage).toBe('features')
  })
})
