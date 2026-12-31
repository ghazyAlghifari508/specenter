// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GetAiOperationStatusInputSchema, type AiOperationPublicRecord } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantMessage } from '@/schemas/project-assistant'
import type { SpecProvisionalDocument } from '@/features/prd/domain/generation/provisional-document'
import { createMockProjectService } from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import {
  cancelAiOperationFn,
  getAiOperationStatusFn,
  recoverSpecGenerationFn,
  startSpecGenerationFn,
} from '@/services/ai-functions'

vi.mock('@/services/ai-functions', () => ({
  startSpecGenerationFn: vi.fn(),
  recoverSpecGenerationFn: vi.fn(),
  getAiOperationStatusFn: vi.fn(),
  cancelAiOperationFn: vi.fn(),
  startAcGenerationFn: vi.fn(),
  recoverAcGenerationFn: vi.fn(async () => ({ ok: true, operationId: null })),
  startDesignGenerationFn: vi.fn(),
  recoverDesignGenerationFn: vi.fn(async () => ({ ok: true, operationId: null })),
  startBuildGenerationFn: vi.fn(),
  recoverBuildGenerationFn: vi.fn(async () => ({ ok: true, operationId: null })),
}))

import {
  cancelGeneration,
  configureGenerationProject,
  getGenerationOperations,
  getLiveGenerationAnswer,
  recoverGenerationOperations,
  resetAllGenerationState,
  retryGeneration,
  startSpecGeneration,
} from '@/features/generation/generation-manager'

import {
  GenerationOperation,
  useGenerationWorkflow,
  useStoppableGenerationTarget,
} from '@/features/generation/generation-workflow'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const OP_A = '0d6b12b4-6f0a-4b0e-9c43-9f9d0f1a2b3c'
const OP_B = '1d6b12b4-6f0a-4b0e-9c43-9f9d0f1a2b3c'
const NOW = '2026-12-29T00:00:00.000Z'
const OWNER_ID = 'owner_lifecycle'

const source = createSourceProjectFixtures(OWNER_ID).find((item) => item.featureCanvasState)
if (!source?.featureCanvasState) throw new Error('Expected a planned project fixture.')
const canvasState = source.featureCanvasState
const baseProject: ProjectRecord = {
  ...source,
  planningStage: 'workspace',
  initialPrdHandoff: undefined,
  prdWorkspaceState: undefined,
  acWorkspaceState: undefined,
  acceptanceCriteriaGenerationResult: undefined,
  designGenerationResult: undefined,
  taskGenerationResult: undefined,
  taskWorkspaceState: undefined,
  projectAssistantState: undefined,
}
const PROJECT_ID = baseProject.id

function draft(...headings: string[]): SpecProvisionalDocument {
  return {
    title: 'Draft',
    summary: `Draft with ${headings.length} sections.`,
    sections: headings.map((heading) => ({
      heading,
      level: 2,
      featureRefs: [],
      blocks: [{ kind: 'paragraph', text: `${heading} body.` }],
    })),
    updatedAt: `${NOW}:${headings.join('|')}`,
  }
}

function record(
  id: string,
  status: AiOperationPublicRecord['status'],
  prd?: SpecProvisionalDocument,
): AiOperationPublicRecord {
  return {
    id,
    projectId: PROJECT_ID,
    operationType: 'spec.generate-document',
    executionMode: 'worker',
    status,
    modelId: 'test-model',
    attemptCount: 1,
    result: null,
    ...(prd ? { progress: { prd } } : {}),
    errorCode: status === 'failed' ? 'provider' : status === 'cancelled' ? 'cancelled' : null,
    errorMessage: status === 'failed' ? 'The AI provider is unavailable.' : null,
    createdAt: NOW,
    startedAt: NOW,
    completedAt: null,
    cancelledAt: null,
  }
}

function requestedOperation(options: { data?: unknown } | undefined): string {
  return GetAiOperationStatusInputSchema.parse(options?.data).operationId
}

describe('workspace generation lifecycle', () => {
  let project: ProjectRecord
  let records: Map<string, AiOperationPublicRecord>

  beforeEach(() => {
    project = baseProject
    records = new Map()
    vi.mocked(startSpecGenerationFn).mockReset()
    vi.mocked(recoverSpecGenerationFn).mockReset()
    vi.mocked(getAiOperationStatusFn)
      .mockReset()
      .mockImplementation(async (options) => {
        const operation = records.get(requestedOperation(options))
        if (!operation) return { ok: false, reason: 'not-found', message: 'Missing.' }
        return { ok: true, operation }
      })
    vi.mocked(cancelAiOperationFn)
      .mockReset()
      .mockImplementation(async (options) => ({
        ok: true,
        operation: record(requestedOperation(options), 'cancellation_requested'),
      }))
    const projectService = createMockProjectService()
    vi.spyOn(projectService, 'getProject').mockImplementation(async () => project)
    vi.spyOn(projectService, 'saveProjectAssistantState').mockImplementation(async (request) => {
      project = { ...project, projectAssistantState: request.projectAssistantState }
      return project
    })
    configureGenerationProject(PROJECT_ID, {
      ownerId: OWNER_ID,
      projectId: PROJECT_ID,
      queryClient: new QueryClient(),
      projectService,
    })
  })

  afterEach(() => {
    resetAllGenerationState()
    vi.restoreAllMocks()
  })

  const operation = () => getGenerationOperations(PROJECT_ID).prd
  const headings = () =>
    operation()?.progress?.prd?.provisional?.sections.map((section) => section.heading)
  const messages = (): ProjectAssistantMessage[] =>
    project.projectAssistantState?.conversations.flatMap((item) => item.messages) ?? []
  const response = () => {
    const generation = messages()
      .filter((message) => message.role === 'assistant')
      .at(-1)?.generation
    return generation?.kind === 'completion' ? generation : undefined
  }

  async function startRunning(id = OP_A, prd = draft('Overview', 'Budgets')) {
    records.set(id, record(id, 'running', prd))
    vi.mocked(startSpecGenerationFn).mockResolvedValueOnce({ ok: true, operationId: id })
    expect(startSpecGeneration(PROJECT_ID, { project, canvasState }).ok).toBe(true)
    await vi.waitFor(() => expect(headings()).toHaveLength(prd.sections.length))
  }

  it('cancels the server operation of a live generation and keeps its draft', async () => {
    await startRunning()
    cancelGeneration(PROJECT_ID, 'prd')

    expect(cancelAiOperationFn).toHaveBeenCalledWith({ data: { operationId: OP_A } })
    expect(operation()?.status).toBe('cancelled')
    expect(headings()).toEqual(['Overview', 'Budgets'])

    // A snapshot that arrives afterwards cannot change the stopped draft.
    records.set(OP_A, record(OP_A, 'running', draft('Overview', 'Budgets', 'Late')))
    await vi.waitFor(() => expect(response()?.status).toBe('cancelled'))
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(headings()).toEqual(['Overview', 'Budgets'])
    expect(operation()?.status).toBe('cancelled')

    const steps = response()?.steps ?? []
    expect(steps.at(-1)?.state).toBe('cancelled')
    expect(steps.some((step) => step.state === 'active' || step.state === 'error')).toBe(false)
  })

  it('cancels the server operation even when stopped before registration returned', async () => {
    let register: (value: { ok: true; operationId: string }) => void = () => undefined
    vi.mocked(startSpecGenerationFn).mockImplementationOnce(
      () => new Promise((resolve) => (register = resolve)),
    )
    startSpecGeneration(PROJECT_ID, { project, canvasState })
    await vi.waitFor(() => expect(startSpecGenerationFn).toHaveBeenCalled())
    cancelGeneration(PROJECT_ID, 'prd')
    expect(cancelAiOperationFn).not.toHaveBeenCalled()

    register({ ok: true, operationId: OP_A })
    await vi.waitFor(() =>
      expect(cancelAiOperationFn).toHaveBeenCalledWith({ data: { operationId: OP_A } }),
    )
    expect(operation()?.status).toBe('cancelled')
  })

  it('shows the steps ahead as pending and an interruption without them', async () => {
    await startRunning()
    await vi.waitFor(() => expect(response()?.status).toBe('streaming'))
    const running = response()?.steps ?? []
    expect(running.map((step) => step.state)).toEqual(['complete', 'active', 'pending'])
    expect(new Set(running.map((step) => step.id)).size).toBe(running.length)

    records.set(OP_A, record(OP_A, 'failed', draft('Overview', 'Budgets', 'Roles')))
    await vi.waitFor(() => expect(response()?.status).toBe('error'), { timeout: 3_000 })
    const failed = response()?.steps ?? []
    expect(failed.map((step) => step.id)).toEqual(running.slice(0, 2).map((step) => step.id))
    expect(failed.map((step) => step.state)).toEqual(['complete', 'error'])
  })

  const live = () => {
    const id = messages()
      .filter((message) => message.role === 'assistant')
      .at(-1)?.id
    return id ? getLiveGenerationAnswer(PROJECT_ID, 'prd', id) : null
  }
  const activeLabel = () => live()?.steps.find((step) => step.state === 'active')?.label

  it('distinguishes waiting, running and repeated attempts as the server reports them', async () => {
    records.set(OP_A, record(OP_A, 'queued'))
    vi.mocked(startSpecGenerationFn).mockResolvedValueOnce({ ok: true, operationId: OP_A })
    startSpecGeneration(PROJECT_ID, { project, canvasState })
    await vi.waitFor(() => expect(activeLabel()).toBe('Waiting to start'))
    expect(live()?.steps.map((step) => step.state)).toEqual(['complete', 'active', 'pending'])

    records.set(OP_A, record(OP_A, 'running'))
    await vi.waitFor(() => expect(activeLabel()).toBe('Writing specification'), { timeout: 3_000 })

    records.set(OP_A, { ...record(OP_A, 'running', draft('Overview')), attemptCount: 2 })
    await vi.waitFor(
      () => expect(activeLabel()).toBe('Writing specification · 1 section · attempt 2'),
      { timeout: 3_000 },
    )
  })

  it('advances counters without storing the conversation for each of them', async () => {
    await startRunning()
    await vi.waitFor(() => expect(response()?.status).toBe('streaming'))
    const unchanged = live()
    expect(live()).toBe(unchanged)
    const stored = JSON.stringify(response()?.steps)

    records.set(OP_A, record(OP_A, 'running', { ...draft('One', 'Two', 'Three'), summary: '' }))
    await vi.waitFor(() => expect(activeLabel()).toBe('Writing specification · 3 sections'), {
      timeout: 3_000,
    })
    expect(JSON.stringify(response()?.steps)).toBe(stored)
  })

  it('ends a response whose operation the server never registered', async () => {
    await startRunning()
    await vi.waitFor(() => expect(response()?.status).toBe('streaming'))
    const abandoned = project
    resetAllGenerationState()
    const projectService = createMockProjectService()
    vi.spyOn(projectService, 'getProject').mockImplementation(async () => project)
    vi.spyOn(projectService, 'saveProjectAssistantState').mockImplementation(async (request) => {
      project = { ...project, projectAssistantState: request.projectAssistantState }
      return project
    })
    configureGenerationProject(PROJECT_ID, {
      ownerId: OWNER_ID,
      projectId: PROJECT_ID,
      queryClient: new QueryClient(),
      projectService,
    })
    vi.mocked(recoverSpecGenerationFn).mockResolvedValue({ ok: true, operationId: null })
    await recoverGenerationOperations(abandoned)
    await vi.waitFor(() => expect(response()?.status).toBe('error'))
    expect(response()?.steps?.some((step) => step.state === 'active')).toBe(false)
  })

  it('keeps the newest draft after a failure and retries inside the same response', async () => {
    await startRunning()
    records.set(OP_A, record(OP_A, 'failed', draft('Overview', 'Budgets', 'Roles')))
    await vi.waitFor(() => expect(operation()?.status).toBe('failed'), { timeout: 3_000 })
    // The terminal record carried content the last poll had not seen yet.
    expect(headings()).toEqual(['Overview', 'Budgets', 'Roles'])
    await vi.waitFor(() => expect(response()?.status).toBe('error'))

    vi.mocked(startSpecGenerationFn).mockResolvedValueOnce({ ok: true, operationId: OP_B })
    records.set(OP_B, record(OP_B, 'running'))
    await retryGeneration(PROJECT_ID, 'prd')
    await vi.waitFor(() => expect(response()?.status).toBe('streaming'))
    // Until the new attempt delivers content the previous draft stays readable.
    expect(headings()).toEqual(['Overview', 'Budgets', 'Roles'])
    // It is not counted as content the new attempt has written.
    await vi.waitFor(() => expect(activeLabel()).toBe('Writing specification'))

    records.set(OP_B, record(OP_B, 'running', draft('Overview')))
    await vi.waitFor(() => expect(headings()).toEqual(['Overview']), { timeout: 3_000 })
    expect(startSpecGenerationFn).toHaveBeenCalledTimes(2)
    expect(messages().map((message) => message.role)).toEqual(['user', 'assistant'])
  })

  it('does not render a workspace shell for streamed content', async () => {
    let shellRenders = 0
    let shown: string[] | undefined
    function Shell() {
      const { operationFor } = useGenerationWorkflow(PROJECT_ID)
      shellRenders += 1
      return <p>{operationFor('prd')?.status}</p>
    }
    function Host() {
      return (
        <>
          <Shell />
          <GenerationOperation projectId={PROJECT_ID} target="prd">
            {(current) => {
              shown = current.progress?.prd?.provisional?.sections.map((item) => item.heading)
              return null
            }}
          </GenerationOperation>
        </>
      )
    }
    await startRunning()
    const container = document.createElement('div')
    const root = createRoot(container)
    act(() => root.render(<Host />))
    expect(container.textContent).toBe('generating')
    const before = shellRenders

    records.set(OP_A, record(OP_A, 'running', draft('Overview', 'Budgets', 'Reports')))
    await vi.waitFor(() => expect(shown).toEqual(['Overview', 'Budgets', 'Reports']), {
      timeout: 3_000,
    })
    expect(shellRenders).toBe(before)

    act(() => cancelGeneration(PROJECT_ID, 'prd'))
    expect(container.textContent).toBe('cancelled')
    act(() => root.unmount())
  })

  it('offers Stop from every artifact only while a generation can be stopped', async () => {
    let stoppable: string | null = null
    function Composer() {
      stoppable = useStoppableGenerationTarget(PROJECT_ID, 'ac')
      return null
    }
    const root = createRoot(document.createElement('div'))
    act(() => root.render(<Composer />))
    expect(stoppable).toBeNull()
    await startRunning()
    await vi.waitFor(() => expect(stoppable).toBe('prd'))
    act(() => cancelGeneration(PROJECT_ID, 'prd'))
    expect(stoppable).toBeNull()
    act(() => root.unmount())
  })

  it('waits for the stopped operation to settle before a retry starts a new one', async () => {
    await startRunning()
    cancelGeneration(PROJECT_ID, 'prd')
    records.set(OP_A, record(OP_A, 'cancellation_requested'))
    vi.mocked(startSpecGenerationFn).mockResolvedValueOnce({ ok: true, operationId: OP_B })
    records.set(OP_B, record(OP_B, 'running'))

    const retried = retryGeneration(PROJECT_ID, 'prd')
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(startSpecGenerationFn).toHaveBeenCalledTimes(1)
    expect(headings()).toEqual(['Overview', 'Budgets'])

    records.set(OP_A, record(OP_A, 'cancelled'))
    expect((await retried).ok).toBe(true)
    await vi.waitFor(() => expect(startSpecGenerationFn).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(operation()?.status).toBe('generating'))
  })

  it('restores an interrupted draft after a reload without duplicating the conversation', async () => {
    await startRunning()
    await vi.waitFor(() => expect(response()?.status).toBe('streaming'))
    const beforeReload = messages().map((message) => message.id)
    const persisted = project
    resetAllGenerationState()

    const projectService = createMockProjectService()
    vi.spyOn(projectService, 'getProject').mockImplementation(async () => project)
    vi.spyOn(projectService, 'saveProjectAssistantState').mockImplementation(async (request) => {
      project = { ...project, projectAssistantState: request.projectAssistantState }
      return project
    })
    configureGenerationProject(PROJECT_ID, {
      ownerId: OWNER_ID,
      projectId: PROJECT_ID,
      queryClient: new QueryClient(),
      projectService,
    })
    records.set(OP_A, record(OP_A, 'failed', draft('Overview', 'Budgets')))
    vi.mocked(recoverSpecGenerationFn).mockResolvedValue({
      ok: true,
      operationId: null,
      partialOperationId: OP_A,
    })
    await recoverGenerationOperations(persisted)

    expect(operation()?.status).toBe('failed')
    expect(headings()).toEqual(['Overview', 'Budgets'])
    await vi.waitFor(() => expect(response()?.status).toBe('error'))
    expect(messages().map((message) => message.id)).toEqual(beforeReload)
  })
})
