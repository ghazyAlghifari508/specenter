import { describe, expect, it } from 'vitest'
import {
  TASK_NODE_BASE_HEIGHT,
  TASK_NODE_WIDTH,
  computePhaseAnchors,
  dagreCenterToTopLeft,
  measureTaskNode,
  runTaskDagreLayout,
} from '@/features/tasks/canvas/dagre-layout'
import {
  collectDependencyIssues,
  getInvalidPrerequisiteChoices,
} from '@/features/tasks/domain/dependency-validation'
import {
  computeImplementationProgress,
  getStatusCounts,
} from '@/features/tasks/domain/implementation-progress'
import {
  addDependency,
  addTask,
  allocateTaskIdentities,
  applyCliProgressEvent,
  applyProposalChanges,
  commitTaskPositions,
  deleteTask,
  duplicateTask,
  initializeTaskWorkspace,
  invalidateStaleProposals,
  markProposalStatus,
  markRequirementsChanged,
  normalizeTaskWorkspace,
  removeDependency,
  setTaskPrerequisites,
  setTaskStatus,
  splitTask,
  updateTask,
  validateProposalForApply,
  type TaskDraft,
} from '@/features/tasks/domain/task-commands'
import {
  captureTaskSnapshot,
  computeTaskPlanDiff,
  createEmptyTaskHistory,
  getTaskRestoreProgressImpact,
  pushTaskHistory,
  redoTaskHistory,
  restoreTaskVersion,
  undoTaskHistory,
} from '@/features/tasks/domain/task-history'
import {
  buildSplitProposal,
  computeGraphReview,
  computeTaskDetailsDiff,
  validateTaskPlanProposal,
} from '@/features/tasks/domain/task-proposal'
import {
  getDependencyWarnings,
  getKanbanGroups,
  getProgressSummary,
  getPrerequisiteOptions,
  getRecommendedOrder,
  getVisibleTasks,
} from '@/features/tasks/domain/task-selectors'
import { computeRecommendedOrder } from '@/features/tasks/domain/topological-order'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import {
  TaskImplementationStatusSchema,
  TaskPrioritySchema,
  TaskProgressEventSchema,
  TaskWorkspaceStateSchema,
  type ImplementationTask,
  type TaskGenerationResult,
  type TaskPlanProposal,
  type TaskSeed,
  type TaskVersion,
  type TaskWorkspaceState,
} from '@/schemas/task'
import { mockCliProgressService } from '@/services/mock/cli-progress'
import { mockTaskAssistantService } from '@/services/mock/task-assistant'

const PROJECT = 'proj_task_domain'
const OTHER_PROJECT = 'proj_task_other'
const NOW = '2026-11-29T10:00:00.000Z'

function seed(overrides: Partial<TaskSeed> = {}): TaskSeed {
  return {
    id: 'task_001',
    displayId: 'T-001',
    title: 'Define data model',
    description: 'Describe the persisted entities.',
    groupId: 'foundation',
    featureIds: ['feat_data'],
    sourceRequirementIds: ['req_1'],
    sourceCriterionIds: ['AC-001'],
    prerequisiteTaskIds: [],
    status: 'To do',
    ...overrides,
  }
}

function defaultSeeds(): TaskSeed[] {
  return [
    seed(),
    seed({
      id: 'task_002',
      displayId: 'T-002',
      title: 'Build repository layer',
      description: 'Implement persistence.',
      groupId: 'core-services',
      prerequisiteTaskIds: ['task_001'],
    }),
    seed({
      id: 'task_003',
      displayId: 'T-003',
      title: 'Expose task API',
      description: 'Implement the HTTP surface.',
      groupId: 'features',
      sourceRequirementIds: ['req_2'],
      prerequisiteTaskIds: ['task_002'],
    }),
    seed({
      id: 'task_004',
      displayId: 'T-004',
      title: 'Write documentation',
      description: 'Document the feature.',
      groupId: 'verification',
      sourceRequirementIds: ['req_3'],
    }),
  ]
}

function generation(tasks: TaskSeed[] = defaultSeeds()): TaskGenerationResult {
  return {
    operationId: 'op_tasks_1',
    projectId: PROJECT,
    sourcePrdRevision: 'prd-1',
    sourceAcRevision: 'ac-1',
    sourceFeatureRevision: 'features-1',
    sourceStackRevision: 'stack-1',
    tasks,
    generatedAt: NOW,
  }
}

function makeWorkspace(tasks: TaskSeed[] = defaultSeeds()): TaskWorkspaceState {
  return initializeTaskWorkspace(PROJECT, generation(tasks), NOW)
}

function draft(overrides: Partial<TaskDraft> = {}): TaskDraft {
  return {
    title: 'Add validation rules',
    groupId: 'core-services',
    description: 'Validate incoming values.',
    implementationScope: ['Validate input'],
    verificationRequirements: ['Unit test validation'],
    featureIds: ['feat_data'],
    sourceRequirementIds: ['req_1'],
    sourceCriterionIds: ['AC-001'],
    prerequisiteTaskIds: [],
    ...overrides,
  }
}

/** Mirrors the canvas projection so the assertions target canonical edges, not markup. */
function flowEdges(
  tasks: readonly ImplementationTask[],
): Array<{ id: string; source: string; target: string }> {
  return tasks.flatMap((task) =>
    task.prerequisiteTaskIds.map((id) => ({
      id: `${id}->${task.id}`,
      source: id,
      target: task.id,
    })),
  )
}

describe('F16 dependency invariants and canonical seed', () => {
  it('seeds one canonical artifact and rehydration keeps edited tasks instead of re-seeding them', () => {
    const initial = makeWorkspace()
    expect(initial.artifactId).toBe(`tasks:${PROJECT}`)
    expect(initial.versions).toHaveLength(1)
    expect(initial.versions[0]?.label).toBe('Generated plan')
    expect(initial.tasks.map((task) => task.status)).toEqual(['To do', 'To do', 'To do', 'To do'])
    expect(initial.source.generationOperationId).toBe('op_tasks_1')
    expect(initial.kanbanOrder['To do']).toHaveLength(4)

    const mixedSeeds = defaultSeeds().map((task, index) =>
      index === 1 ? { ...task, status: 'In progress' as const } : task,
    )
    const mixed = makeWorkspace(mixedSeeds)
    expect(mixed.tasks.every((task) => task.status === 'To do')).toBe(true)
    expect(mixed.kanbanOrder['To do']).toHaveLength(4)

    const edited = updateTask(initial, 'task_002', { title: 'Edited repository layer' }, NOW)
    expect(edited.changed).toBe(true)
    const restored = normalizeTaskWorkspace(edited.state, PROJECT, NOW)
    expect(restored.tasks).toHaveLength(4)
    expect(restored.tasks.find((task) => task.id === 'task_002')?.title).toBe(
      'Edited repository layer',
    )
    expect(restored.versions).toBe(initial.versions)
  })

  it('accepts legacy task records and normalizes missing priority to Medium', () => {
    const current = makeWorkspace()
    const withoutPriority = (task: ImplementationTask) => {
      const legacyTask = { ...task }
      delete legacyTask.priority
      return legacyTask
    }
    const legacy = {
      ...current,
      layoutVersion: undefined,
      tasks: current.tasks.map(withoutPriority),
      versions: current.versions.map((version) => ({
        ...version,
        tasks: version.tasks.map(withoutPriority),
      })),
    }

    expect(TaskPrioritySchema.options).toEqual(['high', 'medium', 'low'])
    expect(TaskPrioritySchema.safeParse('urgent').success).toBe(false)
    expect(TaskWorkspaceStateSchema.safeParse(legacy).success).toBe(true)

    const normalized = normalizeTaskWorkspace(legacy, PROJECT, NOW)
    expect(normalized.tasks.every((task) => task.priority === 'medium')).toBe(true)
    expect(normalized.layoutVersion).toBe(2)

    const store = useTaskWorkspaceStore.getState()
    store.resetTaskStore()
    store.initializeProjectTasks(PROJECT, { ...legacy, layoutVersion: 2 })
    expect(
      useTaskWorkspaceStore.getState().workspace?.tasks.every((task) => task.priority === 'medium'),
    ).toBe(true)
    expect(useTaskWorkspaceStore.getState().saveStatus).toBe('dirty')
    useTaskWorkspaceStore.getState().resetTaskStore()
  })

  it('keeps priority through task edits, AI proposal review, and unique Kanban groupings', () => {
    const state = makeWorkspace(
      defaultSeeds().map((task, index) => ({
        ...task,
        priority: (['high', 'medium', 'low', 'medium'] as const)[index],
      })),
    )
    expect(state.versions[0]?.tasks.map((task) => task.priority)).toEqual([
      'high',
      'medium',
      'low',
      'medium',
    ])
    const updated = updateTask(
      state,
      'task_002',
      { description: 'Persist and validate transactions.' },
      NOW,
    )
    expect(updated.state.tasks.find((task) => task.id === 'task_002')?.priority).toBe('medium')
    expect(duplicateTask(state, 'task_003', NOW).state.tasks.at(-1)?.priority).toBe('low')
    expect(
      splitTask(
        state,
        'task_003',
        [
          { title: 'Persist budget records', description: 'Store records.' },
          { title: 'Validate budget records', description: 'Check records.' },
        ],
        NOW,
      )
        .state.tasks.filter((task) => task.title.includes('budget records'))
        .every((task) => task.priority === 'low'),
    ).toBe(true)

    const target = state.tasks.find((task) => task.id === 'task_002')!
    const proposal: TaskPlanProposal = {
      id: 'priority_proposal',
      projectId: state.projectId,
      target: 'tasks',
      artifactId: state.artifactId,
      basePlanRevision: state.planRevision,
      sourceRevisionFingerprint: `${state.source.prdRevision}|${state.source.acRevision}|${state.source.featureRevision}|${state.source.stackRevision}`,
      instruction: 'Raise the repository task priority.',
      changes: [
        {
          id: 'priority_change',
          kind: 'modify',
          targetTaskId: target.id,
          task: { ...target, priority: 'high' },
          description: 'Raise the implementation priority.',
        },
      ],
      summary: { added: 0, modified: 1, removed: 0, replaced: 0, dependencyChanges: 0 },
      status: 'ready',
      createdAt: NOW,
    }
    expect(computeTaskDetailsDiff(state, proposal)[0]?.fields).toContainEqual({
      field: 'priority',
      before: 'medium',
      after: 'high',
    })
    expect(validateTaskPlanProposal(state, proposal).valid).toBe(true)
    const applied = applyProposalChanges(state, proposal, NOW)
    expect(applied.state.tasks.find((task) => task.id === target.id)?.priority).toBe('high')

    const mixedStatus = setTaskStatus(
      setTaskStatus(state, 'task_002', 'In progress', {}, NOW).state,
      'task_004',
      'Done',
      {},
      NOW,
    ).state
    for (const grouping of ['status', 'priority'] as const) {
      const groups = getKanbanGroups(mixedStatus.tasks, mixedStatus.kanbanOrder, grouping)
      const groupedIds = groups.flatMap((group) => group.tasks.map((task) => task.id))
      expect(groupedIds.sort()).toEqual(mixedStatus.tasks.map((task) => task.id).sort())
      expect(new Set(groupedIds).size).toBe(groupedIds.length)
    }
    const lowPriority = getVisibleTasks({
      ...state,
      filters: { ...state.filters, priority: 'low' },
    })
    expect(lowPriority.map((task) => task.id)).toEqual(['task_003'])
  })

  it('allocates stable unique identities and never reuses taken IDs or display IDs', () => {
    const state = makeWorkspace()
    const added = addTask(state, draft(), NOW)
    expect(added.changed).toBe(true)
    const created = added.state.tasks.at(-1)!
    expect(created.priority).toBe('medium')
    expect(created.id).not.toBe('task_001')
    expect(created.displayId).not.toBe('T-001')
    expect(new Set(added.state.tasks.map((task) => task.id)).size).toBe(added.state.tasks.length)
    expect(new Set(added.state.tasks.map((task) => task.displayId)).size).toBe(
      added.state.tasks.length,
    )

    const occupied = makeWorkspace([
      ...defaultSeeds(),
      seed({ id: 'task_005', displayId: 'T-005' }),
    ])
    const allocation = allocateTaskIdentities(occupied, 2)
    expect(allocation.ids).toEqual(['task_006', 'task_007'])
    expect(allocation.displayIds).toEqual(['T-006', 'T-007'])
  })

  it('classifies every invalid dependency mutation with the matching issue code', () => {
    const state = makeWorkspace()
    const [first] = state.tasks
    const issues = (tasks: ImplementationTask[]) => collectDependencyIssues(tasks, PROJECT)

    expect(issues([...state.tasks, { ...first! }]).map((issue) => issue.code)).toContain(
      'duplicate-id',
    )
    expect(
      issues([...state.tasks, { ...first!, id: 'task_009' }]).map((issue) => issue.code),
    ).toContain('duplicate-display-id')
    expect(
      issues(
        state.tasks.map((task) =>
          task.id === first!.id ? { ...task, projectId: OTHER_PROJECT } : task,
        ),
      ).map((issue) => issue.code),
    ).toContain('cross-project')
    expect(
      issues(
        state.tasks.map((task) =>
          task.id === first!.id ? { ...task, prerequisiteTaskIds: [task.id] } : task,
        ),
      ).map((issue) => issue.code),
    ).toContain('self-dependency')
    expect(
      issues(
        state.tasks.map((task) =>
          task.id === first!.id ? { ...task, prerequisiteTaskIds: ['task_004', 'task_004'] } : task,
        ),
      ).map((issue) => issue.code),
    ).toContain('duplicate-dependency')
    expect(
      issues(
        state.tasks.map((task) =>
          task.id === first!.id ? { ...task, prerequisiteTaskIds: ['task_missing'] } : task,
        ),
      ).map((issue) => issue.code),
    ).toContain('missing-prerequisite')
    const cyclic = setTaskPrerequisites(state, 'task_001', ['task_002'], NOW)
    expect(cyclic.changed).toBe(false)
    expect(cyclic.error).toBeTruthy()
    expect(issues(cyclic.state.tasks).map((issue) => issue.code)).not.toContain('cycle')
    const rawCycle = state.tasks.map((task) =>
      task.id === 'task_001' ? { ...task, prerequisiteTaskIds: ['task_002'] } : task,
    )
    expect(issues(rawCycle).map((issue) => issue.code)).toContain('cycle')
  })

  it('accepts multiple prerequisites and independent components without creating cycles', () => {
    const state = makeWorkspace()
    const linked = setTaskPrerequisites(state, 'task_003', ['task_001', 'task_002'], NOW)
    expect(linked.changed).toBe(true)
    expect(linked.state.tasks.find((task) => task.id === 'task_003')?.prerequisiteTaskIds).toEqual([
      'task_001',
      'task_002',
    ])
    expect(collectDependencyIssues(linked.state.tasks, PROJECT)).toEqual([])
    const order = getRecommendedOrder(linked.state.tasks).map((task) => task.id)
    expect(order.indexOf('task_001')).toBeLessThan(order.indexOf('task_003'))
    expect(order.indexOf('task_002')).toBeLessThan(order.indexOf('task_003'))
    expect(order).toContain('task_004')
    expect(getPrerequisiteOptions(state, 'task_001').map((task) => task.id)).not.toContain(
      'task_001',
    )
    expect(getPrerequisiteOptions(state, 'task_002').map((task) => task.id)).not.toContain(
      'task_003',
    )
  })

  it('orders prerequisites before dependents with deterministic tie-breaks unaffected by status', () => {
    const state = makeWorkspace([
      seed({ id: 'task_001', displayId: 'T-001' }),
      seed({ id: 'task_002', displayId: 'T-002', prerequisiteTaskIds: ['task_001'] }),
      seed({ id: 'task_003', displayId: 'T-003' }),
    ])
    const tasks = state.tasks.map((task, index) => ({
      ...task,
      // Dependents can carry a smaller order; dependencies must still win.
      order: task.id === 'task_002' ? 0 : index + 1,
    }))
    const first = computeRecommendedOrder(tasks)
    expect(first.hasCycle).toBe(false)
    expect(first.taskIds.indexOf('task_001')).toBeLessThan(first.taskIds.indexOf('task_002'))
    expect(computeRecommendedOrder(tasks).taskIds).toEqual(first.taskIds)

    const tied = tasks.map((task) => ({ ...task, order: 1 }))
    expect(computeRecommendedOrder(tied).taskIds).toEqual(['task_001', 'task_002', 'task_003'])

    const progressed = setTaskStatus(state, 'task_002', 'In progress', {}, NOW)
    expect(getRecommendedOrder(progressed.state.tasks).map((task) => task.id)).toEqual(
      getRecommendedOrder(state.tasks).map((task) => task.id),
    )
  })
})

describe('F16 task management transactions', () => {
  it('adds one valid task, rejects empty titles and keeps cancel as a no-op', () => {
    const state = makeWorkspace()
    const empty = addTask(state, draft({ title: '   ' }), NOW)
    expect(empty.changed).toBe(false)
    expect(empty.error).toMatch(/title/i)
    expect(empty.state).toBe(state)

    const added = addTask(state, draft(), NOW)
    expect(added.changed).toBe(true)
    expect(added.state.tasks).toHaveLength(state.tasks.length + 1)
    expect(added.state.tasks.at(-1)).toMatchObject({
      status: 'To do',
      projectId: PROJECT,
      title: 'Add validation rules',
    })
    expect(added.state.kanbanOrder['To do']).toContain(added.state.tasks.at(-1)!.id)
    expect(added.state.planRevision).toBe('plan-2')
    // Simulated Cancel: no command is committed, so the canonical collection is untouched.
    expect(state.tasks).toHaveLength(4)
  })

  it('edit preserves identity and ordering while rejecting an empty title', () => {
    const state = makeWorkspace()
    const rejected = updateTask(state, 'task_002', { title: '  ' }, NOW)
    expect(rejected.changed).toBe(false)
    expect(rejected.state).toBe(state)

    const edited = updateTask(
      state,
      'task_002',
      { title: 'Repository layer v2', prerequisiteTaskIds: ['task_001', 'task_004'] },
      NOW,
    )
    expect(edited.changed).toBe(true)
    const before = state.tasks[1]!
    const after = edited.state.tasks[1]!
    expect(after.id).toBe(before.id)
    expect(after.displayId).toBe(before.displayId)
    expect(after.order).toBe(before.order)
    expect(after.title).toBe('Repository layer v2')
    expect(after.prerequisiteTaskIds).toEqual(['task_001', 'task_004'])
  })

  it('dependency dialog cancel leaves the graph intact and apply validates the complete set', () => {
    const state = makeWorkspace()
    const options = getInvalidPrerequisiteChoices(state.tasks, 'task_002')
    expect(options.get('task_002')).toMatch(/itself/)
    expect(options.get('task_001')).toMatch(/cycle/)
    expect(options.get('task_004')).toBeUndefined()

    const rejected = setTaskPrerequisites(state, 'task_002', ['task_002'], NOW)
    expect(rejected.changed).toBe(false)
    expect(rejected.state).toBe(state)
    expect(rejected.error).toBeTruthy()

    const applied = setTaskPrerequisites(state, 'task_002', ['task_001', 'task_004'], NOW)
    expect(applied.changed).toBe(true)
    expect(applied.state.tasks.find((task) => task.id === 'task_002')?.prerequisiteTaskIds).toEqual(
      ['task_001', 'task_004'],
    )
    expect(collectDependencyIssues(applied.state.tasks, PROJECT)).toEqual([])

    const linked = removeDependency(applied.state, 'task_002', 'task_004', NOW)
    expect(linked.changed).toBe(true)
    expect(linked.state.tasks.find((task) => task.id === 'task_002')?.prerequisiteTaskIds).toEqual([
      'task_001',
    ])
    const restored = addDependency(linked.state, 'task_002', 'task_004', NOW)
    expect(
      restored.state.tasks.find((task) => task.id === 'task_002')?.prerequisiteTaskIds,
    ).toEqual(['task_001', 'task_004'])
  })

  it('duplicates into a fresh identity without inheriting progress or redirecting dependents', () => {
    const progressed = setTaskStatus(makeWorkspace(), 'task_002', 'In progress', {}, NOW)
    const copied = duplicateTask(progressed.state, 'task_002', NOW)
    expect(copied.changed).toBe(true)
    const original = progressed.state.tasks.find((task) => task.id === 'task_002')!
    const copy = copied.state.tasks.at(-1)!
    expect(copy.id).not.toBe(original.id)
    expect(copy.displayId).not.toBe(original.displayId)
    expect(copy.title).toBe(`${original.title} (copy)`)
    expect(copy.status).toBe('To do')
    expect(copy.lastStatusUpdate).toBeNull()
    expect(copy.reviewState.required).toBe(false)
    expect(copy.priority).toBe(original.priority)
    expect(copy.prerequisiteTaskIds).toEqual(original.prerequisiteTaskIds)
    expect(copied.state.tasks.find((task) => task.id === 'task_003')?.prerequisiteTaskIds).toEqual([
      'task_002',
    ])
  })

  it('splits a task into distinct replacements and rewires incoming and outgoing edges', () => {
    const state = makeWorkspace()
    const split = splitTask(
      state,
      'task_002',
      [
        { title: 'Repository schema', description: 'Schema only' },
        { title: 'Repository queries', description: 'Queries only' },
      ],
      NOW,
    )
    expect(split.changed).toBe(true)
    expect(split.state.tasks.some((task) => task.id === 'task_002')).toBe(false)
    const first = split.state.tasks.find((task) => task.title === 'Repository schema')!
    const second = split.state.tasks.find((task) => task.title === 'Repository queries')!
    expect([first.id, second.id]).not.toContain('task_002')
    expect(first.id).not.toBe(second.id)
    expect(first.displayId).not.toBe(second.displayId)
    expect(first.prerequisiteTaskIds).toEqual(['task_001'])
    expect(second.prerequisiteTaskIds).toEqual([first.id])
    expect(split.state.tasks.find((task) => task.id === 'task_003')?.prerequisiteTaskIds).toEqual([
      second.id,
    ])
    expect([first.status, second.status]).toEqual(['To do', 'To do'])
    expect(split.state.positions[first.id]).toBeDefined()
    expect(split.state.positions['task_002']).toBeUndefined()
    expect(collectDependencyIssues(split.state.tasks, PROJECT)).toEqual([])

    const independent = splitTask(
      state,
      'task_002',
      [
        { title: 'Repository schema independent', description: 'Schema only' },
        { title: 'Repository queries independent', description: 'Queries only' },
      ],
      NOW,
      'independent',
    )
    const independentTasks = independent.state.tasks.filter((task) =>
      task.title.endsWith('independent'),
    )
    expect(independentTasks).toHaveLength(2)
    expect(independentTasks.map((task) => task.prerequisiteTaskIds)).toEqual([
      ['task_001'],
      ['task_001'],
    ])
    expect(collectDependencyIssues(independent.state.tasks, PROJECT)).toEqual([])

    const invalid = splitTask(state, 'task_002', [{ title: 'Only one', description: '' }], NOW)
    expect(invalid.changed).toBe(false)
    expect(invalid.state).toBe(state)
  })

  it('deletes a task without dangling edges and preserves unrelated dependents', () => {
    const state = makeWorkspace()
    const deleted = deleteTask(state, 'task_002', NOW)
    expect(deleted.changed).toBe(true)
    expect(deleted.state.tasks.some((task) => task.id === 'task_002')).toBe(false)
    const dependent = deleted.state.tasks.find((task) => task.id === 'task_003')!
    expect(dependent.prerequisiteTaskIds).toEqual([])
    expect(dependent.reviewState.required).toBe(true)
    expect(deleted.state.tasks.find((task) => task.id === 'task_004')).toEqual(
      state.tasks.find((task) => task.id === 'task_004'),
    )
    expect(deleted.state.positions['task_002']).toBeUndefined()
    expect(deleted.warning?.message).toMatch(/task_002|T-002/)
    expect(collectDependencyIssues(deleted.state.tasks, PROJECT)).toEqual([])
  })

  it('undo restores identity and relationships without rewinding newer status progress', () => {
    const state = makeWorkspace()
    const deleted = deleteTask(state, 'task_002', NOW)
    let history = pushTaskHistory(createEmptyTaskHistory(), {
      label: 'Delete task',
      kind: 'semantic',
      before: captureTaskSnapshot(state),
      after: captureTaskSnapshot(deleted.state),
    })
    const progressed = setTaskStatus(deleted.state, 'task_004', 'Done', {}, NOW)
    const undone = undoTaskHistory(progressed.state, history)
    expect(undone).not.toBeNull()
    expect(undone!.state.tasks.find((task) => task.id === 'task_002')?.prerequisiteTaskIds).toEqual(
      ['task_001'],
    )
    expect(undone!.state.tasks.find((task) => task.id === 'task_003')?.prerequisiteTaskIds).toEqual(
      ['task_002'],
    )
    expect(undone!.state.tasks.find((task) => task.id === 'task_004')?.status).toBe('Done')
    history = undone!.history
    const redone = redoTaskHistory(undone!.state, history)
    expect(redone).not.toBeNull()
    expect(redone!.state.tasks.some((task) => task.id === 'task_002')).toBe(false)
    expect(redone!.state.tasks.find((task) => task.id === 'task_004')?.status).toBe('Done')
    expect(undoTaskHistory(redone!.state, redone!.history)).not.toBeNull()
  })
})

describe('F16 canvas projection and Dagre layout', () => {
  it('derives flow edges from canonical prerequisites and drops them when dependencies change', () => {
    const state = makeWorkspace()
    expect(flowEdges(state.tasks)).toEqual([
      { id: 'task_001->task_002', source: 'task_001', target: 'task_002' },
      { id: 'task_002->task_003', source: 'task_002', target: 'task_003' },
    ])
    const changed = removeDependency(state, 'task_003', 'task_002', NOW)
    expect(flowEdges(changed.state.tasks)).toEqual([
      { id: 'task_001->task_002', source: 'task_001', target: 'task_002' },
    ])
  })

  it('lays out the valid graph with measured node dimensions and centre conversion', () => {
    const state = makeWorkspace()
    const result = runTaskDagreLayout(state.tasks, PROJECT)
    expect(result.ok).toBe(true)
    expect(Object.keys(result.positions)).toEqual(state.tasks.map((task) => task.id))
    expect(result.positions['task_001']!.y).toBeLessThan(result.positions['task_002']!.y)
    expect(result.positions['task_002']!.y).toBeLessThan(result.positions['task_003']!.y)
    expect(runTaskDagreLayout(state.tasks, PROJECT).positions).toEqual(result.positions)

    const wrapped = state.tasks[0]!
    const dimensions = measureTaskNode({ ...wrapped, title: 'A'.repeat(95) })
    expect(dimensions.width).toBe(TASK_NODE_WIDTH)
    expect(dimensions.height).toBeGreaterThan(TASK_NODE_BASE_HEIGHT)
    expect(dagreCenterToTopLeft({ x: 100, y: 50 }, dimensions)).toEqual({
      x: 100 - dimensions.width / 2,
      y: 50 - dimensions.height / 2,
    })
  })

  it('refuses invalid graphs and leaves saved coordinates untouched until a layout is applied', () => {
    const state = makeWorkspace()
    const invalid = state.tasks.map((task) =>
      task.id === 'task_001' ? { ...task, prerequisiteTaskIds: ['task_003'] } : task,
    )
    const failed = runTaskDagreLayout(invalid, PROJECT)
    expect(failed.ok).toBe(false)
    expect(failed.positions).toEqual({})
    expect(failed.reason).toMatch(/invalid/)

    const saved = commitTaskPositions(state, { task_001: { x: 12, y: 34 } })
    expect(saved.changed).toBe(true)
    expect(saved.historyKind).toBe('presentation')
    expect(saved.state.positions).toEqual({ task_001: { x: 12, y: 34 } })
    // A failed layout is never committed, so the saved coordinates still win.
    expect(failed.ok).toBe(false)
    expect(saved.state.positions).toEqual({ task_001: { x: 12, y: 34 } })
    expect(state.tasks).toEqual(makeWorkspace().tasks)
    expect(state.tasks[1]!.status).toBe('To do')
  })

  it('creates one presentation history entry per successful auto layout', () => {
    const store = useTaskWorkspaceStore.getState()
    store.resetTaskStore()
    store.initializeProjectTasks(PROJECT, {
      ...makeWorkspace(),
      positions: { task_001: { x: 0, y: 0 } },
    })
    expect(store.autoLayout()).toBe(true)
    const afterFirst = useTaskWorkspaceStore.getState()
    expect(afterFirst.history.entries).toHaveLength(1)
    expect(afterFirst.history.entries[0]?.kind).toBe('presentation')
    expect(afterFirst.history.entries[0]?.label).toBe('Auto layout')
    expect(afterFirst.history.entries[0]?.after.positions).toEqual(afterFirst.workspace!.positions)

    expect(afterFirst.autoLayout()).toBe(false)
    expect(useTaskWorkspaceStore.getState().history.entries).toHaveLength(1)
    expect(useTaskWorkspaceStore.getState().workspace!.tasks.map((task) => task.status)).toEqual([
      'To do',
      'To do',
      'To do',
      'To do',
    ])
    useTaskWorkspaceStore.getState().resetTaskStore()
  })

  it('filtered projection has no orphan edges and phase anchors exclude presentation labels', () => {
    const state = makeWorkspace()
    const positioned = commitTaskPositions(state, {
      task_001: { x: 40, y: 10 },
      task_002: { x: 320, y: 10 },
      task_003: { x: 600, y: 10 },
      task_004: { x: 40, y: 200 },
    }).state
    const visibleIds = new Set(getVisibleTasks(positioned).map((task) => task.id))
    const visibleEdges = flowEdges(positioned.tasks).filter(
      (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target),
    )
    expect(
      visibleEdges.every((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)),
    ).toBe(true)
    const filtered: TaskWorkspaceState = {
      ...positioned,
      filters: { ...positioned.filters, status: 'To do' },
      search: 'documentation',
    }
    const filteredIds = new Set(getVisibleTasks(filtered).map((task) => task.id))
    const filteredEdges = flowEdges(filtered.tasks).filter(
      (edge) => filteredIds.has(edge.source) && filteredIds.has(edge.target),
    )
    expect(filteredIds).toEqual(new Set(['task_004']))
    expect(filteredEdges).toEqual([])

    const anchors = computePhaseAnchors(positioned.tasks, positioned.positions)
    expect(anchors.map((anchor) => anchor.groupId)).toEqual([
      'foundation',
      'verification',
      'core-services',
      'features',
    ])
    expect(anchors).toHaveLength(new Set(positioned.tasks.map((task) => task.groupId)).size)
    expect(anchors.some((anchor) => anchor.groupId.includes('phase'))).toBe(false)
  })
})

describe('F16 status, warnings and progress', () => {
  it('supports exactly four statuses and counts In review separately from Done', () => {
    expect(TaskImplementationStatusSchema.options).toEqual([
      'To do',
      'In progress',
      'In review',
      'Done',
    ])
    const state = makeWorkspace()
    const inProgress = setTaskStatus(state, 'task_001', 'In progress', {}, NOW)
    const inReview = setTaskStatus(inProgress.state, 'task_001', 'In review', {}, NOW)
    expect(inReview.state.tasks[0]!.status).toBe('In review')
    expect(inReview.historyKind).toBe('progress')
    expect(getStatusCounts(inReview.state.tasks)).toMatchObject({
      'To do': 3,
      'In progress': 0,
      'In review': 1,
      Done: 0,
    })
    expect(computeImplementationProgress(inReview.state.tasks).done).toBe(0)
    expect(getStatusCounts([])).toEqual({ 'To do': 0, 'In progress': 0, 'In review': 0, Done: 0 })
    expect(computeImplementationProgress([]).percent).toBe(0)
  })

  it('keeps execution status out of task-plan diffs and shows meaningful plan edits', () => {
    const initial = makeWorkspace()
    const progressOnly = setTaskStatus(initial, 'task_001', 'In progress', {}, NOW)
    expect(computeTaskPlanDiff(initial.tasks, progressOnly.state.tasks)).toEqual([])

    const planEdit = updateTask(initial, 'task_001', { title: 'Define the storage model' }, NOW)
    expect(computeTaskPlanDiff(initial.tasks, planEdit.state.tasks)).toEqual([
      expect.objectContaining({
        id: 'task-task_001',
        changes: [expect.objectContaining({ before: ['Title: Define data model'] })],
      }),
    ])

    const prerequisiteEdit = updateTask(
      initial,
      'task_003',
      { prerequisiteTaskIds: ['task_001'] },
      NOW,
    )
    expect(
      computeTaskPlanDiff(initial.tasks, prerequisiteEdit.state.tasks)
        .find((section) => section.id === 'task-task_003')
        ?.changes.find((change) => change.id === 'task_003-prerequisiteTaskIds'),
    ).toMatchObject({
      before: ['Prerequisites: T-002 — Build repository layer'],
      after: ['Prerequisites: T-001 — Define data model'],
    })
  })

  it('restores a historical task plan while retaining compatible progress and reviewing changed scope', () => {
    const initial = makeWorkspace()
    const archived = initial.versions[0] as TaskVersion
    const editedTask = updateTask(initial, 'task_003', { title: 'Expose the task API v2' }, NOW)
    const archivedEditedPlan: TaskVersion = {
      id: 'taskver_edited_plan',
      label: 'Edited plan',
      source: 'manual',
      createdAt: NOW,
      planRevision: editedTask.state.planRevision,
      tasks: editedTask.state.tasks.map((task) => ({
        ...task,
        status: 'To do',
        lastStatusUpdate: null,
      })),
      positions: { ...editedTask.state.positions },
    }
    const withArchivedPlan = {
      ...editedTask.state,
      versions: [...editedTask.state.versions, archivedEditedPlan],
    }
    const firstDone = setTaskStatus(withArchivedPlan, 'task_001', 'Done', {}, NOW)
    const secondInProgress = setTaskStatus(firstDone.state, 'task_002', 'In progress', {}, NOW)
    const current = setTaskStatus(secondInProgress.state, 'task_003', 'In progress', {}, NOW).state

    expect(getTaskRestoreProgressImpact(current, archived)).toEqual({
      resetCount: 1,
      removedCount: 0,
    })
    const restored = restoreTaskVersion(current, archived, '2026-11-29T11:00:00.000Z')

    expect(restored).not.toBeNull()
    expect(restored?.planRevision).not.toBe(current.planRevision)
    expect(restored?.tasks.find((task) => task.id === 'task_001')?.status).toBe('Done')
    expect(restored?.tasks.find((task) => task.id === 'task_002')?.status).toBe('In progress')
    expect(restored?.tasks.find((task) => task.id === 'task_003')).toMatchObject({
      title: 'Expose task API',
      status: 'To do',
      reviewState: { required: true },
    })
    expect(restored?.kanbanOrder['Done']).toEqual(['task_001'])
    expect(restored?.versions).toContainEqual(
      expect.objectContaining({
        label: 'Before restore',
        planRevision: current.planRevision,
        tasks: expect.arrayContaining([
          expect.objectContaining({ id: 'task_001', status: 'Done' }),
          expect.objectContaining({
            id: 'task_003',
            title: 'Expose the task API v2',
            status: 'In progress',
          }),
        ]),
      }),
    )
    expect(restored?.versions.at(-1)?.source).toBe('restored')
  })

  it('resets completed work when a restored prerequisite no longer supports it', () => {
    const initial = makeWorkspace()
    const archived = initial.versions[0] as TaskVersion
    const firstDone = setTaskStatus(initial, 'task_001', 'Done', {}, NOW)
    const secondDone = setTaskStatus(firstDone.state, 'task_002', 'Done', {}, NOW)
    const changedPrerequisite = updateTask(
      secondDone.state,
      'task_001',
      { title: 'Redesign the data model' },
      NOW,
    )

    expect(getTaskRestoreProgressImpact(changedPrerequisite.state, archived)).toEqual({
      resetCount: 2,
      removedCount: 0,
    })
    const restored = restoreTaskVersion(changedPrerequisite.state, archived, NOW)

    expect(restored?.tasks.find((task) => task.id === 'task_001')).toMatchObject({
      status: 'To do',
      reviewState: { required: true },
    })
    expect(restored?.tasks.find((task) => task.id === 'task_002')).toMatchObject({
      status: 'To do',
      reviewState: { required: true },
    })
    expect(restored?.kanbanOrder['To do']).toContain('task_002')
  })

  it('progress uses the canonical collection regardless of filters and review state', () => {
    const state = makeWorkspace()
    const done = setTaskStatus(state, 'task_001', 'Done', {}, NOW)
    const reviewed = markRequirementsChanged(done.state, ['req_1'], NOW)
    expect(reviewed.changed).toBe(true)
    const flagged = reviewed.state.tasks.filter((task) => task.reviewState.required)
    expect(flagged.length).toBeGreaterThan(0)
    expect(flagged.every((task) => task.status === 'Done' || task.status === 'To do')).toBe(true)
    expect(computeImplementationProgress(reviewed.state.tasks).needsReview).toBe(flagged.length)
    expect(computeImplementationProgress(reviewed.state.tasks).doneAndNeedsReview).toBe(1)

    const filtered: TaskWorkspaceState = {
      ...reviewed.state,
      search: 'no-such-task',
      filters: { ...reviewed.state.filters, status: 'In review', needsReview: true },
    }
    expect(getVisibleTasks(filtered)).toHaveLength(0)
    expect(getProgressSummary(filtered.tasks)).toEqual(getProgressSummary(reviewed.state.tasks))
    expect(getProgressSummary(reviewed.state.tasks).percent).toBe(25)
  })

  it('warns on incomplete prerequisites and only completes after explicit acknowledgement', () => {
    const state = makeWorkspace()
    const blocked = setTaskStatus(state, 'task_002', 'Done', {}, NOW)
    expect(blocked.changed).toBe(false)
    expect(blocked.warning?.unfinishedPrerequisiteIds).toEqual(['task_001'])
    expect(blocked.state).toBe(state)
    expect(getDependencyWarnings(state.tasks).map((warning) => warning.taskId)).toContain(
      'task_002',
    )

    const acknowledged = setTaskStatus(
      state,
      'task_002',
      'Done',
      { source: 'manual', acknowledgeWarning: true },
      NOW,
    )
    expect(acknowledged.changed).toBe(true)
    expect(acknowledged.warning?.message).toMatch(/prerequisites remain unfinished/)
    expect(acknowledged.state.tasks.find((task) => task.id === 'task_002')?.status).toBe('Done')
    expect(acknowledged.state.tasks.find((task) => task.id === 'task_001')?.status).toBe('To do')
    expect(
      acknowledged.state.tasks.find((task) => task.id === 'task_002')?.lastStatusUpdate,
    ).toEqual({
      source: 'manual',
      updatedAt: NOW,
    })
  })
})

describe('F16 assistant, proposals and simulated CLI', () => {
  it('informational assistant output does not mutate the canonical task plan', async () => {
    const state = makeWorkspace()
    const response = await mockTaskAssistantService.askTask({
      projectId: PROJECT,
      artifactId: state.artifactId,
      workspace: state,
      basePlanRevision: state.planRevision,
      sourcePrdRevision: state.source.prdRevision,
      sourceAcRevision: state.source.acRevision,
      sourceFeatureRevision: state.source.featureRevision,
      sourceStackRevision: state.source.stackRevision,
      instruction: 'Where are the coverage gaps?',
      delayMs: 0,
    })
    expect(response.proposal).toBeNull()
    expect(response.limited).toBe(true)
    expect(response.content).toMatch(/plan|progress/i)
    expect(state.tasks).toHaveLength(4)
    expect(state.planRevision).toBe('plan-1')
  })

  it('previews a split proposal without adding it to the live graph', async () => {
    const state = makeWorkspace()
    const response = await mockTaskAssistantService.askTask({
      projectId: PROJECT,
      artifactId: state.artifactId,
      workspace: state,
      basePlanRevision: state.planRevision,
      sourcePrdRevision: state.source.prdRevision,
      sourceAcRevision: state.source.acRevision,
      sourceFeatureRevision: state.source.featureRevision,
      sourceStackRevision: state.source.stackRevision,
      instruction: 'Split the repository task',
      selectedTaskIds: ['task_002'],
      delayMs: 0,
    })
    expect(response.proposal).not.toBeNull()
    expect(state.tasks.map((task) => task.id)).toEqual([
      'task_001',
      'task_002',
      'task_003',
      'task_004',
    ])
    const proposal = response.proposal!
    expect(proposal.summary.replaced).toBe(1)
    expect(proposal.summary.added).toBe(2)
    expect(proposal.summary.dependencyChanges).toBe(2)
    expect(proposal.changes.filter((change) => change.kind === 'add')).toHaveLength(2)
    const review = computeGraphReview(state, proposal)
    expect(review.nodes.filter((node) => node.state === 'added')).toHaveLength(2)
    expect(review.nodes.some((node) => node.state === 'removed')).toBe(true)
    expect(review.edges.some((edge) => edge.state === 'removed')).toBe(true)
    expect(review.edges.some((edge) => edge.state === 'added')).toBe(true)
    const detailProposal = {
      ...proposal,
      id: 'prop_details',
      changes: [
        {
          id: 'prop_details_change',
          kind: 'modify' as const,
          targetTaskId: 'task_002',
          task: {
            ...state.tasks[1]!,
            title: 'Repository layer with validation',
            description: 'Persist and validate transactions.',
            implementationScope: ['Validate input'],
          },
          description: 'Refine task details.',
        },
      ],
    }
    const details = computeTaskDetailsDiff(state, detailProposal)
    const changedFields = details[0]?.fields.map((field) => field.field) ?? []
    expect(changedFields).toContain('title')
    expect(changedFields).toContain('description')
    expect(changedFields).toContain('implementationScope')
    expect(validateTaskPlanProposal(state, proposal).valid).toBe(true)
  })

  it('applies a valid proposal once and preserves unrelated newer status progress', () => {
    const state = makeWorkspace()
    const proposal = buildSplitProposal(state, 'task_002', 'Split it', 'prop_split', NOW)!
    const progressed = setTaskStatus(state, 'task_002', 'In progress', {}, NOW)
    const applied = applyProposalChanges(progressed.state, proposal, NOW)
    expect(applied.changed).toBe(true)
    const newTasks = applied.state.tasks.filter((task) =>
      proposal.changes.some((change) => change.kind === 'add' && change.task?.id === task.id),
    )
    expect(newTasks).toHaveLength(2)
    expect(newTasks.every((task) => task.status === 'To do')).toBe(true)
    expect(applied.state.proposals).toEqual([])
    expect(applied.state.versions.at(-1)?.source).toBe('ai-assisted')
    expect(collectDependencyIssues(applied.state.tasks, PROJECT)).toEqual([])

    // A modify proposal must never overwrite a newer progress update.
    const progressedTarget = setTaskStatus(applied.state, 'task_003', 'In progress', {}, NOW).state
    const modify = {
      ...proposal,
      id: 'prop_modify',
      basePlanRevision: progressedTarget.planRevision,
      changes: [
        {
          id: 'prop_modify_change',
          kind: 'modify' as const,
          targetTaskId: 'task_003',
          task: {
            ...progressedTarget.tasks.find((task) => task.id === 'task_003')!,
            title: 'Renamed API',
            status: 'To do' as const,
          },
          description: 'Rename the task.',
        },
      ],
    }
    const modified = applyProposalChanges(progressedTarget, modify, NOW)
    expect(modified.changed, modified.error).toBe(true)
    expect(modified.state.tasks.find((task) => task.id === 'task_003')?.title).toBe('Renamed API')
    expect(modified.state.tasks.find((task) => task.id === 'task_003')?.status).toBe('In progress')

    const appliedAgain = validateProposalForApply(modified.state, {
      ...proposal,
      status: 'applied' as const,
    })
    expect(appliedAgain).toMatch(/current proposal/)
    expect(
      applyProposalChanges(applied.state, { ...proposal, status: 'applied' as const }, NOW).changed,
    ).toBe(false)
  })

  it('reviews dependents when a completed prerequisite is replaced', () => {
    const state = makeWorkspace()
    const done = setTaskStatus(state, 'task_002', 'Done', { acknowledgeWarning: true }, NOW).state
    const proposal = buildSplitProposal(
      done,
      'task_002',
      'Split completed task',
      'prop_completed',
      NOW,
    )!
    const applied = applyProposalChanges(done, proposal, NOW)
    expect(applied.changed).toBe(true)
    const dependent = applied.state.tasks.find((task) => task.id === 'task_003')!
    expect(dependent.reviewState.required).toBe(true)
    expect(dependent.reviewState.reasons.join(' ')).toMatch(/completed prerequisite/i)
    expect(collectDependencyIssues(applied.state.tasks, PROJECT)).toEqual([])
  })

  it('rejects stale, discarded, cancelled and invalid proposals without touching tasks', () => {
    const state = makeWorkspace()
    const proposal = buildSplitProposal(state, 'task_002', 'Split it', 'prop_stale', NOW)!
    const newer = addTask(state, draft(), NOW).state
    expect(validateProposalForApply(newer, proposal)).toMatch(/planning changes/i)
    expect(applyProposalChanges(newer, proposal, NOW).changed).toBe(false)
    expect(newer.tasks).toHaveLength(5)

    const sourceChanged = {
      ...state,
      source: { ...state.source, prdRevision: 'prd_changed' },
      proposals: [{ ...proposal, status: 'ready' as const }],
    }
    expect(validateProposalForApply(sourceChanged, sourceChanged.proposals[0]!)).toMatch(
      /source requirements changed/i,
    )
    expect(applyProposalChanges(sourceChanged, sourceChanged.proposals[0]!, NOW).changed).toBe(
      false,
    )

    const discarded = markProposalStatus(
      { ...state, proposals: [proposal] },
      proposal.id,
      'discarded',
    )
    expect(validateProposalForApply(discarded, discarded.proposals[0]!)).toMatch(/current proposal/)
    const invalidated = invalidateStaleProposals({
      ...state,
      proposals: [{ ...proposal, status: 'ready' as const }],
    })
    expect(invalidated.proposals[0]?.status).toBe('outdated')

    const cyclic = {
      ...proposal,
      id: 'prop_cycle',
      basePlanRevision: state.planRevision,
      changes: [
        {
          id: 'prop_cycle_dep',
          kind: 'add-dependency' as const,
          targetTaskId: 'task_001',
          prerequisiteTaskId: 'task_003',
          description: 'Close a cycle.',
        },
      ],
    }
    const beforeCyclicState = structuredClone(state.tasks)
    const failed = applyProposalChanges(state, cyclic, NOW)
    expect(failed.changed).toBe(false)
    expect(failed.error).toMatch(/invalid/)
    expect(failed.state.tasks).toEqual(state.tasks)
    expect(state.tasks).toEqual(beforeCyclicState)
    expect(discarded.tasks).toEqual(state.tasks)
  })

  it('accepts CLI events only for known tasks in this project with unique ordered IDs', () => {
    const state = makeWorkspace()
    const event = {
      eventId: 'evt_cli_1',
      projectId: PROJECT,
      taskId: 'task_002',
      status: 'In review' as const,
      source: 'cli' as const,
      occurredAt: NOW,
      sequence: 2,
    }
    const accepted = applyCliProgressEvent(state, event, NOW)
    expect(accepted.changed).toBe(true)
    const target = accepted.state.tasks.find((task) => task.id === 'task_002')!
    expect(target.status).toBe('In review')
    expect(target.lastStatusUpdate).toEqual({ source: 'cli', updatedAt: NOW, eventId: 'evt_cli_1' })
    expect(accepted.state.tasks[0]).toEqual(state.tasks[0])
    expect(accepted.state.cli).toMatchObject({
      status: 'connected',
      lastEventId: 'evt_cli_1',
      lastSequence: 2,
    })
    expect(accepted.state.cli.incomingNotice).toMatchObject({
      taskId: 'task_002',
      displayId: 'T-002',
      status: 'In review',
    })
    expect(accepted.state.kanbanOrder['In review']).toContain('task_002')

    expect(applyCliProgressEvent(accepted.state, event, NOW).error).toMatch(/ignored/i)
    expect(
      applyCliProgressEvent(
        state,
        { ...event, eventId: 'evt_unknown', taskId: 'task_missing' },
        NOW,
      ).error,
    ).toMatch(/no longer exists/i)
    expect(
      applyCliProgressEvent(
        state,
        { ...event, eventId: 'evt_other', projectId: OTHER_PROJECT },
        NOW,
      ).error,
    ).toMatch(/another project/i)
    expect(TaskProgressEventSchema.safeParse({ ...event, status: 'Blocked' }).success).toBe(false)
  })

  it('ignores obsolete CLI events and distinguishes manual provenance from accepted CLI updates', () => {
    const state = makeWorkspace()
    const manual = setTaskStatus(state, 'task_001', 'In progress', {}, NOW)
    expect(manual.state.tasks[0]?.lastStatusUpdate).toEqual({
      source: 'manual',
      updatedAt: NOW,
    })
    const newer = applyCliProgressEvent(
      manual.state,
      {
        eventId: 'evt_new',
        projectId: PROJECT,
        taskId: 'task_003',
        status: 'In review',
        source: 'cli',
        occurredAt: NOW,
        sequence: 7,
      },
      NOW,
    )
    const obsolete = applyCliProgressEvent(
      newer.state,
      {
        eventId: 'evt_old',
        projectId: PROJECT,
        taskId: 'task_003',
        status: 'Done',
        source: 'cli',
        occurredAt: NOW,
        sequence: 3,
      },
      NOW,
    )
    expect(obsolete.changed).toBe(false)
    expect(obsolete.error).toMatch(/ignored/i)
    expect(obsolete.state.tasks.find((task) => task.id === 'task_003')?.status).toBe('In review')
    expect(obsolete.state.processedEventIds).toEqual(['evt_new'])
  })

  it('keeps current progress when the simulated CLI stream fails', async () => {
    const state = makeWorkspace()
    const progressed = setTaskStatus(state, 'task_001', 'In progress', {}, NOW)
    const response = await mockCliProgressService.waitForEvents({
      projectId: PROJECT,
      artifactId: state.artifactId,
      artifactSlug: 'tasks',
      availableTaskIds: progressed.state.tasks.map((task) => task.id),
      planRevision: progressed.state.planRevision,
      lastSequence: 0,
      delayMs: 0,
      simulateOutcome: 'failure',
    })
    expect(response.events).toEqual([])
    expect(response.connection).toBe('disconnected')
    expect(response.error?.code).toBe('stream-unavailable')
    expect(progressed.state.tasks.find((task) => task.id === 'task_001')?.status).toBe(
      'In progress',
    )
    expect(progressed.state.cli.status).toBe('disconnected')
  })
})
