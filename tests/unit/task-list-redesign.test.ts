import { describe, expect, it } from 'vitest'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  buildTaskListGroups,
  getTaskOwnerTitle,
  getTaskSelectionState,
  resolveTaskOwner,
} from '@/features/tasks/domain/task-list-groups'
import {
  getActivePhaseId,
  getTaskPhases,
  getTaskPriorityLabel,
  getTaskStatusLabel,
  getTasksByPhase,
} from '@/features/tasks/domain/task-selectors'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import { ImplementationTaskSchema, type ImplementationTask } from '@/schemas/task'

function makeTask(
  overrides: Partial<ImplementationTask> & { id: string },
): ImplementationTask {
  return ImplementationTaskSchema.parse({
    displayId: `T-${overrides.id}`,
    title: `Task ${overrides.id}`,
    description: '',
    groupId: 'features',
    featureIds: [],
    sourceRequirementIds: [],
    sourceCriterionIds: [],
    prerequisiteTaskIds: [],
    order: 1,
    reviewState: { required: false, reasons: [] },
    projectId: 'proj_list',
    ...overrides,
  })
}

const hierarchy: FeatureHierarchyNode[] = [
  {
    id: 'proj',
    kind: 'project',
    parentId: null,
    title: 'Pulseboard',
    description: '',
    priority: null,
    order: 0,
  },
  {
    id: 'mod_platform',
    kind: 'module',
    parentId: 'proj',
    title: 'Platform',
    description: '',
    priority: null,
    order: 1,
  },
  {
    id: 'feat_auth',
    kind: 'feature',
    parentId: 'mod_platform',
    title: 'Authentication',
    description: '',
    priority: null,
    order: 2,
  },
  {
    id: 'sub_mfa',
    kind: 'subfeature',
    parentId: 'feat_auth',
    title: 'MFA enrollment',
    description: '',
    priority: null,
    order: 3,
  },
  {
    id: 'feat_billing',
    kind: 'feature',
    parentId: 'mod_platform',
    title: 'Billing',
    description: '',
    priority: null,
    order: 4,
  },
]

describe('feature-grouped task list derivation (R38.19)', () => {
  it('groups by primary feature owner, rolls subfeatures up, and keeps every task once', () => {
    const tasks = [
      makeTask({ id: 'project_task', featureIds: [], status: 'Done' }),
      makeTask({ id: 'auth_task', featureIds: ['feat_auth'] }),
      makeTask({ id: 'mfa_task', featureIds: ['feat_auth'], subfeatureIds: ['sub_mfa'] }),
      makeTask({ id: 'module_task', featureIds: ['mod_platform'], status: 'Done' }),
      makeTask({ id: 'billing_task', featureIds: ['feat_billing'] }),
      makeTask({ id: 'stale_task', featureIds: ['feat_missing'] }),
    ]

    const groups = buildTaskListGroups(tasks, hierarchy)

    expect(groups.map((group) => group.title)).toEqual([
      'Pulseboard',
      'Platform',
      'Authentication',
      'Billing',
    ])
    const groupedIds = groups.flatMap((group) => group.tasks.map((task) => task.id))
    expect(groupedIds.sort()).toEqual(tasks.map((task) => task.id).sort())
    expect(new Set(groupedIds).size).toBe(tasks.length)

    const byTitle = new Map(groups.map((group) => [group.title, group]))
    // Subfeature-owned task appears once, under the parent feature.
    expect(byTitle.get('Authentication')?.tasks.map((task) => task.id)).toEqual([
      'auth_task',
      'mfa_task',
    ])
    expect(byTitle.get('Authentication')).toMatchObject({ doneCount: 0, totalCount: 2 })
    expect(byTitle.get('Platform')?.tasks.map((task) => task.id)).toEqual(['module_task'])
    // Project-level and unknown-owner tasks share the project group.
    expect(byTitle.get('Pulseboard')?.tasks.map((task) => task.id)).toEqual([
      'project_task',
      'stale_task',
    ])
    expect(byTitle.get('Pulseboard')).toMatchObject({ doneCount: 1, totalCount: 2 })
  })

  it('resolves compact card owner and detailed ownership path from canonical metadata', () => {
    const subfeatureTask = makeTask({
      id: 'mfa_card',
      featureIds: ['feat_auth'],
      subfeatureIds: ['sub_mfa'],
    })
    expect(resolveTaskOwner(subfeatureTask, hierarchy)).toEqual({
      ownerId: 'feat_auth',
      ownerTitle: 'Authentication',
      featureTitle: 'Authentication',
      subfeatureTitle: 'MFA enrollment',
      isProjectLevel: false,
    })
    // Compact Kanban cards roll subfeatures up to the parent feature (R38.20 §18).
    expect(getTaskOwnerTitle(subfeatureTask, hierarchy)).toBe('Authentication')

    const moduleTask = makeTask({ id: 'module_card', featureIds: ['mod_platform'] })
    expect(resolveTaskOwner(moduleTask, hierarchy)).toMatchObject({
      ownerTitle: 'Platform',
      featureTitle: null,
      subfeatureTitle: null,
      isProjectLevel: false,
    })

    const projectTask = makeTask({ id: 'project_card', featureIds: [] })
    expect(resolveTaskOwner(projectTask, hierarchy)).toMatchObject({
      ownerTitle: 'Pulseboard',
      isProjectLevel: true,
    })
    expect(getTaskOwnerTitle(projectTask, [])).toBe('Project foundation')
  })

  it('counts only the phase-scoped tasks handed to the grouper', () => {
    const tasks = [
      makeTask({ id: 'a', featureIds: ['feat_auth'], phaseId: 'phase-1', status: 'Done' }),
      makeTask({ id: 'b', featureIds: ['feat_auth'], phaseId: 'phase-2' }),
      makeTask({ id: 'c', featureIds: ['feat_auth'], phaseId: 'phase-1' }),
    ]
    const phases = [
      { id: 'phase-1', order: 1, title: 'Foundation' },
      { id: 'phase-2', order: 2, title: 'Features' },
    ]

    const scoped = getTasksByPhase(tasks, phases, 'phase-1')
    const groups = buildTaskListGroups(scoped, hierarchy)

    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ title: 'Authentication', doneCount: 1, totalCount: 2 })
  })

  it('derives legacy phases from groups and scopes by them', () => {
    const tasks = [
      makeTask({ id: 'found', groupId: 'foundation' }),
      makeTask({ id: 'feat', groupId: 'features' }),
    ]
    const phases = getTaskPhases({ phases: undefined, tasks })

    expect(phases.map((phase) => phase.id)).toEqual(['phase-foundation', 'phase-features'])
    expect(getTasksByPhase(tasks, phases, 'phase-features').map((task) => task.id)).toEqual([
      'feat',
    ])
    expect(getTasksByPhase(tasks, phases, null)).toHaveLength(2)
    expect(getActivePhaseId(phases, 'phase-missing')).toBeNull()
    expect(getActivePhaseId(phases, 'phase-foundation')).toBe('phase-foundation')
  })

  it('reports checkbox tri-state against a task id scope', () => {
    expect(getTaskSelectionState([], ['a', 'b'])).toBe('none')
    expect(getTaskSelectionState(['a'], ['a', 'b'])).toBe('some')
    expect(getTaskSelectionState(['b', 'a'], ['a', 'b'])).toBe('all')
    expect(getTaskSelectionState(['a'], [])).toBe('none')
  })

  it('maps canonical statuses and priorities to display labels', () => {
    expect(getTaskStatusLabel('To do')).toBe('Not started')
    expect(getTaskStatusLabel('In progress')).toBe('In progress')
    expect(getTaskStatusLabel('In review')).toBe('In review')
    expect(getTaskStatusLabel('Done')).toBe('Done')
    expect(getTaskPriorityLabel('high')).toBe('Critical')
    expect(getTaskPriorityLabel('medium')).toBe('Important')
    expect(getTaskPriorityLabel('low')).toBe('Supporting')
  })

  it('keeps phase and selection as presentation state reset with the store', () => {
    const store = useTaskWorkspaceStore.getState()
    store.setPhaseId('phase-features')
    store.toggleTaskSelected('task_a')
    store.setTasksSelected(['task_b', 'task_c'], true)
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual([
      'task_a',
      'task_b',
      'task_c',
    ])
    store.toggleTaskSelected('task_a')
    store.setTasksSelected(['task_b'], false)
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual(['task_c'])

    store.resetTaskStore()
    expect(useTaskWorkspaceStore.getState().phaseId).toBeNull()
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual([])
  })
})
