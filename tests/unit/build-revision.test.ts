import { describe, expect, it } from 'vitest'
import { validateAndBuildBuildPlan } from '@/features/tasks/domain/generation/build-plan'
import { composeBuildRevision } from '@/features/tasks/domain/generation/build-revision'
import type {
  BuildModelRevision,
  BuildModelTask,
} from '@/features/tasks/domain/generation/model-plan'
import {
  applyProposalChanges,
  initializeTaskWorkspace,
} from '@/features/tasks/domain/task-commands'
import type { TaskPlanChange, TaskWorkspaceState } from '@/schemas/task'

// An assistant revision names only what changes, so a plan of any size can be
// edited and work that was not mentioned can never be removed.

const NOW = '2026-12-31T00:00:00.000Z'
const LATER = '2027-01-01T00:00:00.000Z'

const source = {
  projectId: 'proj_revision',
  featureNodes: [
    { id: 'proj_revision', kind: 'project' as const, parentId: null, title: 'Garden' },
    { id: 'mod_1', kind: 'module' as const, parentId: 'proj_revision', title: 'Plots' },
    { id: 'feat_1', kind: 'feature' as const, parentId: 'mod_1', title: 'Plot management' },
  ],
  requirements: [{ id: 'req_1', text: 'Plot requirements' }],
  criteria: [],
  designScreens: [],
}

function modelTask(overrides: Partial<BuildModelTask> & { key: string }): BuildModelTask {
  return {
    phaseKey: 'foundation',
    title: `Task ${overrides.key}`,
    objective: `Deliver the work of ${overrides.key}.`,
    implementationScope: ['Implement it.'],
    verificationRequirements: ['Verify it.'],
    featureIds: [],
    subfeatureIds: [],
    requirementIds: [],
    criterionIds: [],
    designScreenIds: [],
    dependsOn: [],
    ...overrides,
  }
}

function workspace(): TaskWorkspaceState {
  const built = validateAndBuildBuildPlan(
    {
      summary: 'Plan',
      phases: [
        { key: 'foundation', title: 'Foundation' },
        { key: 'plots', title: 'Plots' },
      ],
      tasks: [
        modelTask({ key: 'setup' }),
        modelTask({
          key: 'form',
          phaseKey: 'plots',
          featureIds: ['feat_1'],
          dependsOn: ['setup'],
        }),
      ],
    },
    source,
    NOW,
  )
  if (!built.ok) throw new Error(built.errors.join(' '))
  const empty = initializeTaskWorkspace(
    source.projectId,
    {
      operationId: 'op',
      projectId: source.projectId,
      sourcePrdRevision: 'spec',
      sourceAcRevision: 'ac',
      sourceFeatureRevision: 'features',
      sourceStackRevision: 'stack',
      tasks: [],
      generatedAt: NOW,
    },
    NOW,
  )
  return {
    ...empty,
    phases: built.plan.phases,
    tasks: built.plan.tasks.map((task, index) =>
      index === 0 ? { ...task, status: 'Done' as const } : task,
    ),
    nextDisplayNumber: built.plan.nextDisplayNumber,
  }
}

function revise(revision: Partial<BuildModelRevision>, state = workspace()) {
  return composeBuildRevision({
    workspace: state,
    revision: { tasks: [], removeTaskIds: [], ...revision },
    source,
    operationId: 'op_revision',
    nowIso: LATER,
  })
}

function changesOf(result: ReturnType<typeof composeBuildRevision>): TaskPlanChange[] {
  if (!result.ok) throw new Error(result.errors.join(' '))
  return result.changes
}

function applied(state: TaskWorkspaceState, changes: TaskPlanChange[]): TaskWorkspaceState {
  const result = applyProposalChanges(
    state,
    {
      id: 'prop',
      projectId: state.projectId,
      target: 'tasks',
      artifactId: state.artifactId,
      basePlanRevision: state.planRevision,
      sourceRevisionFingerprint: `${state.source.prdRevision}|${state.source.acRevision}|${state.source.featureRevision}|${state.source.stackRevision}`,
      instruction: 'Revise',
      changes,
      summary: { added: 0, modified: 0, removed: 0, replaced: 0, dependencyChanges: 0 },
      status: 'ready',
      createdAt: LATER,
    },
    LATER,
  )
  if (!result.changed) throw new Error(result.error)
  return result.state
}

describe('assistant Build revision', () => {
  it('adds a task without touching the ones it does not mention', () => {
    const state = workspace()
    const [setup] = state.tasks
    const changes = changesOf(
      revise(
        {
          tasks: [
            modelTask({
              key: 'errors',
              phaseKey: state.tasks[1]!.phaseId!,
              title: 'Explain failures in plain words',
              dependsOn: [setup!.id],
            }),
          ],
        },
        state,
      ),
    )

    expect(changes.map((change) => change.kind)).toEqual(['add'])
    const next = applied(state, changes)
    expect(next.tasks.slice(0, 2)).toEqual(state.tasks)
    expect(next.tasks[2]).toMatchObject({
      displayId: 'T-003',
      title: 'Explain failures in plain words',
      phaseId: state.tasks[1]!.phaseId,
      prerequisiteTaskIds: [setup!.id],
      status: 'To do',
    })
  })

  it('changes a task in place and keeps its number and progress', () => {
    const state = workspace()
    const setup = state.tasks[0]!
    const changes = changesOf(
      revise(
        {
          tasks: [modelTask({ key: setup.id, phaseKey: setup.phaseId!, title: 'Set up the app' })],
        },
        state,
      ),
    )

    expect(changes.map((change) => [change.kind, change.targetTaskId])).toEqual([
      ['modify', setup.id],
    ])
    expect(applied(state, changes).tasks[0]).toMatchObject({
      displayId: setup.displayId,
      title: 'Set up the app',
      status: 'Done',
    })
  })

  it('removes only the listed task and releases whatever depended on it', () => {
    const state = workspace()
    const [setup, form] = state.tasks
    const changes = changesOf(revise({ removeTaskIds: [setup!.id] }, state))
    const next = applied(state, changes)

    expect(next.tasks.map((task) => task.id)).toEqual([form!.id])
    expect(next.tasks[0]?.prerequisiteTaskIds).toEqual([])
  })

  it('proposes nothing when nothing was changed', () => {
    expect(changesOf(revise({}))).toEqual([])
  })

  it.each([
    ['an unknown phase', { tasks: [modelTask({ key: 'x', phaseKey: 'phase-9' })] }],
    ['an unknown task to remove', { removeTaskIds: ['task_999'] }],
    [
      'an unknown dependency',
      { tasks: [modelTask({ key: 'x', phaseKey: 'phase-1', dependsOn: ['task_999'] })] },
    ],
  ])('rejects %s', (_name, revision) => {
    expect(revise(revision).ok).toBe(false)
  })
})
