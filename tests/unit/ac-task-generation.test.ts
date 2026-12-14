import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { validateTaskGenerationResult } from '@/features/ac/domain/task-seed'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcProposal, AcWorkspaceState, AcceptanceCriterion } from '@/schemas/ac'
import type { PrdDocument } from '@/schemas/prd'
import type { AcceptanceCriteriaGenerationResult, AcceptanceCriterionSeed } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { TaskPrioritySchema, type TaskGenerationResult, type TaskSeed } from '@/schemas/task'
import { createMockTaskGenerationService } from '@/services/mock/task-generation'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { createMockProjectService, seedMockProjectLibrary } from '@/services/mock/projects'
import { TaskGenerationError, type TaskGenerationRequest } from '@/services/task-generation'

const NOW = '2026-11-29T10:00:00.000Z'
const OWNER = 'owner_ac_taskgen'
const mockStorage = new Map<string, string>()

beforeEach(() => {
  mockStorage.clear()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => mockStorage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        mockStorage.set(key, value)
      },
      removeItem: (key: string) => {
        mockStorage.delete(key)
      },
      clear: () => mockStorage.clear(),
      key: (index: number) => Array.from(mockStorage.keys())[index] ?? null,
      get length() {
        return mockStorage.size
      },
    },
  })
})

afterEach(() => vi.unstubAllGlobals())

function nodes(): FeatureHierarchyNode[] {
  return [
    {
      id: 'project_root',
      kind: 'project',
      parentId: null,
      title: 'Fintrack',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'module_transactions',
      kind: 'module',
      parentId: 'project_root',
      title: 'Transactions',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'module_reports',
      kind: 'module',
      parentId: 'project_root',
      title: 'Reports',
      description: '',
      priority: null,
      order: 1,
    },
    {
      id: 'feat_add_transaction',
      kind: 'feature',
      parentId: 'module_transactions',
      title: 'Add transaction',
      description: '',
      priority: 'must-have',
      order: 0,
    },
    {
      id: 'feat_monthly_report',
      kind: 'feature',
      parentId: 'module_reports',
      title: 'Monthly spending report',
      description: '',
      priority: 'optional',
      order: 0,
    },
  ]
}

function document(): PrdDocument {
  return {
    id: 'prd_fintrack',
    projectId: 'proj_fintrack',
    documentRevision: 'prd_rev_1',
    meaningfulRevision: 'prd_rev_1',
    content: { type: 'doc', content: [] },
    sectionMappings: [],
    sourceDiscoveryRevision: 'disc_rev_1',
    sourceStackRevision: 'stack_rev_1',
    sourceFeatureRevision: 'feat_rev_1',
    updatedAt: NOW,
  }
}

function project(): ProjectRecord {
  const [fixture] = createSourceProjectFixtures(OWNER)
  return {
    ...fixture!,
    prdWorkspaceState: {
      document: document(),
      versions: [],
      conversations: [],
      activeConversationId: 'conv_prd',
    },
    featureCanvasState: {
      projectId: 'proj_fintrack',
      hierarchyRevision: 'feat_rev_1',
      discoveryRevision: 'disc_rev_1',
      stackRevision: 'stack_rev_1',
      nodes: nodes(),
      positions: {},
      hasInitialLayout: false,
      collapsedIds: [],
      scopeExclusions: [],
      updatedAt: NOW,
    },
    acceptanceCriteriaGenerationResult: generation(),
    acWorkspaceState: workspace(),
    taskGenerationResult: null,
  }
}

function criteria(): AcceptanceCriterionSeed[] {
  return [
    {
      id: 'AC-001',
      displayId: 'AC-001',
      featureId: 'feat_add_transaction',
      moduleTitle: 'Transactions',
      sourceRequirementIds: ['sec_4_2'],
      title: 'Record a valid expense',
      givenText: 'The user is signed in.',
      whenText: 'A valid expense is submitted.',
      thenText: 'The transaction is saved.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order: 0,
    },
    {
      id: 'AC-002',
      displayId: 'AC-002',
      featureId: 'feat_monthly_report',
      moduleTitle: 'Reports',
      sourceRequirementIds: ['sec_5_1'],
      title: 'Review monthly spending',
      givenText: 'The user has recorded expenses.',
      whenText: 'A monthly report is opened.',
      thenText: 'The spending total is displayed.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order: 1,
    },
  ]
}

function generation(): AcceptanceCriteriaGenerationResult {
  return {
    operationId: 'op_ac_taskgen',
    projectId: 'proj_fintrack',
    projectName: 'Fintrack',
    sourcePrdRevision: 'prd_rev_1',
    sourceMeaningfulPrdRevision: 'prd_rev_1',
    sourceFeatureRevision: 'feat_rev_1',
    criteria: criteria(),
    generatedAt: NOW,
  }
}

function workspace(): AcWorkspaceState {
  return createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW, nodes())
}

function request(overrides: Partial<TaskGenerationRequest> = {}): TaskGenerationRequest {
  const currentProject = project()
  const currentWorkspace = workspace()
  return {
    project: currentProject,
    workspace: currentWorkspace,
    operationId: 'taskgen_1',
    projectId: currentProject.id,
    sourcePrdRevision: 'prd_rev_1',
    sourceAcRevision: currentWorkspace.revision,
    sourceFeatureRevision: 'feat_rev_1',
    sourceStackRevision: 'stack_rev_1',
    delayMs: 0,
    ...overrides,
  }
}

function seedTask(overrides: Partial<TaskSeed> = {}): TaskSeed {
  return {
    id: 'task_01',
    displayId: 'T-001',
    title: 'Initialize project',
    description: 'Set up the project.',
    groupId: 'foundation',
    featureIds: [],
    sourceRequirementIds: [],
    sourceCriterionIds: [],
    prerequisiteTaskIds: [],
    status: 'To do',
    ...overrides,
  }
}

function result(tasks: TaskSeed[]): TaskGenerationResult {
  return {
    operationId: 'taskgen_1',
    projectId: 'proj_fintrack',
    sourcePrdRevision: 'prd_rev_1',
    sourceAcRevision: 'ac_rev_1',
    sourceFeatureRevision: 'feat_rev_1',
    sourceStackRevision: 'stack_rev_1',
    tasks,
    generatedAt: NOW,
  }
}

describe('F15 task generation transition', () => {
  it('generates a coherent seed with To do statuses and stable source references', async () => {
    const currentRequest = request()
    const generated = await createMockTaskGenerationService().generateTasks(currentRequest)

    expect(generated.projectId).toBe('proj_fintrack')
    expect(generated.sourcePrdRevision).toBe(currentRequest.sourcePrdRevision)
    expect(generated.sourceAcRevision).toBe(currentRequest.workspace.revision)
    expect(generated.tasks.every((task) => task.status === 'To do')).toBe(true)
    expect(
      generated.tasks.every((task) => TaskPrioritySchema.safeParse(task.priority).success),
    ).toBe(true)
    expect(new Set(generated.tasks.map((task) => task.priority))).toEqual(
      new Set(['high', 'medium', 'low']),
    )
    expect(validateTaskGenerationResult(generated, 'proj_fintrack')).toEqual([])

    const featureTask = generated.tasks.find((task) =>
      task.featureIds.includes('feat_add_transaction'),
    )
    expect(featureTask?.sourceCriterionIds).toEqual(['AC-001'])
    expect(featureTask?.sourceRequirementIds).toEqual(['sec_4_2'])
    // The fixture project confirms no persistence or account boundary, so the
    // data-model and access tasks are not invented and the shell task is the only
    // foundation prerequisite.
    const shellTask = generated.tasks.find((task) => task.title === 'Build application shell')
    expect(shellTask?.id).toBeTruthy()
    expect(featureTask?.prerequisiteTaskIds).toEqual([shellTask!.id])
    const titles = generated.tasks.map((task) => task.title)
    expect(titles).not.toContain('Create project data models')
    expect(titles).not.toContain('Configure access and isolation')
    expect(featureTask?.priority).toBe('high')
    const optionalFeatureTask = generated.tasks.find((task) =>
      task.featureIds.includes('feat_monthly_report'),
    )
    expect(optionalFeatureTask?.sourceCriterionIds).toEqual(['AC-002'])
    expect(optionalFeatureTask?.priority).toBe('low')
  })

  it('excludes unaccepted AI proposals from the generation input', async () => {
    const base = workspace()
    const ghost: AcceptanceCriterion = {
      ...base.criteria[0]!,
      id: 'ac_ghost',
      displayId: 'AC-999',
      title: 'Unaccepted ghost criterion',
    }
    const proposal: AcProposal = {
      id: 'prop_unaccepted',
      projectId: 'proj_fintrack',
      target: 'ac',
      artifactId: 'ac_proj_fintrack',
      baseRevision: base.revision,
      sourcePrdRevision: 'prd_rev_1',
      sourceFeatureRevision: 'feat_rev_1',
      instruction: 'Add a ghost criterion.',
      assistantSummary: 'Added a ghost criterion.',
      changes: [
        {
          kind: 'add',
          criterionId: ghost.id,
          before: null,
          after: ghost,
          fieldChanges: [],
        },
      ],
      status: 'ready',
      createdAt: NOW,
    }
    const withProposal: AcWorkspaceState = {
      ...base,
      conversations: base.conversations.map((conversation) => ({
        ...conversation,
        proposals: [proposal],
      })),
    }

    const generated = await createMockTaskGenerationService().generateTasks(
      request({ workspace: withProposal, sourceAcRevision: withProposal.revision }),
    )

    expect(generated.tasks.flatMap((task) => task.sourceCriterionIds)).not.toContain('AC-999')
    expect(generated.tasks.some((task) => task.title.includes('Unaccepted ghost'))).toBe(false)
  })

  it('rejects stale, existing-artifact, and cancelled generation requests', async () => {
    const service = createMockTaskGenerationService()
    const currentRequest = request()
    const generated = await service.generateTasks(currentRequest)

    await expect(
      service.generateTasks(
        request({
          project: {
            ...currentRequest.project,
            taskGenerationResult: generated,
          },
        }),
      ),
    ).rejects.toMatchObject({ code: 'existing-artifact' })

    await expect(
      service.generateTasks(request({ sourceAcRevision: 'rev_obsolete' })),
    ).rejects.toMatchObject({ code: 'validation' })

    const controller = new AbortController()
    controller.abort()
    await expect(
      service.generateTasks(request({ signal: controller.signal })),
    ).rejects.toMatchObject({ code: 'cancelled' })
  })

  it('rejects duplicate identities, invalid prerequisites, and dependency cycles', () => {
    const duplicate = validateTaskGenerationResult(
      result([seedTask(), seedTask({ id: 'task_01' })]),
      'proj_fintrack',
    )
    expect(duplicate.some((issue) => issue.path === 'id')).toBe(true)

    const invalid = validateTaskGenerationResult(
      result([
        seedTask(),
        seedTask({
          id: 'task_02',
          displayId: 'T-002',
          prerequisiteTaskIds: ['task_01', 'task_01', 'task_missing', 'task_02'],
        }),
      ]),
      'proj_fintrack',
    )
    expect(invalid.some((issue) => issue.message.includes('Duplicate prerequisite'))).toBe(true)
    expect(invalid.some((issue) => issue.message.includes('does not exist'))).toBe(true)
    expect(invalid.some((issue) => issue.message.includes('cannot depend on itself'))).toBe(true)

    const cycle = validateTaskGenerationResult(
      result([
        seedTask({ prerequisiteTaskIds: ['task_02'] }),
        seedTask({
          id: 'task_02',
          displayId: 'T-002',
          prerequisiteTaskIds: ['task_01'],
        }),
      ]),
      'proj_fintrack',
    )
    expect(cycle.some((issue) => issue.message.includes('Dependency cycle'))).toBe(true)

    expect(validateTaskGenerationResult(result([seedTask()]), 'other_project')).toEqual([
      expect.objectContaining({ path: 'projectId' }),
    ])
  })

  it('persists one coherent task handoff without changing planning artifacts', async () => {
    const currentProject = project()
    const generated = await createMockTaskGenerationService().generateTasks(request())
    const service = createMockProjectService()
    seedMockProjectLibrary({ ownerId: OWNER, projects: [currentProject] })

    const updated = await service.saveTaskGenerationResult({
      ownerId: OWNER,
      projectId: currentProject.id,
      result: generated,
      delayMs: 0,
    })
    expect(currentProject.acceptanceCriteriaGenerationResult?.operationId).toBe('op_ac_taskgen')

    expect(updated.taskGenerationResult).toEqual(generated)
    expect(updated.acceptanceCriteriaGenerationResult?.operationId).toBe('op_ac_taskgen')
    expect(updated.prdWorkspaceState?.document.documentRevision).toBe('prd_rev_1')
    expect(updated.featureCanvasState?.hierarchyRevision).toBe('feat_rev_1')
    expect(validateTaskGenerationResult(updated.taskGenerationResult!, updated.id)).toEqual([])
    expect(TaskGenerationError).toBeDefined()
  })
})
