import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import type { AcceptanceCriteriaGenerationResult, PrdDocument } from '@/schemas/prd'
import type { DesignProvisionalDocument } from '@/features/design/domain/generation/provisional-design'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { validateAndBuildBuildPlan } from '@/features/tasks/domain/generation/build-plan'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import type { ProjectRecord } from '@/schemas/project'

const aiFns = vi.hoisted(() => ({
  startAcGenerationFn: vi.fn(),
  startDesignGenerationFn: vi.fn(),
  startBuildGenerationFn: vi.fn(),
  getAiOperationStatusFn: vi.fn(),
}))

vi.mock('@/services/ai-functions', () => aiFns)

import { createServerAcGenerationService } from '@/services/ac-generation-client'
import { createServerDesignGenerationService } from '@/services/design-generation-client'
import { createServerTaskGenerationService } from '@/services/build-generation-client'

const NOW = '2026-12-25T00:00:00.000Z'
const OP_ID = '0d6b12b4-6f0a-4b0e-9c43-9f9d0f1a2b3c'

const acProvisional: AcceptanceCriteriaGenerationResult = {
  operationId: OP_ID,
  projectId: 'proj_fintrack',
  projectName: 'Fintrack',
  sourcePrdRevision: 'prd_rev_1',
  sourceMeaningfulPrdRevision: 'prd_meaningful_1',
  sourceFeatureRevision: 'hier_1',
  criteria: [
    {
      id: 'AC-001',
      displayId: 'AC-001',
      featureId: null,
      moduleTitle: 'Project-wide',
      sourceRequirementIds: [],
      title: 'Record a transaction',
      criterionKind: 'scenario',
      statement: null,
      givenText: 'The ledger is open.',
      whenText: 'The user records a transaction.',
      thenText: 'The transaction is saved.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order: 0,
    },
  ],
  document: null,
  generatedAt: NOW,
}

const designProvisional: DesignProvisionalDocument = {
  screens: [
    {
      id: 'ds_garden_dashboard',
      name: 'Garden dashboard',
      description: 'See plots at a glance.',
      featureIds: [],
      acceptanceCriterionIds: [],
      screenType: 'application',
      viewport: { width: 1280, height: 800 },
      html: '<!DOCTYPE html><html><body><h1>Garden dashboard</h1></body></html>',
      device: 'desktop',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
  totalScreens: 2,
  completedScreens: 1,
  updatedAt: NOW,
}

function designBuildProvisional() {
  const built = validateAndBuildBuildPlan(
    {
      summary: 'Build the ledger in one phase.',
      phases: [{ key: 'foundation', title: 'Foundation' }],
      tasks: [
        {
          key: 'setup',
          phaseKey: 'foundation',
          title: 'Initialize the application',
          objective: 'Create the application shell and baseline configuration.',
          implementationScope: ['Configure the application shell.'],
          verificationRequirements: ['Verify the application starts.'],
          featureIds: [],
          subfeatureIds: [],
          requirementIds: [],
          criterionIds: [],
          designScreenIds: [],
          dependsOn: [],
        },
      ],
    },
    {
      projectId: 'proj_fintrack',
      featureNodes: [],
      requirements: [],
      criteria: [],
      designScreens: [],
    },
    NOW,
  )
  if (!built.ok) throw new Error(built.errors.join(' '))
  const provisional: BuildProvisionalDocument = {
    featureRevision: 'hier_1',
    units: [{ featureId: 'feat_setup', status: 'generating' }],
    phases: built.plan.phases,
    tasks: built.plan.tasks,
    updatedAt: NOW,
  }
  return provisional
}

const buildProvisional = designBuildProvisional()

const baseFixture = createSourceProjectFixtures('owner_test')[0]
if (!baseFixture) throw new Error('Expected a project fixture.')

const prdDocument: PrdDocument = {
  id: 'prd_doc_1',
  projectId: baseFixture.id,
  documentRevision: 'prd_rev_1',
  meaningfulRevision: 'prd_meaningful_1',
  content: { type: 'doc', content: [] },
  sectionMappings: [],
  sourceDiscoveryRevision: 'disc_1',
  sourceStackRevision: 'stack_1',
  sourceFeatureRevision: 'hier_1',
  updatedAt: NOW,
}

const project: ProjectRecord = {
  ...baseFixture,
  revision: 2,
  prdWriteRevision: 1,
  acWriteRevision: 1,
  prdWorkspaceState: {
    document: prdDocument,
    versions: [],
    conversations: [],
    activeConversationId: 'conv_1',
  },
}

const acWorkspace = createAcWorkspaceFromGeneration(project.id, acProvisional, NOW, [])

function operationRecord(
  operationType: AiOperationPublicRecord['operationType'],
  status: 'running' | 'succeeded',
  progress?: AiOperationPublicRecord['progress'],
): AiOperationPublicRecord {
  return {
    id: OP_ID,
    projectId: project.id,
    operationType,
    executionMode: 'worker',
    status,
    modelId: 'specenter',
    attemptCount: 1,
    result: null,
    errorCode: null,
    errorMessage: null,
    createdAt: NOW,
    startedAt: NOW,
    completedAt: status === 'succeeded' ? NOW : null,
    cancelledAt: null,
    ...(progress ? { progress } : {}),
  }
}

async function runWithPendingProgress(
  startFn: Mock,
  statusFn: Mock,
  running: AiOperationPublicRecord,
) {
  startFn.mockResolvedValue({ ok: true, operationId: OP_ID })
  statusFn.mockResolvedValueOnce({ ok: true, operation: running }).mockResolvedValueOnce({
    ok: true,
    operation: operationRecord(running.operationType, 'succeeded'),
  })
  const promise = runService()
  await vi.advanceTimersByTimeAsync(0)
  expect(statusFn).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(2_000)
  const result = await promise
  return result
}

let runService: () => Promise<unknown>

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('durable generation clients forward validated progress', () => {
  it('forwards AC provisional criteria to the progress callback while polling', async () => {
    const onProgress = vi.fn()
    runService = () =>
      createServerAcGenerationService().generateAcceptanceCriteria({
        operationId: OP_ID,
        project,
        document: prdDocument,
        onProgress,
      })
    const result = await runWithPendingProgress(
      aiFns.startAcGenerationFn,
      aiFns.getAiOperationStatusFn,
      operationRecord('ac.generate-criteria', 'running', { ac: acProvisional }),
    )
    expect(onProgress).toHaveBeenCalledTimes(1)
    expect(onProgress).toHaveBeenCalledWith(acProvisional)
    expect(result).toEqual({
      mode: 'durable',
      operationId: OP_ID,
      projectId: project.id,
      target: 'ac',
    })
  })

  it('forwards Design provisional screens to the progress callback while polling', async () => {
    const onProgress = vi.fn()
    runService = () =>
      createServerDesignGenerationService().generateDesign({
        operationId: OP_ID,
        project,
        document: prdDocument,
        acWorkspace,
        onProgress,
      })
    const result = await runWithPendingProgress(
      aiFns.startDesignGenerationFn,
      aiFns.getAiOperationStatusFn,
      operationRecord('design.generate-screens', 'running', { design: designProvisional }),
    )
    expect(onProgress).toHaveBeenCalledTimes(1)
    expect(onProgress).toHaveBeenCalledWith({ provisional: designProvisional })
    expect(result).toEqual({
      mode: 'durable',
      operationId: OP_ID,
      projectId: project.id,
      target: 'design',
    })
  })

  it('forwards Build provisional tasks to the progress callback while polling', async () => {
    const onProgress = vi.fn()
    runService = () =>
      createServerTaskGenerationService().generateTasks({
        project,
        workspace: acWorkspace,
        operationId: OP_ID,
        projectId: project.id,
        sourcePrdRevision: prdDocument.documentRevision,
        sourceAcRevision: acWorkspace.revision,
        sourceFeatureRevision: 'hier_1',
        sourceStackRevision: 'stack_1',
        onProgress,
      })
    const result = await runWithPendingProgress(
      aiFns.startBuildGenerationFn,
      aiFns.getAiOperationStatusFn,
      operationRecord('build.generate-plan', 'running', { build: buildProvisional }),
    )
    expect(onProgress).toHaveBeenCalledTimes(1)
    expect(onProgress).toHaveBeenCalledWith({ provisional: buildProvisional })
    expect(result).toEqual({
      mode: 'durable',
      operationId: OP_ID,
      projectId: project.id,
      target: 'tasks',
    })
  })

  it('reports the final Design frames of a failed record before it rejects', async () => {
    const onProgress = vi.fn()
    aiFns.startDesignGenerationFn.mockResolvedValue({ ok: true, operationId: OP_ID })
    aiFns.getAiOperationStatusFn.mockResolvedValue({
      ok: true,
      operation: {
        ...operationRecord('design.generate-screens', 'running', { design: designProvisional }),
        status: 'failed',
        errorCode: 'invalid-output',
        errorMessage: 'Some Design frames could not be generated.',
      },
    })
    await expect(
      createServerDesignGenerationService().generateDesign({
        operationId: OP_ID,
        project,
        document: prdDocument,
        acWorkspace,
        onProgress,
      }),
    ).rejects.toMatchObject({ code: 'failed' })
    expect(onProgress).toHaveBeenLastCalledWith({ provisional: designProvisional })
  })

  it('reports the server operation from registration on and the draft of a failed record', async () => {
    const onProgress = vi.fn()
    const onServerOperation = vi.fn()
    aiFns.startAcGenerationFn.mockResolvedValue({ ok: true, operationId: OP_ID })
    aiFns.getAiOperationStatusFn
      .mockResolvedValueOnce({
        ok: true,
        operation: operationRecord('ac.generate-criteria', 'running'),
      })
      .mockResolvedValueOnce({
        ok: true,
        operation: {
          ...operationRecord('ac.generate-criteria', 'running', { ac: acProvisional }),
          status: 'failed',
          errorCode: 'provider',
        },
      })
    const outcome = createServerAcGenerationService()
      .generateAcceptanceCriteria({
        operationId: OP_ID,
        project,
        document: prdDocument,
        onProgress,
        onServerOperation,
      })
      .catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(0)
    expect(onServerOperation.mock.calls).toEqual([
      [{ id: OP_ID, waiting: true }],
      [{ id: OP_ID, waiting: false, attempt: 1 }],
    ])
    expect(onProgress).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1_000)
    // A failing provider is retried; it is not the user's connection that broke.
    expect(await outcome).toMatchObject({ code: 'failed' })
    expect(onProgress).toHaveBeenCalledWith(acProvisional)
  })
})
