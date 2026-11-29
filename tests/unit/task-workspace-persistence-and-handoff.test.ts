// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { buildF17HandoffModel } from '@/features/tasks/domain/f17-handoff'
import { computeImplementationProgress } from '@/features/tasks/domain/implementation-progress'
import {
  getExportAvailability,
  getImplementationReadiness,
} from '@/features/tasks/domain/implementation-readiness'
import {
  addTask,
  applyCliProgressEvent,
  initializeTaskWorkspace,
  markRequirementsChanged,
  setTaskStatus,
  updateTask,
  type TaskDraft,
} from '@/features/tasks/domain/task-commands'
import { getRecommendedOrder } from '@/features/tasks/domain/task-selectors'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskGenerationResult, TaskSeed, TaskWorkspaceState } from '@/schemas/task'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'

const OWNER = 'owner_task_workspace_tests'
const PROJECT = 'proj_task_persist'
const OTHER_PROJECT = 'proj_task_persist_other'
const NOW = '2026-11-29T10:00:00.000Z'

function confirmedDiscovery(): ConfirmedDiscoveryContext {
  return {
    projectId: PROJECT,
    projectName: 'Task Persist',
    ideaText: 'Personal finance web application for tracking expenses.',
    categoryKey: 'finance-fintrack',
    analysisSummary: 'Track expenses and monthly budgets.',
    items: [],
    confirmedAt: NOW,
  }
}

/** Minimal project fixture with real, schema-valid upstream planning artifacts. */
function projectFixture(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  const discovery = confirmedDiscovery()
  const baseline = buildRecommendedBaseline({
    projectName: discovery.projectName,
    confirmedDiscovery: discovery,
    mode: 'complete',
  })
  return {
    id: PROJECT,
    ownerId: OWNER,
    name: 'Task Persist',
    description: 'Fixture for task workspace persistence.',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    mainPreview: { kind: 'prd', documentLabel: 'PRD' },
    acceptancePreview: null,
    taskGraphPreview: null,
    confirmedDiscovery: discovery,
    techStackDraft: createDraftFromBaseline({ projectId: PROJECT, baseline }),
    initialPrdHandoff: {
      operationId: 'op_prd_1',
      projectId: PROJECT,
      projectName: 'Task Persist',
      hierarchyRevision: 'hier_1',
      discoveryRevision: 'disc_1',
      stackRevision: 'stack_1',
      status: 'ready',
      summary: 'Task Persist PRD',
      sections: [
        {
          id: 'sec_overview',
          heading: 'Overview',
          content: 'Expense and budget tracking.',
          featureIds: ['feat_expenses'],
        },
      ],
      featureTraceability: [
        {
          featureId: 'feat_expenses',
          moduleId: 'mod_expenses',
          title: 'Expense tracking',
          priority: 'must-have',
        },
      ],
      generatedAt: NOW,
    },
    acceptanceCriteriaGenerationResult: {
      operationId: 'op_ac_1',
      projectId: PROJECT,
      projectName: 'Task Persist',
      sourcePrdRevision: 'prd-1',
      sourceMeaningfulPrdRevision: 'prd-meaningful-1',
      sourceFeatureRevision: 'features-1',
      criteria: [
        {
          id: 'AC-001',
          featureId: 'feat_expenses',
          moduleTitle: 'Expenses',
          sourceRequirementIds: ['req_1'],
          title: 'Record an expense',
          givenText: 'The user is signed in.',
          whenText: 'A valid expense is submitted.',
          thenText: 'The transaction is saved.',
          additionalConditions: [],
          scenarioType: null,
        },
      ],
      generatedAt: NOW,
    },
    downstreamArtifactStatus: {
      acNeedsReview: false,
      tasksNeedsReview: false,
      affectedRequirementIds: [],
    },
    ...overrides,
  }
}

function taskSeed(overrides: Partial<TaskSeed> = {}): TaskSeed {
  return {
    id: 'task_001',
    displayId: 'T-001',
    title: 'Define expense schema',
    description: 'Describe persisted entities.',
    groupId: 'foundation',
    featureIds: ['feat_expenses'],
    sourceRequirementIds: ['req_1'],
    sourceCriterionIds: ['AC-001'],
    prerequisiteTaskIds: [],
    status: 'To do',
    ...overrides,
  }
}

function generation(): TaskGenerationResult {
  return {
    operationId: 'op_tasks_persist_1',
    projectId: PROJECT,
    sourcePrdRevision: 'prd-1',
    sourceAcRevision: 'ac-1',
    sourceFeatureRevision: 'features-1',
    sourceStackRevision: 'stack-1',
    tasks: [
      taskSeed(),
      taskSeed({
        id: 'task_002',
        displayId: 'T-002',
        title: 'Implement expense store',
        description: 'Persist transactions.',
        groupId: 'core-services',
        sourceRequirementIds: ['req_2'],
        prerequisiteTaskIds: ['task_001'],
      }),
      taskSeed({
        id: 'task_003',
        displayId: 'T-003',
        title: 'Build expense form',
        description: 'Create the UI.',
        groupId: 'features',
        sourceRequirementIds: ['req_2'],
        prerequisiteTaskIds: ['task_002'],
      }),
    ],
    generatedAt: NOW,
  }
}

function makeWorkspace(): TaskWorkspaceState {
  return initializeTaskWorkspace(PROJECT, generation(), NOW)
}

function addDraft(): TaskDraft {
  return {
    title: 'Add budget report',
    groupId: 'verification',
    description: 'Summarise spending by category.',
    implementationScope: ['Aggregate by category'],
    verificationRequirements: ['Compare against fixtures'],
    featureIds: ['feat_expenses'],
    sourceRequirementIds: ['req_3'],
    sourceCriterionIds: [],
    prerequisiteTaskIds: [],
  }
}

describe('F16 persistence, recovery and F17 handoff', () => {
  beforeEach(() => {
    window.localStorage.clear()
    clearMockProjectLibrary()
    seedMockProjectLibrary({
      ownerId: OWNER,
      projects: [
        projectFixture(),
        projectFixture({
          id: OTHER_PROJECT,
          name: 'Other project',
          taskWorkspaceState: null,
        }),
      ],
    })
    useTaskWorkspaceStore.getState().resetTaskStore()
  })

  it('persists an edited task workspace under the correct project only', async () => {
    const service = createMockProjectService()
    const edited = updateTask(makeWorkspace(), 'task_002', { title: 'Persisted store v2' }, NOW)
    expect(edited.changed).toBe(true)

    const saved = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: edited.state,
      expectedUpdatedAt: NOW,
    })
    expect(saved.taskWorkspaceState?.artifactId).toBe(`tasks:${PROJECT}`)
    const stored = await service.getProject({ ownerId: OWNER, projectId: PROJECT })
    expect(stored?.taskWorkspaceState?.tasks.find((task) => task.id === 'task_002')?.title).toBe(
      'Persisted store v2',
    )
    expect(stored?.taskWorkspaceState?.tasks).toHaveLength(3)
    const other = await service.getProject({ ownerId: OWNER, projectId: OTHER_PROJECT })
    expect(other?.taskWorkspaceState).toBeNull()

    await expect(
      service.saveTaskWorkspace({
        ownerId: OWNER,
        projectId: OTHER_PROJECT,
        taskWorkspaceState: edited.state,
      }),
    ).rejects.toThrow(/another project/)
  })

  it('switching views keeps one canonical task collection and one saved artifact', async () => {
    const store = useTaskWorkspaceStore.getState()
    store.initializeProjectTasks(PROJECT, makeWorkspace())
    for (const view of ['list', 'kanban', 'canvas'] as const) {
      useTaskWorkspaceStore.getState().setActiveView(view)
    }
    const workspace = useTaskWorkspaceStore.getState().workspace!
    expect(workspace.activeView).toBe('canvas')
    expect(workspace.artifactId).toBe(`tasks:${PROJECT}`)
    expect(workspace.tasks.map((task) => task.id)).toEqual(['task_001', 'task_002', 'task_003'])
    expect(new Set(workspace.tasks.map((task) => task.displayId)).size).toBe(3)

    const service = createMockProjectService()
    await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: workspace,
    })
    const projects = await service.listProjects({ ownerId: OWNER })
    expect(projects.filter((project) => project.taskWorkspaceState !== null)).toHaveLength(1)
    expect(
      projects.find((project) => project.id === PROJECT)?.taskWorkspaceState?.tasks,
    ).toHaveLength(3)
  })

  it('a failed save keeps recoverable edited input in the store and can be retried', async () => {
    const store = useTaskWorkspaceStore.getState()
    store.initializeProjectTasks(PROJECT, makeWorkspace())
    expect(
      store.runCommand('Edit task', (current) =>
        updateTask(current, 'task_001', { title: 'Recover me' }, NOW),
      ),
    ).toBe(true)
    useTaskWorkspaceStore.getState().markSaving()
    useTaskWorkspaceStore.getState().markSaveError('Offline — workspace kept locally.')

    const afterFailure = useTaskWorkspaceStore.getState()
    expect(afterFailure.saveStatus).toBe('error')
    expect(afterFailure.saveError).toBe('Offline — workspace kept locally.')
    expect(afterFailure.workspace?.tasks.find((task) => task.id === 'task_001')?.title).toBe(
      'Recover me',
    )

    const service = createMockProjectService()
    const retried = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: afterFailure.workspace!,
    })
    expect(retried.taskWorkspaceState?.tasks.find((task) => task.id === 'task_001')?.title).toBe(
      'Recover me',
    )
    useTaskWorkspaceStore.getState().markSaved(retried.updatedAt)
    expect(useTaskWorkspaceStore.getState().saveStatus).toBe('saved')
  })

  it('keeps a failed status update recoverable and allows a later save', async () => {
    const store = useTaskWorkspaceStore.getState()
    store.resetTaskStore()
    store.initializeProjectTasks(PROJECT, makeWorkspace())
    expect(
      store.runCommand('Change status', (current) =>
        setTaskStatus(current, 'task_002', 'In progress', {}, NOW),
      ),
    ).toBe(true)
    useTaskWorkspaceStore.getState().markSaving()
    useTaskWorkspaceStore.getState().markSaveError('Offline — status remains local.')
    const failed = useTaskWorkspaceStore.getState()
    expect(failed.saveStatus).toBe('error')
    expect(failed.workspace?.tasks.find((task) => task.id === 'task_002')?.status).toBe(
      'In progress',
    )
    expect(
      failed.workspace?.tasks.find((task) => task.id === 'task_002')?.lastStatusUpdate?.source,
    ).toBe('manual')

    const service = createMockProjectService()
    const saved = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: failed.workspace!,
    })
    expect(saved.taskWorkspaceState?.tasks.find((task) => task.id === 'task_002')?.status).toBe(
      'In progress',
    )
  })

  it('an out-of-order save cannot overwrite newer accepted data', async () => {
    const service = createMockProjectService()
    const original = await service.getProject({ ownerId: OWNER, projectId: PROJECT })
    const state = makeWorkspace()
    const first = setTaskStatus(state, 'task_001', 'In progress', {}, NOW).state
    const stale = setTaskStatus(state, 'task_001', 'Done', {}, NOW).state

    const accepted = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: first,
      expectedUpdatedAt: original!.updatedAt,
    })
    expect(accepted.taskWorkspaceState?.tasks[0]?.status).toBe('In progress')

    await expect(
      service.saveTaskWorkspace({
        ownerId: OWNER,
        projectId: PROJECT,
        taskWorkspaceState: stale,
        expectedUpdatedAt: original!.updatedAt,
      }),
    ).rejects.toThrow(/newer saved version/)

    const reread = await service.getProject({ ownerId: OWNER, projectId: PROJECT })
    expect(reread?.taskWorkspaceState?.tasks[0]?.status).toBe('In progress')
    expect(reread?.taskWorkspaceState?.updatedAt).toBe(first.updatedAt)
    expect(reread?.taskWorkspaceState?.progressRevision).toBe(first.progressRevision)
  })

  it('a stale callback cannot restore a deleted project', async () => {
    const service = createMockProjectService()
    const pending = setTaskStatus(makeWorkspace(), 'task_001', 'Done', {}, NOW).state
    seedMockProjectLibrary({
      ownerId: OWNER,
      projects: [projectFixture({ taskWorkspaceState: pending })],
    })
    const beforeDeletion = await service.getProject({ ownerId: OWNER, projectId: PROJECT })
    expect(beforeDeletion?.taskWorkspaceState?.artifactId).toBe(`tasks:${PROJECT}`)

    await service.deleteProject({ ownerId: OWNER, projectId: PROJECT })
    expect(await service.getProject({ ownerId: OWNER, projectId: PROJECT })).toBeNull()
    await expect(
      service.saveTaskWorkspace({
        ownerId: OWNER,
        projectId: PROJECT,
        taskWorkspaceState: pending,
        expectedUpdatedAt: beforeDeletion!.updatedAt,
      }),
    ).rejects.toThrow(/no longer exists/)
    expect(
      (await service.listProjects({ ownerId: OWNER })).some((item) => item.id === PROJECT),
    ).toBe(false)
  })

  it('upstream requirement changes mark review without erasing implementation progress', async () => {
    seedMockProjectLibrary({
      ownerId: OWNER,
      projects: [
        projectFixture({
          downstreamArtifactStatus: {
            acNeedsReview: false,
            tasksNeedsReview: true,
            affectedRequirementIds: ['req_1'],
          },
        }),
      ],
    })
    const service = createMockProjectService()
    const done = setTaskStatus(makeWorkspace(), 'task_001', 'Done', {}, NOW).state
    const moving = setTaskStatus(done, 'task_002', 'In progress', {}, NOW).state
    const reviewed = markRequirementsChanged(moving, ['req_1'], NOW)
    expect(reviewed.changed).toBe(true)
    expect(reviewed.state.tasks[0]?.reviewState.required).toBe(true)
    expect(reviewed.state.tasks[0]?.status).toBe('Done')
    expect(reviewed.state.tasks[1]?.status).toBe('In progress')
    expect(computeImplementationProgress(reviewed.state.tasks)).toMatchObject({
      done: 1,
      inProgress: 1,
      needsReview: 1,
      doneAndNeedsReview: 1,
    })

    const saved = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: reviewed.state,
    })
    expect(saved.downstreamArtifactStatus?.tasksNeedsReview).toBe(true)
    expect(saved.taskWorkspaceState?.tasks[0]?.status).toBe('Done')

    const acknowledged = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: reviewed.state,
      acknowledgeReview: true,
      expectedUpdatedAt: saved.updatedAt,
    })
    expect(acknowledged.downstreamArtifactStatus?.tasksNeedsReview).toBe(false)
  })

  it('presentation-only moves do not trigger review or change progress', async () => {
    const store = useTaskWorkspaceStore.getState()
    store.initializeProjectTasks(PROJECT, makeWorkspace())
    expect(store.moveTasks({ task_001: { x: 120, y: 240 } })).toBe(true)

    const workspace = useTaskWorkspaceStore.getState().workspace!
    expect(useTaskWorkspaceStore.getState().history.entries[0]?.kind).toBe('presentation')
    expect(workspace.positions.task_001).toEqual({ x: 120, y: 240 })
    expect(workspace.tasks.every((task) => !task.reviewState.required)).toBe(true)
    expect(workspace.tasks.map((task) => task.status)).toEqual(['To do', 'To do', 'To do'])
    const project = projectFixture()
    expect(getImplementationReadiness(project, workspace.tasks)).toEqual(
      getImplementationReadiness(project, makeWorkspace().tasks),
    )

    const service = createMockProjectService()
    const saved = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: workspace,
    })
    expect(saved.taskWorkspaceState?.positions.task_001).toEqual({ x: 120, y: 240 })
  })

  it('planning undo removes the new task but keeps newer progress', async () => {
    const store = useTaskWorkspaceStore.getState()
    store.initializeProjectTasks(PROJECT, makeWorkspace())
    expect(
      useTaskWorkspaceStore
        .getState()
        .runCommand('Mark done', (current) => setTaskStatus(current, 'task_001', 'Done', {}, NOW)),
    ).toBe(true)
    expect(
      useTaskWorkspaceStore
        .getState()
        .runCommand('Add task', (current) => addTask(current, addDraft(), NOW)),
    ).toBe(true)
    expect(useTaskWorkspaceStore.getState().undo()).toBe(true)

    const restored = useTaskWorkspaceStore.getState().workspace!
    expect(restored.tasks.some((task) => task.title === 'Add budget report')).toBe(false)
    expect(restored.tasks).toHaveLength(3)
    expect(restored.tasks.find((task) => task.id === 'task_001')?.status).toBe('Done')
    expect(restored.positions['task_004']).toBeUndefined()

    const service = createMockProjectService()
    const saved = await service.saveTaskWorkspace({
      ownerId: OWNER,
      projectId: PROJECT,
      taskWorkspaceState: restored,
    })
    expect(saved.taskWorkspaceState?.tasks.find((task) => task.id === 'task_001')?.status).toBe(
      'Done',
    )
  })

  it('implementation readiness derives from current valid planning data, not Done progress', () => {
    const state = makeWorkspace()
    const project = projectFixture()
    const ready = getImplementationReadiness(project, state.tasks)
    expect(ready.available).toBe(true)
    expect(ready.reasons).toEqual([])
    expect(computeImplementationProgress(state.tasks).done).toBe(0)

    const cyclic = state.tasks.map((task) =>
      task.id === 'task_001' ? { ...task, prerequisiteTaskIds: ['task_002'] } : task,
    )
    const invalid = getImplementationReadiness(project, cyclic)
    expect(invalid.available).toBe(false)
    expect(invalid.reasons).toContain('Task dependencies are invalid.')

    const empty = getImplementationReadiness(project, [])
    expect(empty.reasons).toContain('Task plan is empty.')
    expect(getImplementationReadiness(null, state.tasks).reasons).toContain(
      'Project is unavailable.',
    )
    const reviewing = getImplementationReadiness(
      projectFixture(),
      state.tasks.map((task) =>
        task.id === 'task_003'
          ? { ...task, reviewState: { required: true, reasons: ['Changed requirement'] } }
          : task,
      ),
    )
    expect(reviewing.reasons).toContain('Applicable review requirements are unresolved.')
  })

  it('export remains available for partial artifacts', () => {
    const state = makeWorkspace()
    const partial = projectFixture({
      techStackDraft: null,
      initialPrdHandoff: null,
      acceptanceCriteriaGenerationResult: null,
      taskWorkspaceState: state,
    })
    const availability = getExportAvailability(partial)
    expect(availability.available).toBe(true)
    expect(availability.artifactIds).toContain('tasks')
    expect(availability.artifactIds).not.toContain('prd')

    const empty = projectFixture({
      discoveryDraft: null,
      confirmedDiscovery: null,
      techStackDraft: null,
      featureCanvasState: null,
      featureGenerationHandoff: null,
      initialPrdHandoff: null,
      prdWorkspaceState: null,
      acWorkspaceState: null,
      acceptanceCriteriaGenerationResult: null,
      taskGenerationResult: null,
      taskWorkspaceState: null,
    })
    expect(getExportAvailability(empty)).toEqual({ available: false, artifactIds: [] })
    expect(getExportAvailability(null).available).toBe(false)
  })

  it('builds an F17 read model from current context, prerequisite order, statuses and CLI metadata', () => {
    const project = projectFixture()
    const cli = applyCliProgressEvent(
      makeWorkspace(),
      {
        eventId: 'evt_f17_1',
        projectId: PROJECT,
        taskId: 'task_002',
        status: 'In review',
        source: 'cli',
        occurredAt: NOW,
        sequence: 4,
      },
      NOW,
    ).state
    const reviewed = markRequirementsChanged(cli, ['req_2'], NOW).state
    const model = buildF17HandoffModel(project, reviewed)

    expect(model.project).toMatchObject({
      id: PROJECT,
      name: 'Task Persist',
      confirmedDiscovery: project.confirmedDiscovery,
      selectedStack: project.techStackDraft,
      prd: project.initialPrdHandoff === null ? null : (project.prdWorkspaceState ?? null),
      acceptanceCriteria: project.acWorkspaceState ?? null,
    })
    expect(model.tasks.map((task) => task.id)).toEqual(
      getRecommendedOrder(reviewed.tasks).map((task) => task.id),
    )
    expect(model.tasks.map((task) => task.recommendedOrder)).toEqual([0, 1, 2])
    const first = model.tasks.find((task) => task.id === 'task_001')!
    const second = model.tasks.find((task) => task.id === 'task_002')!
    const third = model.tasks.find((task) => task.id === 'task_003')!
    expect(second.prerequisiteTaskIds).toContain(first.id)
    expect(third.prerequisiteTaskIds).toContain(second.id)
    expect(second.status).toBe('In review')
    expect(second.lastStatusUpdate).toEqual({
      source: 'cli',
      updatedAt: NOW,
      eventId: 'evt_f17_1',
    })
    expect(third.reviewRequired).toBe(true)
    expect(third.reviewReasons[0]).toMatch(/requirement/)
    expect(third.objective).toBe(reviewed.tasks.find((task) => task.id === 'task_003')?.description)
    expect(model.progress).toMatchObject({ total: 3, done: 0, inReview: 1, needsReview: 2 })
    expect(model.readiness.available).toBe(false)
    expect(model.sourceRevisions).toMatchObject({
      prd: 'prd-1',
      ac: 'ac-1',
      feature: 'features-1',
      stack: 'stack-1',
      plan: reviewed.planRevision,
      progress: reviewed.progressRevision,
    })
    expect(model.cli).toEqual({
      status: 'connected',
      lastEventId: 'evt_f17_1',
      lastSequence: 4,
      failureMessage: null,
    })
  })
})
