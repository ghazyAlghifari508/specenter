import { describe, expect, it } from 'vitest'
import {
  NODE_DIMENSIONS_BY_KIND,
  type FeatureHierarchyNode,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  computeHierarchyCounts,
  getVisibleSubfeatureGroups,
} from '@/features/feature-canvas/domain/hierarchy-selectors'
import { computeHierarchyLayoutPositions } from '@/features/feature-canvas/layout/elk-layout'
import type { ImplementationTask } from '@/schemas/task'
import {
  FOUNDATION_NODE_ID,
  RECOVERY_GROUP_ID,
  RECOVERY_NODE_ID,
  buildTaskHierarchyEdges,
  buildTaskHierarchyGraph,
  filterVisibleTaskHierarchyGraph,
  measureSubfeaturesContainer,
  measureTasksContainer,
  resolveTaskOwnership,
  subfeaturesContainerNodeId,
  tasksContainerNodeId,
  type TaskHierarchyGraph,
} from '@/features/tasks/canvas/task-hierarchy-graph'
import { buildCanvas } from './prd-generation.fixtures'

function makeTask(overrides: Partial<ImplementationTask> & { id: string }): ImplementationTask {
  const { id, ...rest } = overrides
  return {
    ...rest,
    projectId: rest.projectId ?? 'proj_tasks',
    displayId: rest.displayId ?? id.toUpperCase(),
    title: rest.title ?? id,
    description: rest.description ?? '',
    groupId: rest.groupId ?? 'foundation',
    featureIds: rest.featureIds ?? [],
    sourceRequirementIds: rest.sourceRequirementIds ?? [],
    sourceCriterionIds: rest.sourceCriterionIds ?? [],
    prerequisiteTaskIds: rest.prerequisiteTaskIds ?? [],
    status: rest.status ?? 'To do',
    implementationScope: rest.implementationScope ?? [],
    verificationRequirements: rest.verificationRequirements ?? [],
    order: rest.order ?? 0,
    reviewState: rest.reviewState ?? { required: false, reasons: [] },
    lastStatusUpdate: rest.lastStatusUpdate ?? null,
    id,
  }
}

function hierarchyFixture() {
  const canvas = buildCanvas('proj_tasks', 'Task Project', 'desc', [
    {
      title: 'Platform',
      features: [
        {
          id: 'feat_auth',
          title: 'Authentication',
          subfeatures: [{ title: 'Sign in' }, { title: 'Sessions' }],
        },
        { id: 'feat_billing', title: 'Billing' },
      ],
    },
    {
      title: 'Growth',
      features: [{ id: 'feat_analytics', title: 'Analytics' }],
    },
  ])
  const nodes = canvas.nodes
  const byTitle = (title: string) => nodes.find((node) => node.title === title)!
  return {
    nodes,
    rootId: 'proj_tasks_root',
    platformId: byTitle('Platform').id,
    growthId: byTitle('Growth').id,
    signInId: byTitle('Sign in').id,
    sessionsId: byTitle('Sessions').id,
  }
}

function rectsOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function visibleEdges(graph: TaskHierarchyGraph, collapsedIds: readonly string[] = []) {
  const visible = filterVisibleTaskHierarchyGraph(graph, collapsedIds)
  const visibleIds = new Set(visible.layoutNodes.map((node) => node.id))
  return { visible, edges: buildTaskHierarchyEdges(visible, visibleIds) }
}

/** Generator-shaped foundation tasks (R38.36.5 §4, §13): six ownerless tasks. */
function cartflowFoundationTasks(): ImplementationTask[] {
  return [
    makeTask({
      id: 'f_init',
      title: 'Initialize Cartflow application',
      groupId: 'foundation',
      phaseId: 'phase-1',
      featureIds: [],
      subfeatureIds: [],
    }),
    makeTask({
      id: 'f_design',
      title: 'Set up shared design system',
      groupId: 'foundation',
      phaseId: 'phase-1',
      featureIds: [],
      subfeatureIds: [],
      prerequisiteTaskIds: ['f_init'],
    }),
    makeTask({
      id: 'f_data',
      title: 'Create project data models',
      groupId: 'core-services',
      phaseId: 'phase-1',
      featureIds: [],
      subfeatureIds: [],
      prerequisiteTaskIds: ['f_init'],
    }),
    makeTask({
      id: 'f_access',
      title: 'Configure access and isolation',
      groupId: 'core-services',
      phaseId: 'phase-1',
      featureIds: [],
      subfeatureIds: [],
      prerequisiteTaskIds: ['f_init'],
    }),
    makeTask({
      id: 'f_api',
      title: 'Prepare API routing and error handling',
      groupId: 'core-services',
      phaseId: 'phase-1',
      featureIds: [],
      subfeatureIds: [],
      prerequisiteTaskIds: ['f_init', 'f_data'],
    }),
    makeTask({
      id: 'f_verify',
      title: 'Verify acceptance criteria',
      groupId: 'verification',
      phaseId: 'phase-3',
      featureIds: [],
      subfeatureIds: [],
      prerequisiteTaskIds: ['f_api'],
    }),
  ]
}

describe('task hierarchy graph derivation', () => {
  it('aggregates every task into exactly one branch container across modules', () => {
    const { nodes, rootId, signInId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 't1', featureIds: ['feat_auth'], subfeatureIds: [signInId], status: 'Done' }),
      makeTask({ id: 't2', featureIds: ['feat_auth'] }),
      makeTask({ id: 't3', featureIds: ['feat_billing'], status: 'Done' }),
      makeTask({ id: 't4', featureIds: ['feat_analytics'] }),
      makeTask({ id: 't5', featureIds: [] }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)

    const union = graph.containers.flatMap((container) => container.tasks.map((t) => t.id))
    expect(new Set(union)).toEqual(new Set(tasks.map((t) => t.id)))
    expect(union).toHaveLength(tasks.length)

    const auth = graph.containersByOwner.get('feat_auth')!
    expect(auth.tasks.map((t) => t.id)).toEqual(['t1', 't2'])
    expect(auth.doneCount).toBe(1)
    expect(auth.totalCount).toBe(2)
    expect(graph.containersByOwner.get(signInId)).toBeUndefined()
    // No container is ever owned by the project root (R38.36.5 §2).
    expect(graph.containersByOwner.get(rootId)).toBeUndefined()
    const foundation = graph.containers.find((c) => c.branchKind === 'foundation')!
    expect(foundation.tasks.map((t) => t.id)).toEqual(['t5'])
    expect(foundation.parentId).toBe(FOUNDATION_NODE_ID)
    expect(graph.foundationNodeId).toBe(FOUNDATION_NODE_ID)
    expect(graph.derivedNodeById.get(FOUNDATION_NODE_ID)).toMatchObject({
      kind: 'module',
      parentId: rootId,
      title: 'Foundation',
    })

    const ids = graph.containers.map((container) => container.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain(tasksContainerNodeId('feat_billing'))
  })

  it('aggregates feature-direct and subfeature tasks into one feature container preserving direct ownership', () => {
    const { nodes, signInId, sessionsId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 'direct', featureIds: ['feat_auth'] }),
      makeTask({ id: 'sign1', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
      makeTask({
        id: 'sess1',
        featureIds: ['feat_auth'],
        subfeatureIds: [sessionsId],
        status: 'Done',
      }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    const auth = graph.containersByOwner.get('feat_auth')!
    expect(auth.totalCount).toBe(3)
    expect(auth.doneCount).toBe(1)
    expect(graph.containers.filter((c) => c.ownerId === 'feat_auth')).toHaveLength(1)
    expect(graph.containersByOwner.get(signInId)).toBeUndefined()
    expect(graph.containersByOwner.get(sessionsId)).toBeUndefined()
    expect(auth.previewTasks).toEqual([
      expect.objectContaining({ id: 'direct', directOwnerId: 'feat_auth', done: false }),
      expect.objectContaining({
        id: 'sign1',
        directOwnerId: signInId,
        directOwnerTitle: 'Sign in',
      }),
      expect.objectContaining({
        id: 'sess1',
        directOwnerId: sessionsId,
        directOwnerTitle: 'Sessions',
        done: true,
        status: 'Done',
      }),
    ])
  })

  it('resolves subfeature-owned tasks to their parent feature branch', () => {
    const { nodes, signInId, rootId, platformId } = hierarchyFixture()
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const task = makeTask({
      id: 'owned',
      featureIds: ['feat_auth'],
      subfeatureIds: [signInId, 'missing_sub'],
    })
    expect(resolveTaskOwnership(task, nodeById)).toEqual({
      kind: 'feature',
      featureId: 'feat_auth',
    })

    const directTask = makeTask({ id: 'direct', featureIds: ['feat_auth'] })
    expect(resolveTaskOwnership(directTask, nodeById)).toEqual({
      kind: 'feature',
      featureId: 'feat_auth',
    })

    const moduleTask = makeTask({ id: 'mod', featureIds: [platformId] })
    expect(resolveTaskOwnership(moduleTask, nodeById)).toEqual({
      kind: 'module',
      moduleId: platformId,
    })

    const foundationTask = makeTask({ id: 'found', featureIds: [], subfeatureIds: [] })
    expect(resolveTaskOwnership(foundationTask, nodeById)).toEqual({ kind: 'foundation' })

    const projectRefTask = makeTask({ id: 'projref', featureIds: [rootId] })
    expect(resolveTaskOwnership(projectRefTask, nodeById)).toEqual({ kind: 'foundation' })

    const legacyTask = makeTask({ id: 'legacy', featureIds: ['gone'] })
    expect(resolveTaskOwnership(legacyTask, nodeById)).toEqual({ kind: 'unresolved' })
  })

  it('preserves unresolved tasks in the recovery group without Foundation classification', () => {
    const { nodes, rootId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 'legacy_ok', featureIds: ['feat_billing'] }),
      makeTask({ id: 'legacy_missing', featureIds: ['gone_feature'] }),
      makeTask({ id: 'foundation', featureIds: [] }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    expect(graph.containersByOwner.get('feat_billing')!.tasks.map((t) => t.id)).toEqual([
      'legacy_ok',
    ])
    expect(graph.containersByOwner.get(rootId)).toBeUndefined()
    const recovery = graph.containersByOwner.get(RECOVERY_GROUP_ID)!
    expect(recovery.branchKind).toBe('recovery')
    expect(recovery.parentId).toBe(RECOVERY_NODE_ID)
    expect(recovery.tasks.map((t) => t.id)).toEqual(['legacy_missing'])
    expect(graph.unresolvedTasks.map((t) => t.id)).toEqual(['legacy_missing'])
    expect(graph.derivedNodeById.get(RECOVERY_NODE_ID)).toMatchObject({
      kind: 'module',
      parentId: rootId,
      title: 'Unresolved',
    })
    const foundation = graph.containers.find((c) => c.branchKind === 'foundation')!
    expect(foundation.tasks.map((t) => t.id)).toEqual(['foundation'])
    // The unresolved task is not silently absorbed into Foundation or a feature.
    expect(foundation.tasks.map((t) => t.id)).not.toContain('legacy_missing')
  })

  it('renders tasks under derived branches when the hierarchy is empty, losing none', () => {
    const graph = buildTaskHierarchyGraph([], [makeTask({ id: 'solo', featureIds: ['gone'] })])
    expect(graph.containers).toHaveLength(1)
    expect(graph.containers[0]).toMatchObject({
      ownerId: RECOVERY_GROUP_ID,
      ownerKind: 'feature',
      ownerTitle: 'Unresolved tasks',
      branchKind: 'recovery',
      totalCount: 1,
    })
    // A synthetic presentation root anchors the branch; no root-owned container.
    const synthetic = graph.derivedNodeById.get('project')!
    expect(synthetic).toMatchObject({ kind: 'project', parentId: null })
    expect(graph.derivedNodeById.get(RECOVERY_NODE_ID)!.parentId).toBe('project')
    const positions = computeHierarchyLayoutPositions(graph.layoutNodes, graph.dimensions)
    expect(positions[graph.containers[0]!.id]).toBeDefined()
    expect(positions['project']).toBeDefined()

    const foundationOnly = buildTaskHierarchyGraph(
      [],
      [makeTask({ id: 'f1', title: 'Initialize Solo application', featureIds: [] })],
    )
    expect(foundationOnly.foundationNodeId).toBe(FOUNDATION_NODE_ID)
    expect(
      foundationOnly.containers.find((c) => c.branchKind === 'foundation')!.tasks.map(
        (t) => t.id,
      ),
    ).toEqual(['f1'])
  })

  it('caps the preview at three tasks while keeping the full collection and counter', () => {
    const { nodes } = hierarchyFixture()
    const tasks = Array.from({ length: 12 }, (_, index) =>
      makeTask({
        id: `bulk_${index}`,
        featureIds: ['feat_auth'],
        status: index < 5 ? 'Done' : 'To do',
      }),
    )
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    const container = graph.containersByOwner.get('feat_auth')!
    expect(container.totalCount).toBe(12)
    expect(container.doneCount).toBe(5)
    expect(container.previewTasks).toHaveLength(3)
    expect(measureTasksContainer(12).height).toBeGreaterThan(measureTasksContainer(3).height)
    expect(measureTasksContainer(12).width).toBe(measureTasksContainer(3).width)
  })

  it('creates no task containers without tasks but keeps grouped subfeatures', () => {
    const { nodes, signInId, sessionsId } = hierarchyFixture()
    const graph = buildTaskHierarchyGraph(nodes, [])
    expect(graph.containers).toEqual([])
    const grouped = graph.subfeatureContainersByFeature.get('feat_auth')!
    expect(grouped.id).toBe(subfeaturesContainerNodeId('feat_auth'))
    expect(grouped.totalCount).toBe(2)
    expect(grouped.subfeatures.map((s) => s.id)).toEqual([signInId, sessionsId])
    expect(graph.subfeatureContainersByFeature.has('feat_billing')).toBe(false)
    const layoutIds = graph.layoutNodes.map((node) => node.id)
    expect(layoutIds).toContain('feat_auth')
    expect(layoutIds).not.toContain(signInId)
    expect(layoutIds).toContain(subfeaturesContainerNodeId('feat_auth'))
  })

  it('does not mutate hierarchy nodes or task prerequisites', () => {
    const { nodes, signInId } = hierarchyFixture()
    const tasks = [
      makeTask({
        id: 'a',
        featureIds: ['feat_auth'],
        subfeatureIds: [signInId],
        prerequisiteTaskIds: ['b'],
      }),
      makeTask({ id: 'b', featureIds: ['feat_billing'] }),
    ]
    const nodesBefore = structuredClone(nodes)
    const tasksBefore = structuredClone(tasks)
    buildTaskHierarchyGraph(nodes, tasks)
    expect(nodes).toEqual(nodesBefore)
    expect(tasks).toEqual(tasksBefore)
  })

  it('groups confirmed subfeatures into one compact container per feature', () => {
    const nodes: FeatureHierarchyNode[] = [
      {
        id: 'p',
        kind: 'project',
        parentId: null,
        title: 'P',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'm',
        kind: 'module',
        parentId: 'p',
        title: 'M',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'f',
        kind: 'feature',
        parentId: 'm',
        title: 'F',
        description: '',
        priority: 'must-have',
        order: 0,
      },
      ...Array.from({ length: 5 }, (_, index) => ({
        id: `s${index}`,
        kind: 'subfeature' as const,
        parentId: 'f',
        title: `Sub ${index}`,
        description: '',
        priority: null,
        order: index,
      })),
    ]
    const graph = buildTaskHierarchyGraph(nodes, [])
    const grouped = graph.subfeatureContainersByFeature.get('f')!
    expect(graph.subfeatureContainers).toHaveLength(1)
    expect(grouped.totalCount).toBe(5)
    expect(grouped.previewSubfeatures.map((s) => s.id)).toEqual(['s0', 's1', 's2'])
    expect(grouped.subfeatures.map((s) => s.id)).toEqual(['s0', 's1', 's2', 's3', 's4'])
    expect(measureSubfeaturesContainer(5).height).toBeGreaterThan(
      measureSubfeaturesContainer(3).height,
    )
    expect(measureSubfeaturesContainer(5).width).toBe(measureSubfeaturesContainer(3).width)
    expect(nodes).toHaveLength(8)
  })

  it('lays out independent left-to-right feature branches as vertical sibling rows with no overlaps', () => {
    const { nodes, rootId, platformId, signInId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 'root_task', featureIds: [] }),
      makeTask({ id: 'mod_task', featureIds: [platformId] }),
      makeTask({ id: 'direct', featureIds: ['feat_auth'] }),
      makeTask({ id: 'sign1', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
      makeTask({ id: 'bill1', featureIds: ['feat_billing'] }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    const positions = computeHierarchyLayoutPositions(graph.layoutNodes, graph.dimensions)
    expect(computeHierarchyLayoutPositions(graph.layoutNodes, graph.dimensions)).toEqual(positions)

    const dimensionOf = (node: FeatureHierarchyNode | { id: string; kind: string }) =>
      graph.dimensions[node.id] ??
      NODE_DIMENSIONS_BY_KIND[node.kind as keyof typeof NODE_DIMENSIONS_BY_KIND]
    const rect = (id: string) => {
      const pos = positions[id]!
      const dim = dimensionOf(graph.layoutNodes.find((n) => n.id === id)!)
      return { x: pos.x, y: pos.y, width: dim.width, height: dim.height }
    }
    const centerY = (id: string) => rect(id).y + rect(id).height / 2

    // Flow runs left → right: every child starts strictly right of its parent.
    for (const node of graph.layoutNodes) {
      if (!node.parentId) continue
      const parent = rect(node.parentId)
      const child = rect(node.id)
      expect(child.x).toBeGreaterThan(parent.x + parent.width)
    }

    const rects = graph.layoutNodes.map((node) => ({ id: node.id, ...rect(node.id) }))
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        expect(rectsOverlap(rects[i]!, rects[j]!)).toBe(false)
      }
    }

    const subContainerId = subfeaturesContainerNodeId('feat_auth')
    const authTasksId = tasksContainerNodeId('feat_auth')
    const billingTasksId = tasksContainerNodeId('feat_billing')
    const moduleGroup = graph.derivedNodes.find((d) => d.derivedKind === 'module-group')!
    const moduleTasksId = tasksContainerNodeId(moduleGroup.id)
    const foundationGroup = graph.derivedNodes.find((d) => d.derivedKind === 'foundation-group')!
    const foundationTasksId = tasksContainerNodeId(foundationGroup.id)

    // Exactly one grouped subfeatures container, flowing feature → subs → tasks.
    expect(graph.layoutNodes.filter((n) => n.kind === 'subfeatures-container')).toHaveLength(1)
    expect(rect(subContainerId).x).toBeGreaterThan(rect('feat_auth').x)
    expect(rect(authTasksId).x).toBeGreaterThan(rect(subContainerId).x)
    // Billing has no subfeatures: tasks attach directly right of the feature.
    expect(rect(billingTasksId).x).toBeGreaterThan(rect('feat_billing').x)
    expect(graph.subfeatureContainersByFeature.has('feat_billing')).toBe(false)

    // Every member of a branch is vertically centered in the same band.
    expect(Math.abs(centerY('feat_auth') - centerY(subContainerId))).toBeLessThanOrEqual(1)
    expect(Math.abs(centerY('feat_auth') - centerY(authTasksId))).toBeLessThanOrEqual(1)
    expect(Math.abs(centerY('feat_billing') - centerY(billingTasksId))).toBeLessThanOrEqual(1)

    // Sibling features share one column; branch bands are vertically disjoint rows.
    expect(positions['feat_billing']!.x).toBe(positions['feat_auth']!.x)
    const authBandBottom = Math.max(
      ...['feat_auth', subContainerId, authTasksId].map((id) => rect(id).y + rect(id).height),
    )
    const billingBandTop = Math.min(...['feat_billing', billingTasksId].map((id) => rect(id).y))
    expect(authBandBottom).toBeLessThanOrEqual(billingBandTop)

    // Foundation occupies the module column before product modules; its group
    // occupies the feature column; its tasks occupy the tasks column.
    expect(rect(FOUNDATION_NODE_ID).x).toBe(rect(platformId).x)
    expect(rect(foundationGroup.id).x).toBe(rect('feat_auth').x)
    expect(rect(foundationTasksId).x).toBe(rect(authTasksId).x)
    expect(rect(foundationTasksId).y).toBeLessThan(rect(platformId).y)

    // Module-wide work sits in an intermediate group inside its module, in
    // the tasks column below the module's product feature rows.
    expect(moduleGroup.parentId).toBe(platformId)
    expect(rect(moduleGroup.id).x).toBe(rect('feat_auth').x)
    expect(rect(moduleTasksId).x).toBe(rect(authTasksId).x)
    expect(rect(moduleTasksId).y).toBeGreaterThan(rect('feat_billing').y)

    // Module is vertically centered over its complete branch band.
    const platformBandRects = [
      'feat_auth',
      subContainerId,
      authTasksId,
      'feat_billing',
      billingTasksId,
      moduleGroup.id,
      moduleTasksId,
    ].map((id) => rect(id))
    const bandTop = Math.min(...platformBandRects.map((r) => r.y))
    const bandBottom = Math.max(...platformBandRects.map((r) => r.y + r.height))
    expect(Math.abs(centerY(platformId) - (bandTop + bandBottom) / 2)).toBeLessThanOrEqual(2)

    // Project root is vertically centered against the complete arrangement.
    const allRects = graph.layoutNodes.filter((n) => n.id !== rootId).map((n) => rect(n.id))
    const totalTop = Math.min(...allRects.map((r) => r.y))
    const totalBottom = Math.max(...allRects.map((r) => r.y + r.height))
    expect(Math.abs(centerY(rootId) - (totalTop + totalBottom) / 2)).toBeLessThanOrEqual(2)
    expect(positions[rootId]).toBeDefined()

    // A status-only change (same aggregation) must not move any node.
    const statusChanged = tasks.map((task) =>
      task.id === 'bill1' ? { ...task, status: 'Done' as const } : task,
    )
    const changedGraph = buildTaskHierarchyGraph(nodes, statusChanged)
    expect(
      computeHierarchyLayoutPositions(changedGraph.layoutNodes, changedGraph.dimensions),
    ).toEqual(positions)
  })

  it('uses the shared engine for the Feature Canvas canonical hierarchy, grouping subfeatures', () => {
    const { nodes } = hierarchyFixture()
    const positions = computeHierarchyLayoutPositions(
      nodes.map((node) => ({
        id: node.id,
        kind: node.kind,
        parentId: node.parentId,
        order: node.order,
      })),
    )
    const signIn = nodes.find((node) => node.title === 'Sign in')!
    const billing = nodes.find((node) => node.title === 'Billing')!

    // One synthesized subfeatures container right of its feature; none for
    // features without subfeatures.
    const containerId = subfeaturesContainerNodeId('feat_auth')
    expect(positions[containerId]).toBeDefined()
    expect(positions[containerId]!.x).toBeGreaterThan(positions['feat_auth']!.x)
    expect(positions[subfeaturesContainerNodeId('feat_billing')]).toBeUndefined()

    // Canonical subfeatures keep positions inside the container column.
    expect(positions[signIn.id]!.x).toBe(positions[containerId]!.x)

    // Sibling features share the feature column as independent vertical rows.
    expect(positions[billing.id]!.x).toBe(positions['feat_auth']!.x)
    expect(positions[billing.id]!.y).toBeGreaterThan(positions[signIn.id]!.y)
  })
})

describe('unified hierarchy projection (R38.36.5 §8)', () => {
  it('shares one subfeature grouping/visibility rule between both canvases', () => {
    const { nodes, platformId } = hierarchyFixture()
    const all = getVisibleSubfeatureGroups(nodes, [])
    expect(all.map((g) => g.featureId)).toEqual(['feat_auth'])
    expect(all[0]!.subfeatures.map((s) => s.title)).toEqual(['Sign in', 'Sessions'])

    // Collapsed feature: its group disappears in the shared projection.
    expect(getVisibleSubfeatureGroups(nodes, ['feat_auth'])).toEqual([])
    // Collapsed module: descendant groups disappear too.
    expect(getVisibleSubfeatureGroups(nodes, [platformId])).toEqual([])

    // Task Canvas groups from the same valid canonical records.
    const graph = buildTaskHierarchyGraph(nodes, [])
    expect(graph.subfeatureContainers.map((c) => c.featureId)).toEqual(
      all.map((g) => g.featureId),
    )
    expect(graph.subfeatureContainersByFeature.has('feat_billing')).toBe(false)
    expect(graph.subfeatureContainersByFeature.has('feat_analytics')).toBe(false)
  })

  it('excludes subfeatures attached to invalid parents', () => {
    const { nodes } = hierarchyFixture()
    const orphanSub: FeatureHierarchyNode = {
      id: 'sub_orphan',
      kind: 'subfeature',
      parentId: 'missing_feature',
      title: 'Orphan',
      description: '',
      priority: null,
      order: 9,
    }
    const extended = [...nodes, orphanSub]
    expect(getVisibleSubfeatureGroups(extended, []).flatMap((g) => g.subfeatures.map((s) => s.id))).not.toContain(
      'sub_orphan',
    )
    const graph = buildTaskHierarchyGraph(extended, [
      makeTask({ id: 'o1', featureIds: [], subfeatureIds: ['sub_orphan'] }),
    ])
    expect(graph.subfeatureContainers.flatMap((c) => c.subfeatures.map((s) => s.id))).not.toContain(
      'sub_orphan',
    )
    // A task pointing only at the orphaned subfeature is unresolved, not Foundation.
    expect(graph.containersByOwner.get(RECOVERY_GROUP_ID)!.tasks.map((t) => t.id)).toEqual(['o1'])
    expect(graph.foundationNodeId).toBeNull()
  })

  it('does not count derived technical nodes in canonical feature counts', () => {
    const { nodes } = hierarchyFixture()
    const graph = buildTaskHierarchyGraph(nodes, cartflowFoundationTasks())
    expect(graph.derivedNodes.filter((d) => d.kind === 'feature')).toHaveLength(6)
    expect(computeHierarchyCounts(nodes)).toEqual({
      moduleCount: 2,
      featureCount: 3,
      subfeatureCount: 2,
    })
  })
})

describe('Foundation branch and technical grouping (R38.36.5 §2–4)', () => {
  it('organizes the six project-wide tasks into meaningful technical groups', () => {
    const { nodes, rootId } = hierarchyFixture()
    const tasks = cartflowFoundationTasks()
    const graph = buildTaskHierarchyGraph(nodes, tasks)

    expect(graph.foundationNodeId).toBe(FOUNDATION_NODE_ID)
    expect(graph.containersByOwner.get(rootId)).toBeUndefined()
    const foundationContainers = graph.containers.filter((c) => c.branchKind === 'foundation')
    expect(foundationContainers.map((c) => c.ownerTitle)).toEqual([
      'Project setup',
      'Shared UI system',
      'Data & services',
      'Authentication & access',
      'API foundation',
      'Integration & verification',
    ])
    for (const container of foundationContainers) {
      expect(container.parentId).toBe(FOUNDATION_NODE_ID)
      expect(container.totalCount).toBe(1)
    }
    const union = foundationContainers.flatMap((c) => c.tasks.map((t) => t.id))
    expect(new Set(union)).toEqual(new Set(tasks.map((t) => t.id)))
    expect(union).toHaveLength(6)
    // Grouping nodes are never counted as tasks.
    expect(graph.containers.reduce((sum, c) => sum + c.totalCount, 0)).toBe(6)

    const { edges } = visibleEdges(graph)
    // Root → Foundation → group → Tasks; never root → Tasks.
    expect(edges).toContainEqual(
      expect.objectContaining({ source: rootId, target: FOUNDATION_NODE_ID, edgeKind: 'hierarchy' }),
    )
    for (const container of foundationContainers) {
      expect(edges).toContainEqual(
        expect.objectContaining({
          source: FOUNDATION_NODE_ID,
          target: container.ownerId,
          edgeKind: 'hierarchy',
        }),
      )
      expect(edges).toContainEqual(
        expect.objectContaining({ source: container.ownerId, target: container.id, edgeKind: 'tasks' }),
      )
    }
    expect(edges.some((e) => e.source === rootId && e.edgeKind === 'tasks')).toBe(false)
    expect(edges.some((e) => e.edgeKind === 'tasks' && e.source === rootId)).toBe(false)
  })

  it('creates no Foundation branch when no foundation tasks exist', () => {
    const { nodes } = hierarchyFixture()
    const graph = buildTaskHierarchyGraph(nodes, [
      makeTask({ id: 'p1', featureIds: ['feat_auth'] }),
      makeTask({ id: 'p2', featureIds: ['feat_billing'] }),
    ])
    expect(graph.foundationNodeId).toBeNull()
    expect(graph.derivedNodes.some((d) => d.derivedKind === 'foundation')).toBe(false)
    expect(graph.containers.some((c) => c.branchKind === 'foundation')).toBe(false)
  })

  it('keeps module-wide tasks in an intermediate group inside their own module', () => {
    const { nodes, rootId, platformId } = hierarchyFixture()
    const tasks = [
      makeTask({
        id: 'mod_data',
        title: 'Prepare reporting data models',
        featureIds: [platformId],
      }),
      makeTask({ id: 'feat_task', featureIds: ['feat_auth'] }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    expect(graph.foundationNodeId).toBeNull()
    expect(graph.containersByOwner.get(platformId)).toBeUndefined()
    expect(graph.containersByOwner.get(rootId)).toBeUndefined()
    const group = graph.derivedNodes.find((d) => d.derivedKind === 'module-group')!
    expect(group).toMatchObject({ moduleId: platformId, parentId: platformId, title: 'Data & services' })
    const container = graph.containersByOwner.get(group.id)!
    expect(container.branchKind).toBe('module-technical')
    expect(container.tasks.map((t) => t.id)).toEqual(['mod_data'])
    expect(graph.containersByOwner.get('feat_auth')!.tasks.map((t) => t.id)).toEqual(['feat_task'])

    const { edges } = visibleEdges(graph)
    expect(edges).toContainEqual(
      expect.objectContaining({ source: platformId, target: group.id, edgeKind: 'hierarchy' }),
    )
    expect(edges).toContainEqual(
      expect.objectContaining({ source: group.id, target: container.id, edgeKind: 'tasks' }),
    )
    expect(edges.some((e) => e.edgeKind === 'tasks' && e.source === platformId)).toBe(false)
  })

  it('keeps all 15 tasks exactly once (Cartflow-equivalent project)', () => {
    const { nodes, signInId } = hierarchyFixture()
    const productTasks = [
      makeTask({ id: 'p_auth1', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
      makeTask({ id: 'p_auth2', featureIds: ['feat_auth'] }),
      makeTask({ id: 'p_auth3', featureIds: ['feat_auth'], status: 'Done' }),
      makeTask({ id: 'p_bill1', featureIds: ['feat_billing'] }),
      makeTask({ id: 'p_bill2', featureIds: ['feat_billing'], status: 'Done' }),
      makeTask({ id: 'p_bill3', featureIds: ['feat_billing'] }),
      makeTask({ id: 'p_an1', featureIds: ['feat_analytics'] }),
      makeTask({ id: 'p_an2', featureIds: ['feat_analytics'], status: 'Done' }),
      makeTask({ id: 'p_an3', featureIds: ['feat_analytics'] }),
    ]
    const tasks = [...cartflowFoundationTasks(), ...productTasks]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    const union = graph.containers.flatMap((c) => c.tasks.map((t) => t.id))
    expect(tasks).toHaveLength(15)
    expect(union).toHaveLength(15)
    expect(new Set(union)).toEqual(new Set(tasks.map((t) => t.id)))
    expect(graph.containers.filter((c) => c.branchKind === 'foundation')).toHaveLength(6)
    expect(
      graph.containers
        .filter((c) => c.branchKind === 'foundation')
        .reduce((sum, c) => sum + c.totalCount, 0),
    ).toBe(6)
    // Progress/status preserved on the canonical task objects.
    expect(graph.containersByOwner.get('feat_billing')!.doneCount).toBe(1)
    expect(graph.containersByOwner.get('feat_analytics')!.doneCount).toBe(1)
  })
})

describe('feature/subfeatures/tasks connections (R38.36.5 §10)', () => {
  it('connects the aggregated Tasks Container from the feature, not via Subfeatures', () => {
    const { nodes, signInId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 'direct', featureIds: ['feat_auth'] }),
      makeTask({ id: 'sub1', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    const { edges } = visibleEdges(graph)
    const subContainerId = subfeaturesContainerNodeId('feat_auth')
    const tasksId = tasksContainerNodeId('feat_auth')
    expect(edges).toContainEqual(
      expect.objectContaining({ source: 'feat_auth', target: subContainerId, edgeKind: 'subfeatures' }),
    )
    expect(edges).toContainEqual(
      expect.objectContaining({ source: 'feat_auth', target: tasksId, edgeKind: 'tasks' }),
    )
    expect(
      edges.some((e) => e.source === subContainerId && e.target === tasksId),
    ).toBe(false)
    // One aggregated container; tasks retain direct ownership internally.
    expect(graph.containers.filter((c) => c.ownerId === 'feat_auth')).toHaveLength(1)
    expect(graph.containersByOwner.get('feat_auth')!.previewTasks).toEqual([
      expect.objectContaining({ id: 'direct', directOwnerId: 'feat_auth' }),
      expect.objectContaining({ id: 'sub1', directOwnerId: signInId }),
    ])
  })

  it('never emits root-to-tasks or module-to-tasks edges', () => {
    const { nodes, rootId, platformId } = hierarchyFixture()
    const graph = buildTaskHierarchyGraph(nodes, [
      ...cartflowFoundationTasks(),
      makeTask({ id: 'mod', title: 'Prepare API routing for reports', featureIds: [platformId] }),
      makeTask({ id: 'feat', featureIds: ['feat_billing'] }),
      makeTask({ id: 'lost', featureIds: ['gone'] }),
    ])
    const { edges } = visibleEdges(graph)
    const taskEdges = edges.filter((e) => e.edgeKind === 'tasks')
    expect(taskEdges.length).toBeGreaterThan(0)
    for (const edge of taskEdges) {
      expect(edge.source).not.toBe(rootId)
      expect(edge.source).not.toBe(platformId)
      expect(edge.target).toContain('tasks:')
    }
  })
})

describe('collapse and expand behaviour (R38.36.5 §9)', () => {
  function collapseFixture() {
    const { nodes, platformId, rootId, signInId } = hierarchyFixture()
    const tasks = [
      ...cartflowFoundationTasks(),
      makeTask({ id: 'auth_direct', featureIds: ['feat_auth'] }),
      makeTask({ id: 'auth_sub', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
      makeTask({ id: 'bill1', featureIds: ['feat_billing'] }),
      makeTask({ id: 'an1', featureIds: ['feat_analytics'] }),
      makeTask({ id: 'mod1', title: 'Prepare API routing for reports', featureIds: [platformId] }),
    ]
    return { graph: buildTaskHierarchyGraph(nodes, tasks), nodes, platformId, rootId }
  }

  it('collapsing a feature hides its subfeatures container, tasks container, and edges', () => {
    const { graph } = collapseFixture()
    const { visible, edges } = visibleEdges(graph, ['feat_auth'])
    const layoutIds = new Set(visible.layoutNodes.map((n) => n.id))
    expect(layoutIds.has('feat_auth')).toBe(true)
    expect(layoutIds.has(subfeaturesContainerNodeId('feat_auth'))).toBe(false)
    expect(layoutIds.has(tasksContainerNodeId('feat_auth'))).toBe(false)
    expect(visible.subfeatureContainersByFeature.has('feat_auth')).toBe(false)
    expect(visible.containersByOwner.has('feat_auth')).toBe(false)
    expect(edges.some((e) => e.source === 'feat_auth' && e.edgeKind === 'subfeatures')).toBe(false)
    expect(edges.some((e) => e.target === tasksContainerNodeId('feat_auth'))).toBe(false)
    // Siblings remain.
    expect(visible.containersByOwner.has('feat_billing')).toBe(true)
  })

  it('collapsing a module hides all descendant features, containers, and edges', () => {
    const { graph, platformId } = collapseFixture()
    const { visible, edges } = visibleEdges(graph, [platformId])
    const layoutIds = new Set(visible.layoutNodes.map((n) => n.id))
    expect(layoutIds.has('feat_auth')).toBe(false)
    expect(layoutIds.has('feat_billing')).toBe(false)
    expect(layoutIds.has(subfeaturesContainerNodeId('feat_auth'))).toBe(false)
    expect(layoutIds.has(tasksContainerNodeId('feat_auth'))).toBe(false)
    expect(layoutIds.has(tasksContainerNodeId('feat_billing'))).toBe(false)
    const moduleGroup = graph.derivedNodes.find((d) => d.derivedKind === 'module-group')!
    expect(layoutIds.has(moduleGroup.id)).toBe(false)
    expect(layoutIds.has(tasksContainerNodeId(moduleGroup.id))).toBe(false)
    expect(edges.some((e) => e.source === platformId)).toBe(false)
    // Other branches remain.
    expect(visible.containersByOwner.has('feat_analytics')).toBe(true)
    expect(visible.foundationNodeId).toBe(FOUNDATION_NODE_ID)
  })

  it('collapsing Foundation hides all technical groups and task containers', () => {
    const { graph } = collapseFixture()
    const { visible, edges } = visibleEdges(graph, [FOUNDATION_NODE_ID])
    const layoutIds = new Set(visible.layoutNodes.map((n) => n.id))
    // The collapsed Foundation node itself stays; descendants disappear.
    expect(layoutIds.has(FOUNDATION_NODE_ID)).toBe(true)
    for (const derived of graph.derivedNodes.filter((d) => d.derivedKind === 'foundation-group')) {
      expect(layoutIds.has(derived.id)).toBe(false)
      expect(layoutIds.has(tasksContainerNodeId(derived.id))).toBe(false)
    }
    expect(visible.containers.some((c) => c.branchKind === 'foundation')).toBe(false)
    expect(edges.some((e) => e.source === FOUNDATION_NODE_ID)).toBe(false)
    expect(visible.containersByOwner.has('feat_auth')).toBe(true)
  })

  it('expanding a branch restores its actual children without mutation', () => {
    const { graph } = collapseFixture()
    const before = graph.containers.map((c) => c.id)
    const collapsed = filterVisibleTaskHierarchyGraph(graph, [FOUNDATION_NODE_ID, 'feat_auth'])
    expect(collapsed.containers.map((c) => c.id)).not.toEqual(before)
    // Pure projection: the source graph is untouched and [] restores everything.
    expect(graph.containers.map((c) => c.id)).toEqual(before)
    const restored = filterVisibleTaskHierarchyGraph(graph, [])
    expect(restored.containers.map((c) => c.id)).toEqual(before)
    expect(restored.subfeatureContainers.map((c) => c.id)).toEqual(
      graph.subfeatureContainers.map((c) => c.id),
    )
    expect(restored.layoutNodes.map((n) => n.id)).toEqual(graph.layoutNodes.map((n) => n.id))
  })
})
