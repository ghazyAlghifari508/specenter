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
import type {
  GenerateInitialPrdRequest,
  PrdGenerationOutcome,
  PrdGenerationService,
} from '@/services/prd-generation'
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
  prdGenerationService?: { generateInitialPrd: PrdGenerationService['generateInitialPrd'] }
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), options.project)
  const prdService = options.prdGenerationService ?? createMockPrdGenerationService()
  const generateInitialPrd = vi.fn(prdService.generateInitialPrd)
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
  return { generateInitialPrd, queryClient }
}

/** Checks the assistant write revision the way the server does. */
function createRevisionCheckedService(startRevision: number) {
  const base = createMockProjectService()
  let revision = startRevision
  const service: ProjectService = {
    ...base,
    getProject: async (request) => {
      const project = await base.getProject(request)
      return project && { ...project, assistantWriteRevision: revision }
    },
    saveProjectAssistantState: async (request) => {
      if ((request.expectedAssistantWriteRevision ?? 0) !== revision) {
        throw Object.assign(new Error('This project changed.'), { code: 'stale' })
      }
      revision += 1
      const written = revision
      const project = await base.saveProjectAssistantState(request)
      return { ...project, assistantWriteRevision: written }
    },
  }
  return { base, service, currentRevision: () => revision }
}

async function waitForCompletedAssistantMessage(
  projectService: ProjectService,
): Promise<ProjectRecord> {
  let saved: ProjectRecord | null = null
  await vi.waitFor(async () => {
    saved = await projectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
    const messages = saved?.projectAssistantState?.conversations.flatMap((c) => c.messages) ?? []
    expect(
      messages.some(
        (message) =>
          message.generation?.kind === 'completion' &&
          message.generation.status === 'complete' &&
          Boolean(message.generation.artifactRevision),
      ),
    ).toBe(true)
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

  it('publishes one concise request and one stable assistant message with the artifact card', async () => {
    const project = createUncommittedProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const projectService = createMockProjectService()
    const { generateInitialPrd } = configureSpecGeneration({ project, projectService })
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')

    const started = startSpecGeneration(PROJECT_ID, { project, canvasState })
    expect(started.ok).toBe(true)
    const saved = await waitForCompletedAssistantMessage(projectService)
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
    expect(generationMessages).toHaveLength(2)
    expect(generationMessages.map((message) => message.role)).toEqual(['user', 'assistant'])
    expect(generationMessages.map((message) => message.generation?.kind)).toEqual([
      'request',
      'completion',
    ])

    const request = generationMessages[0]!
    expect(request.role).toBe('user')
    expect(request.content).toBe(
      'Create the Spec from this project’s saved planning context. Preserve confirmed decisions and scope, use a structure that fits the product, and do not add unconfirmed requirements.',
    )
    expect(request.content).not.toContain('Fintrack')
    expect(request.content).not.toContain('Record transactions')
    expect(request.content).not.toContain('React')
    expect(request.content).not.toContain('Open banking sync')
    expect(request.generation?.kind === 'request' && request.generation.sourceRevision).toBe(
      canvasState.hierarchyRevision,
    )

    const assistant = generationMessages[1]!
    expect(assistant.role).toBe('assistant')
    expect(assistant.id).toBe(`gen_${operation?.operationId}_assistant`)
    expect(assistant.content).toContain('Fintrack Spec generated from')
    expect(assistant.content).toContain('\n\n- ')
    expect(assistant.content).not.toBe('Spec generated.')
    if (assistant.generation?.kind !== 'completion') {
      throw new Error('Expected a single completion message.')
    }
    expect(assistant.generation.status).toBe('complete')
    expect(assistant.generation.target).toBe('prd')
    expect(assistant.generation.projectId).toBe(PROJECT_ID)
    expect(assistant.generation.operationId).toBe(operation?.operationId)
    expect(assistant.generation.artifactRevision).toBe(
      resolveCommittedArtifactRevision(saved, 'prd'),
    )
    expect(messages.some((message) => message.generation?.kind === 'artifact')).toBe(false)

    const requestPayload = generateInitialPrd.mock.calls[0]?.[0]
    expect(requestPayload?.instruction).toBe(request.content)
    expect(requestPayload?.canvasState).toEqual(canvasState)
    expect(requestPayload?.project.confirmedDiscovery).toEqual(project.confirmedDiscovery)
    expect(requestPayload?.project.featureCanvasState).toEqual(project.featureCanvasState)

    const retried = await retryGeneration(PROJECT_ID, 'prd')
    expect(retried).toMatchObject({ ok: false })
    expect(startSpecGeneration(PROJECT_ID, { project: saved, canvasState }).ok).toBe(false)
    expect(generateInitialPrd).toHaveBeenCalledTimes(1)
    const afterRetry =
      saved.projectAssistantState?.conversations.flatMap((conversation) => conversation.messages) ??
      []
    expect(afterRetry.length).toBe(messages.length)
  })

  it('keeps the same assistant message id from thinking through streaming to complete', async () => {
    const project = createUncommittedProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const projectService = createMockProjectService()
    const baseService = createMockPrdGenerationService()
    let releaseGeneration: () => void = () => undefined
    const generationGate = new Promise<void>((resolve) => {
      releaseGeneration = resolve
    })
    let reportExecution: () => void = () => undefined
    const generateInitialPrd = vi.fn(async (request: GenerateInitialPrdRequest) => {
      // The production client reports the server operation the same way.
      request.onServerOperation?.({ id: 'server_operation', waiting: true })
      reportExecution = () =>
        request.onServerOperation?.({ id: 'server_operation', waiting: false })
      await generationGate
      return baseService.generateInitialPrd({ ...request, delayMs: 0 })
    })
    configureSpecGeneration({
      project,
      projectService,
      prdGenerationService: { generateInitialPrd },
    })
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')

    const started = startSpecGeneration(PROJECT_ID, { project, canvasState })
    expect(started.ok).toBe(true)
    const operationId = getGenerationOperations(PROJECT_ID).prd?.operationId
    if (!operationId) throw new Error('Expected an active operation.')

    let assistantId = ''
    await vi.waitFor(async () => {
      const saved = await projectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
      const messages = saved?.projectAssistantState?.conversations.flatMap((c) => c.messages) ?? []
      const generationMessages = messages.filter(
        (message) => message.generation?.operationId === operationId,
      )
      expect(generationMessages).toHaveLength(2)
      const assistant = generationMessages[1]!
      expect(assistant.role).toBe('assistant')
      // No fabricated preparation narrative: the response starts empty and is
      // filled with provider content when it becomes available.
      expect(assistant.content).toBe('')
      if (assistant.generation?.kind !== 'completion') {
        throw new Error('Expected completion metadata during generation.')
      }
      expect(['thinking', 'streaming']).toContain(assistant.generation.status)
      expect(assistant.generation.artifactRevision).toBeUndefined()
      assistantId = assistant.id
    })
    // A queued request is not described as writing yet.
    expect(getGenerationOperations(PROJECT_ID).prd?.status).toBe('preparing')
    reportExecution()

    await vi.waitFor(async () => {
      const saved = await projectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
      const messages = saved?.projectAssistantState?.conversations.flatMap((c) => c.messages) ?? []
      const assistant = messages.find((message) => message.id === assistantId)
      if (assistant?.generation?.kind !== 'completion') {
        throw new Error('Expected streaming assistant metadata.')
      }
      expect(assistant.generation.status).toBe('streaming')
    })
    expect(getGenerationOperations(PROJECT_ID).prd?.status).toBe('generating')

    releaseGeneration()
    const saved = await waitForCompletedAssistantMessage(projectService)
    expect(getGenerationOperations(PROJECT_ID).prd?.status).toBe('completed')
    const messages = saved.projectAssistantState?.conversations.flatMap((c) => c.messages) ?? []
    const generationMessages = messages.filter(
      (message) => message.generation?.operationId === operationId,
    )
    expect(generationMessages).toHaveLength(2)
    expect(generationMessages[1]?.id).toBe(assistantId)
    expect(generationMessages[1]?.content).toContain('Fintrack Spec generated from')
    if (generationMessages[1]?.generation?.kind !== 'completion') {
      throw new Error('Expected completed assistant metadata.')
    }
    expect(generationMessages[1].generation.status).toBe('complete')
    expect(generationMessages[1].generation.artifactRevision).toBeDefined()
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
    expect(failureMessages).toHaveLength(2)
    expect(failureMessages.map((message) => message.role)).toEqual(['user', 'assistant'])
    expect(
      failureMessages.some(
        (message) =>
          message.generation?.kind === 'completion' && message.generation.status === 'complete',
      ),
    ).toBe(false)
    expect(failureMessages[1]?.generation?.kind).toBe('completion')
    if (failureMessages[1]?.generation?.kind === 'completion') {
      expect(failureMessages[1].generation.artifactRevision).toBeUndefined()
    }
    const failureAssistantId = failureMessages[1]?.id
    expect(afterFailure?.planningStage).toBe('features')

    const retried = await retryGeneration(PROJECT_ID, 'prd')
    expect(retried.ok).toBe(true)
    const saved = await waitForCompletedAssistantMessage(projectService)
    expect(generateInitialPrd).toHaveBeenCalledTimes(1)
    expect(completeFeaturesAndGeneratePrd).toHaveBeenCalledTimes(2)
    const messages =
      saved.projectAssistantState?.conversations.flatMap((conversation) => conversation.messages) ??
      []
    expect(messages).toHaveLength(2)
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant'])
    expect(messages[1]?.id).toBe(failureAssistantId)
    expect(messages[1]?.generation?.kind).toBe('completion')
    if (messages[1]?.generation?.kind === 'completion') {
      expect(messages[1].generation.status).toBe('complete')
      expect(messages[1].generation.artifactRevision).toBeDefined()
    }
    expect(saved.planningStage).toBe('workspace')
  })

  it('still explains a failure when the open copy of the project is behind the saved one', async () => {
    const project = createUncommittedProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const { service } = createRevisionCheckedService(3)
    configureSpecGeneration({
      project: { ...project, assistantWriteRevision: 2 },
      projectService: service,
      simulatePrdOutcome: 'failed',
    })
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')

    startSpecGeneration(PROJECT_ID, { project, canvasState })
    await vi.waitFor(() => {
      expect(getGenerationOperations(PROJECT_ID).prd?.status).toBe('failed')
    })
    await vi.waitFor(async () => {
      const saved = await service.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
      const messages = saved?.projectAssistantState?.conversations.flatMap((c) => c.messages) ?? []
      expect(messages.map((message) => message.role)).toEqual(['user', 'assistant'])
      expect(messages[1]?.generation).toMatchObject({ kind: 'completion', status: 'error' })
    })
  })

  it('never puts an older copy of the project back when a save answers late', async () => {
    const project = createUncommittedProject()
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    const { base, service, currentRevision } = createRevisionCheckedService(0)
    // The artifact is saved first; its answer arrives after the next conversation write.
    const completeFeaturesAndGeneratePrd: ProjectService['completeFeaturesAndGeneratePrd'] = async (
      request,
    ) => {
      const revision = currentRevision()
      const saved = await base.completeFeaturesAndGeneratePrd(request)
      const current = await service.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
      if (!current?.projectAssistantState) throw new Error('Expected a conversation.')
      const newer = await service.saveProjectAssistantState({
        ownerId: OWNER_ID,
        projectId: PROJECT_ID,
        expectedAssistantWriteRevision: current.assistantWriteRevision,
        projectAssistantState: current.projectAssistantState,
      })
      queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), newer)
      return { ...saved, assistantWriteRevision: revision }
    }
    const { queryClient } = configureSpecGeneration({
      project: { ...project, assistantWriteRevision: 0 },
      projectService: { ...service, completeFeaturesAndGeneratePrd },
    })
    const cachedRevisions: number[] = []
    queryClient.getQueryCache().subscribe(() => {
      const cached = queryClient.getQueryData<ProjectRecord>(
        projectQueryKeys.detail(OWNER_ID, PROJECT_ID),
      )
      cachedRevisions.push(cached?.assistantWriteRevision ?? 0)
    })
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')

    startSpecGeneration(PROJECT_ID, { project, canvasState })
    await waitForCompletedAssistantMessage(service)

    expect(cachedRevisions).toEqual([...cachedRevisions].sort((a, b) => a - b))
    const cached = queryClient.getQueryData<ProjectRecord>(
      projectQueryKeys.detail(OWNER_ID, PROJECT_ID),
    )
    expect(cached?.planningStage).toBe('workspace')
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
    expect(messages).toHaveLength(2)
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant'])
    expect(messages.map((message) => message.generation?.kind)).toEqual(['request', 'completion'])
    expect(
      messages.some(
        (message) =>
          message.generation?.kind === 'completion' && message.generation.status === 'complete',
      ),
    ).toBe(false)
    expect(saved?.planningStage).toBe('features')
  })
})
