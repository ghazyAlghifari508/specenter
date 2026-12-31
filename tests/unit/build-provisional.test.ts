import { describe, expect, it } from 'vitest'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeHierarchyLayoutPositions } from '@/features/feature-canvas/layout/elk-layout'
import {
  buildTaskHierarchyEdges,
  buildTaskHierarchyGraph,
} from '@/features/tasks/canvas/task-hierarchy-graph'
import { setTaskStatus } from '@/features/tasks/domain/task-commands'
import {
  applyBuildDraftChanges,
  composeDraftTaskWorkspace,
  EMPTY_BUILD_DRAFT_CHANGES,
  recordBuildDraftChanges,
} from '@/features/tasks/domain/generation/draft-workspace'
import {
  allocateFeatureTaskLimits,
  findMisplacedBuildTasks,
  planFeatureTasks,
} from '@/features/tasks/domain/generation/feature-tasks'
import {
  BUILD_PROGRESS_LIMITS,
  boundBuildProvisional,
  createQueuedBuildPlan,
  queueBuildUnits,
  reconcileBuildProvisional,
  resolveBuildScope,
  settleBuildUnits,
  type BuildProvisionalDocument,
} from '@/features/tasks/domain/generation/provisional-plan'
import { AcceptanceCriterionSchema } from '@/schemas/ac'
import { buildFeaturePromptContext } from '@/server/ai/build-generation'
import type { ImplementationTask } from '@/schemas/task'

const NOW = '2026-12-25T00:00:00.000Z'

function node(
  id: string,
  kind: FeatureHierarchyNode['kind'],
  parentId: string | null,
  title: string,
  order: number,
): FeatureHierarchyNode {
  return { id, kind, parentId, title, description: '', priority: null, order }
}

const nodes: FeatureHierarchyNode[] = [
  node('root', 'project', null, 'LedgerLeaf', 0),
  node('mod_tx', 'module', 'root', 'Transactions', 0),
  node('feat_add', 'feature', 'mod_tx', 'Record expense', 0),
  node('sub_form', 'subfeature', 'feat_add', 'Enter details', 0),
  node('sub_save', 'subfeature', 'feat_add', 'Save expense', 1),
  node('feat_list', 'feature', 'mod_tx', 'List expenses', 1),
  node('mod_reports', 'module', 'root', 'Reports', 1),
  node('feat_export', 'feature', 'mod_reports', 'Export report', 0),
  node('mod_empty', 'module', 'root', 'Later', 2),
]

const criterion = AcceptanceCriterionSchema.parse({
  id: 'AC-001',
  displayId: 'AC-001',
  projectId: 'proj_build',
  featureId: 'feat_add',
  moduleTitle: 'Transactions',
  sourceRequirementIds: ['sec_overview'],
  title: 'Record an expense',
  givenText: 'The ledger is open.',
  whenText: 'The user records an expense.',
  thenText: 'The expense is saved.',
  createdAt: NOW,
  updatedAt: NOW,
})

const source = {
  projectId: 'proj_build',
  featureNodes: nodes,
  requirements: [{ id: 'sec_overview', text: 'Overview' }],
  criteria: [criterion],
  designScreens: [],
}

const scope = resolveBuildScope(nodes)
const featureOf = (id: string) => scope.features.find((feature) => feature.id === id)!

function task(key: string, parentId: string, overrides: Record<string, unknown> = {}) {
  return {
    key,
    parentId,
    title: `Task ${key}`,
    objective: 'Deliver the described implementation outcome.',
    implementationScope: ['Implement the task scope'],
    verificationRequirements: ['Verify the task outcome'],
    requirementIds: [],
    criterionIds: [],
    designScreenIds: [],
    dependsOn: [],
    ...overrides,
  }
}

function plan(
  featureId: string,
  tasks: readonly unknown[],
  planned: readonly ImplementationTask[] = [],
  maxTasks = 8,
) {
  return planFeatureTasks({
    raw: { tasks },
    feature: featureOf(featureId),
    source,
    planned,
    maxTasks,
    generatedAt: NOW,
  })
}

function numbered(tasks: ReturnType<typeof plan>['tasks'], from = 1): ImplementationTask[] {
  return tasks.map((entry, index) => ({
    ...entry,
    displayId: `T-${String(from + index).padStart(3, '0')}`,
  }))
}

const addTasks = numbered(
  plan('feat_add', [task('form', 'sub_form'), task('save', 'sub_save', { dependsOn: ['form'] })])
    .tasks,
)

function draft(overrides: Partial<BuildProvisionalDocument> = {}): BuildProvisionalDocument {
  return {
    featureRevision: 'hier_1',
    units: [
      { featureId: 'feat_add', status: 'ready' },
      { featureId: 'feat_list', status: 'generating', attemptId: 'attempt_1' },
      { featureId: 'feat_export', status: 'queued' },
    ],
    phases: scope.phases,
    tasks: addTasks,
    updatedAt: NOW,
    ...overrides,
  }
}

describe('Build hierarchy from the confirmed Scope', () => {
  it('registers every feature under its area before any task exists', () => {
    const queued = createQueuedBuildPlan(nodes, 'hier_1')
    expect(queued?.units).toEqual([
      { featureId: 'feat_add', status: 'queued' },
      { featureId: 'feat_list', status: 'queued' },
      { featureId: 'feat_export', status: 'queued' },
    ])
    // An area without features holds no work and becomes no phase.
    expect(queued?.phases.map((phase) => phase.title)).toEqual(['Transactions', 'Reports'])
    expect(queued?.tasks).toEqual([])
  })

  it('never lets the task allowances exceed what one plan can hold', () => {
    const limits = allocateFeatureTaskLimits(scope.features)
    expect(limits?.get('feat_add')).toBeGreaterThan(limits?.get('feat_list') ?? 0)
    const many = Array.from({ length: BUILD_PROGRESS_LIMITS.maxTasks }, (_, index) => ({
      ...featureOf('feat_list'),
      id: `feat_${index}`,
    }))
    const total = [...allocateFeatureTaskLimits(many)!.values()].reduce((sum, max) => sum + max, 0)
    expect(total).toBeLessThanOrEqual(BUILD_PROGRESS_LIMITS.maxTasks)
    expect(allocateFeatureTaskLimits([...many, featureOf('feat_add')])).toBeNull()
  })
})

describe('tasks of one feature', () => {
  it('attaches tasks to the subfeature, or to a feature that has none', () => {
    const [form, save] = addTasks
    expect(form).toMatchObject({ featureIds: ['feat_add'], subfeatureIds: ['sub_form'] })
    expect(save?.prerequisiteTaskIds).toEqual([form?.id])
    const list = plan('feat_list', [task('table', 'feat_list')])
    expect(list).toMatchObject({ covered: true, issues: [] })
    expect(list.tasks[0]).toMatchObject({ featureIds: ['feat_list'], subfeatureIds: [] })
    expect(list.tasks[0]?.phaseId).toBe(scope.phases[0]?.id)
  })

  it('refuses every parent outside the feature and keeps the valid neighbours', () => {
    const result = plan('feat_add', [
      task('invented', 'sub_invented'),
      task('foreign', 'feat_list'),
      task('root', 'root'),
      task('area', 'mod_tx'),
      task('whole-feature', 'feat_add'),
      { key: 'no-parent', title: 'Task without a parent' },
      task('form', 'sub_form'),
    ])
    expect(result.rejected).toEqual([
      'unknown-parent',
      'foreign-parent',
      'wrong-parent-kind',
      'wrong-parent-kind',
      'wrong-parent-kind',
      'malformed',
    ])
    expect(result.tasks.map((entry) => entry.title)).toEqual(['Task form'])
    // A title that names the missing subfeature never stands in for its id.
    expect(result.covered).toBe(false)
    expect(result.issues.join(' ')).toContain('sub_save')
  })

  it('drops unknown references but keeps the task', () => {
    const result = plan(
      'feat_list',
      [
        task('table', 'feat_list', {
          criterionIds: ['AC-001', 'AC-999'],
          requirementIds: ['sec_invented'],
          dependsOn: ['task_of_another_project', addTasks[0]!.id],
        }),
      ],
      addTasks,
    )
    expect(result.issues).toEqual([])
    expect(result.droppedReferences).toBe(3)
    expect(result.tasks[0]).toMatchObject({
      sourceCriterionIds: ['AC-001'],
      sourceRequirementIds: [],
      prerequisiteTaskIds: [addTasks[0]!.id],
    })
  })

  it('never stores a dependency cycle', () => {
    const result = plan('feat_add', [
      task('form', 'sub_form', { dependsOn: ['save', 'form'] }),
      task('save', 'sub_save', { dependsOn: ['form'] }),
    ])
    expect(result.issues.join(' ')).toContain('cycle')
    const edges = result.tasks.flatMap((entry) => entry.prerequisiteTaskIds)
    expect(edges).toHaveLength(1)
  })

  it('adds only what a retried feature is missing', () => {
    const existing = addTasks.slice(0, 1)
    const result = plan('feat_add', [task('form', 'sub_form'), task('save', 'sub_save')], existing)
    expect(result.tasks.map((entry) => entry.id)).toEqual([addTasks[1]!.id])
    expect(result.tasks[0]!.order).toBeGreaterThan(existing[0]!.order)
    expect(result.covered).toBe(true)
  })

  it('finds tasks of a complete plan that have no valid parent', () => {
    const [form] = addTasks
    const orphan = { ...form!, id: 'orphan', featureIds: [], subfeatureIds: [] }
    const foreign = { ...form!, id: 'foreign', subfeatureIds: ['sub_of_other'] }
    const shared = { ...form!, id: 'shared', featureIds: ['feat_add', 'feat_list'] }
    expect(
      findMisplacedBuildTasks([...addTasks, orphan, foreign, shared], scope.features).map(
        (entry) => entry.id,
      ),
    ).toEqual(['orphan', 'foreign', 'shared'])
  })
})

describe('snapshots of a plan in progress', () => {
  it('ignores repeated and older snapshots and keeps unchanged entries', () => {
    const current = draft()
    expect(reconcileBuildProvisional(current, structuredClone(current))).toBe(current)
    expect(
      reconcileBuildProvisional(
        current,
        draft({ tasks: [], updatedAt: '2026-12-24T00:00:00.000Z' }),
      ),
    ).toBe(current)

    const list = numbered(plan('feat_list', [task('table', 'feat_list')]).tasks, 3)
    const next = reconcileBuildProvisional(
      current,
      structuredClone(draft({ tasks: [...addTasks, ...list], updatedAt: '2026-12-25T00:00:01Z' })),
    )
    expect(next.tasks).toHaveLength(3)
    expect(next.tasks[0]).toBe(current.tasks[0])
    expect(next.units).toBe(current.units)
  })

  it('stops waiting features when the operation ends and requeues only the requested one', () => {
    const settled = settleBuildUnits(draft())
    expect(settled.units.map((unit) => unit.status)).toEqual(['ready', 'cancelled', 'cancelled'])
    expect(settled.tasks).toBe(addTasks)
    expect(
      queueBuildUnits(settled, ['feat_add', 'feat_export']).units.map((unit) => unit.status),
    ).toEqual(['ready', 'cancelled', 'queued'])
  })

  it('refuses a snapshot that is too large instead of dropping tasks from it', () => {
    expect(boundBuildProvisional(draft())).toEqual(draft())
    const huge = {
      ...addTasks[0]!,
      description: 'x'.repeat(BUILD_PROGRESS_LIMITS.maxSerializedBytes),
    }
    expect(boundBuildProvisional(draft({ tasks: [huge] }))).toBeNull()
  })
})

describe('user changes on a plan in progress', () => {
  const compose = (
    document: BuildProvisionalDocument,
    previous: ReturnType<typeof composeDraftTaskWorkspace> | null = null,
    changes = EMPTY_BUILD_DRAFT_CHANGES,
  ) => composeDraftTaskWorkspace({ projectId: 'proj_build', document, changes, previous })

  it('keeps a completed task when later snapshots arrive and after a reload', () => {
    const first = compose(draft())
    const selected = { ...first, selectedTaskId: addTasks[0]!.id }
    const done = setTaskStatus(selected, addTasks[0]!.id, 'Done').state
    const list = numbered(plan('feat_list', [task('table', 'feat_list')]).tasks, 3)
    const later = draft({ tasks: [...addTasks, ...list], updatedAt: '2026-12-25T00:00:01Z' })

    const next = compose(later, done)
    expect(next.tasks.map((entry) => entry.status)).toEqual(['Done', 'To do', 'To do'])
    expect(next.tasks[0]).toBe(done.tasks[0])
    expect(next.selectedTaskId).toBe(addTasks[0]!.id)

    const changes = recordBuildDraftChanges(EMPTY_BUILD_DRAFT_CHANGES, next)
    const reloaded = compose(later, null, changes)
    expect(reloaded.tasks[0]?.status).toBe('Done')
    expect(reloaded.kanbanOrder.Done).toEqual([addTasks[0]!.id])
    expect(reloaded.selectedTaskId).toBe(addTasks[0]!.id)

    // The accepted plan starts without the changes and receives them once.
    const accepted = applyBuildDraftChanges(compose(later), changes)
    expect(accepted.tasks.map((entry) => entry.status)).toEqual(['Done', 'To do', 'To do'])
  })

  it('forgets a status that the user took back', () => {
    const done = setTaskStatus(compose(draft()), addTasks[0]!.id, 'Done').state
    const changes = recordBuildDraftChanges(EMPTY_BUILD_DRAFT_CHANGES, done)
    const reverted = setTaskStatus(done, addTasks[0]!.id, 'To do').state
    expect(recordBuildDraftChanges(changes, reverted).statuses).not.toMatchObject({
      [addTasks[0]!.id]: { status: 'Done' },
    })
  })
})

describe('Build map of a plan in progress', () => {
  const positionsOf = (document: BuildProvisionalDocument) => {
    const graph = buildTaskHierarchyGraph(nodes, document.tasks, document.units)
    return {
      graph,
      positions: computeHierarchyLayoutPositions(graph.layoutNodes, graph.dimensions),
      edges: buildTaskHierarchyEdges(graph, new Set(graph.layoutNodes.map((entry) => entry.id))),
    }
  }

  it('shows the whole confirmed hierarchy without inventing a branch', () => {
    const { graph, edges } = positionsOf(createQueuedBuildPlan(nodes, 'hier_1')!)
    expect(graph.derivedNodes).toEqual([])
    expect(graph.containers.map((entry) => [entry.ownerId, entry.state, entry.totalCount])).toEqual(
      [
        ['feat_add', 'queued', 0],
        ['feat_list', 'queued', 0],
        ['feat_export', 'queued', 0],
      ],
    )
    expect(edges.map((edge) => edge.id)).toContain('e_feat_add__tasks:feat_add')
  })

  it('moves no confirmed node and renames no edge when tasks arrive', () => {
    const before = positionsOf(createQueuedBuildPlan(nodes, 'hier_1')!)
    const list = numbered(
      plan(
        'feat_list',
        ['a', 'b', 'c', 'd', 'e'].map((key) => task(key, 'feat_list')),
      ).tasks,
      3,
    )
    const exported = numbered(plan('feat_export', [task('pdf', 'feat_export')]).tasks, 8)
    for (const status of ['ready', 'failed'] as const) {
      const after = positionsOf(
        draft({
          tasks: [...addTasks, ...list, ...exported],
          units: draft().units.map((unit) => ({ featureId: unit.featureId, status })),
        }),
      )
      for (const entry of nodes.filter((item) => item.kind !== 'subfeature')) {
        expect(after.positions[entry.id]).toEqual(before.positions[entry.id])
      }
      expect(after.edges).toEqual(before.edges)
    }
  })
})

describe('project-wide acceptance criteria', () => {
  const shared = AcceptanceCriterionSchema.parse({
    id: 'AC-090',
    displayId: 'AC-090',
    projectId: 'proj_build',
    featureId: null,
    moduleTitle: 'Project-wide',
    sourceRequirementIds: ['sec_overview'],
    title: 'Failed actions leave no partial data',
    givenText: 'Any form is open.',
    whenText: 'Saving fails.',
    thenText: 'Nothing is stored and the reason is shown in plain language.',
    createdAt: NOW,
    updatedAt: NOW,
  })
  const promptSource = {
    spec: { content: { type: 'doc' as const, content: [] }, sectionMappings: [] },
    canvas: { nodes },
    criteria: [criterion, shared],
    design: null,
  }
  const material = (featureId: string) =>
    buildFeaturePromptContext({
      source: promptSource,
      scope,
      feature: featureOf(featureId),
      tasks: [],
      maxTasks: 8,
    })
  const withShared = (tasks: readonly unknown[], planned: readonly ImplementationTask[] = []) =>
    planFeatureTasks({
      raw: { tasks },
      feature: featureOf('feat_add'),
      source: { ...source, criteria: [criterion, shared] },
      planned,
      maxTasks: 8,
      generatedAt: NOW,
      requiredCriterionIds: ['AC-090'],
    })
  const bothParents = [task('form', 'sub_form'), task('save', 'sub_save')]

  it('are given to the feature that plans the shared groundwork, and to no other', () => {
    expect(material('feat_add').projectCriteria.map((entry) => entry.id)).toEqual(['AC-090'])
    expect(material('feat_add').criteria.map((entry) => entry.id)).toEqual(['AC-001'])
    expect(material('feat_list').projectCriteria).toEqual([])
    expect(material('feat_export').projectCriteria).toEqual([])
  })

  it('are reported while no task establishes them', () => {
    const result = withShared(bothParents)
    expect(result.issues).toEqual([expect.stringContaining('AC-090')])
    // The feature still has a task for every part, so its plan stays usable.
    expect(result.covered).toBe(true)
  })

  it('are satisfied by a task that lists them, now or earlier in the plan', () => {
    const linked = [task('form', 'sub_form', { criterionIds: ['AC-090'] }), bothParents[1]]
    expect(withShared(linked).issues).toEqual([])
    expect(withShared(linked).tasks[0]!.sourceCriterionIds).toEqual(['AC-090'])
    expect(withShared(bothParents, numbered(withShared(linked).tasks)).issues).toEqual([])
  })
})
