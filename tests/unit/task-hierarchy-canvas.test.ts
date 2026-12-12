import { describe, expect, it } from 'vitest'
import {
  NODE_DIMENSIONS_BY_KIND,
  type FeatureHierarchyNode,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeHierarchyLayoutPositions } from '@/features/feature-canvas/layout/elk-layout'
import type { ImplementationTask } from '@/schemas/task'
import {
  buildTaskHierarchyGraph,
  measureSubfeaturesContainer,
  measureTasksContainer,
  resolveTaskBranchOwnerId,
  subfeaturesContainerNodeId,
  tasksContainerNodeId,
} from '@/features/tasks/canvas/task-hierarchy-graph'
import { computeTaskCanvasLayoutPositions } from '@/features/tasks/canvas/task-canvas-layout'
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
    expect(graph.containersByOwner.get(rootId)!.tasks.map((t) => t.id)).toEqual(['t5'])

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
    const { nodes, signInId } = hierarchyFixture()
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const task = makeTask({
      id: 'owned',
      featureIds: ['feat_auth'],
      subfeatureIds: [signInId, 'missing_sub'],
    })
    expect(resolveTaskBranchOwnerId(task, nodeById, 'proj_tasks_root')).toBe('feat_auth')

    const directTask = makeTask({ id: 'direct', featureIds: ['feat_auth'] })
    expect(resolveTaskBranchOwnerId(directTask, nodeById, 'proj_tasks_root')).toBe('feat_auth')

    const platformId = nodes.find((node) => node.title === 'Platform')!.id
    const moduleTask = makeTask({ id: 'mod', featureIds: [platformId] })
    expect(resolveTaskBranchOwnerId(moduleTask, nodeById, 'proj_tasks_root')).toBe(platformId)

    const legacyTask = makeTask({ id: 'legacy', featureIds: ['gone'] })
    expect(resolveTaskBranchOwnerId(legacyTask, nodeById, 'proj_tasks_root')).toBe(
      'proj_tasks_root',
    )
  })

  it('falls back unresolved legacy tasks to the project container without losing them', () => {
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
    const project = graph.containersByOwner.get(rootId)!
    expect(project.ownerKind).toBe('project')
    expect(project.tasks.map((t) => t.id)).toEqual(['legacy_missing', 'foundation'])
    expect(graph.containers.filter((c) => c.ownerId === rootId)).toHaveLength(1)
  })

  it('renders a standalone project container when the hierarchy is empty', () => {
    const graph = buildTaskHierarchyGraph([], [makeTask({ id: 'solo', featureIds: ['gone'] })])
    expect(graph.containers).toHaveLength(1)
    expect(graph.containers[0]).toMatchObject({
      id: 'tasks:project',
      ownerId: 'project',
      ownerKind: 'project',
      ownerTitle: 'Project',
      totalCount: 1,
    })
    const positions = computeTaskCanvasLayoutPositions(graph.layoutNodes, graph.dimensions)
    expect(positions['tasks:project']).toBeDefined()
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

  it('lays out independent side-by-side feature branches with no overlapping nodes', () => {
    const { nodes, rootId, signInId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 'root_task', featureIds: [] }),
      makeTask({ id: 'mod_task', featureIds: [nodes.find((n) => n.kind === 'module')!.id] }),
      makeTask({ id: 'direct', featureIds: ['feat_auth'] }),
      makeTask({ id: 'sign1', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
      makeTask({ id: 'bill1', featureIds: ['feat_billing'] }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    const positions = computeTaskCanvasLayoutPositions(graph.layoutNodes, graph.dimensions)
    expect(computeTaskCanvasLayoutPositions(graph.layoutNodes, graph.dimensions)).toEqual(positions)

    const dimensionOf = (node: FeatureHierarchyNode | { id: string; kind: string }) =>
      graph.dimensions[node.id] ??
      NODE_DIMENSIONS_BY_KIND[node.kind as keyof typeof NODE_DIMENSIONS_BY_KIND]
    const rect = (id: string) => {
      const pos = positions[id]!
      const dim = dimensionOf(graph.layoutNodes.find((n) => n.id === id)!)
      return { x: pos.x, y: pos.y, width: dim.width, height: dim.height }
    }

    // Every parent sits strictly above each child (vertical top-to-bottom flow).
    for (const node of graph.layoutNodes) {
      if (!node.parentId) continue
      const parent = positions[node.parentId]
      const child = positions[node.id]
      expect(parent, `missing parent ${node.parentId}`).toBeDefined()
      expect(child, `missing child ${node.id}`).toBeDefined()
      expect(child!.y).toBeGreaterThan(parent!.y)
    }

    const rects = graph.layoutNodes.map((node) => ({ id: node.id, ...rect(node.id) }))
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        expect(rectsOverlap(rects[i]!, rects[j]!)).toBe(false)
      }
    }

    const platformId = nodes.find((node) => node.title === 'Platform')!.id
    const subContainerId = subfeaturesContainerNodeId('feat_auth')
    const authTasksId = tasksContainerNodeId('feat_auth')
    const billingTasksId = tasksContainerNodeId('feat_billing')
    const moduleTasksId = tasksContainerNodeId(platformId)
    const projectTasksId = tasksContainerNodeId(rootId)

    // Exactly one grouped subfeatures container, stacked feature -> subs -> tasks.
    expect(graph.layoutNodes.filter((n) => n.kind === 'subfeatures-container')).toHaveLength(1)
    expect(positions[subContainerId]!.y).toBeGreaterThan(positions['feat_auth']!.y)
    expect(positions[authTasksId]!.y).toBeGreaterThan(positions[subContainerId]!.y)
    // Billing has no subfeatures: its tasks container sits directly below it.
    expect(positions[billingTasksId]!.y).toBeGreaterThan(positions['feat_billing']!.y)

    // Sibling features share one baseline; branch bands are horizontally disjoint.
    expect(positions['feat_billing']!.y).toBe(positions['feat_auth']!.y)
    const authRight = Math.max(
      ...['feat_auth', subContainerId, authTasksId].map((id) => rect(id).x + rect(id).width),
    )
    const billingLeft = Math.min(...['feat_billing', billingTasksId].map((id) => rect(id).x))
    expect(authRight).toBeLessThanOrEqual(billingLeft)

    // Module-level tasks form their own column before the features, never between them.
    expect(rect(moduleTasksId).x).toBeLessThan(rect('feat_auth').x)
    // Project-level tasks form their own supporting branch before the modules.
    expect(rect(projectTasksId).x).toBeLessThan(rect(platformId).x)

    // Module centered over its complete branch arrangement.
    const platformRects = [
      platformId,
      moduleTasksId,
      'feat_auth',
      subContainerId,
      authTasksId,
      'feat_billing',
      billingTasksId,
    ].map((id) => rect(id))
    const platformLeft = Math.min(...platformRects.map((r) => r.x))
    const platformRight = Math.max(...platformRects.map((r) => r.x + r.width))
    const moduleCenter = rect(platformId).x + rect(platformId).width / 2
    expect(Math.abs(moduleCenter - (platformLeft + platformRight) / 2)).toBeLessThanOrEqual(2)

    // Project root centered above the complete arrangement.
    const allRects = graph.layoutNodes.filter((n) => n.id !== rootId).map((n) => rect(n.id))
    const totalLeft = Math.min(...allRects.map((r) => r.x))
    const totalRight = Math.max(...allRects.map((r) => r.x + r.width))
    const rootCenter = rect(rootId).x + rect(rootId).width / 2
    expect(Math.abs(rootCenter - (totalLeft + totalRight) / 2)).toBeLessThanOrEqual(2)
    expect(positions[rootId]).toBeDefined()
  })

  it('keeps the original Feature Canvas sequential layout unchanged', () => {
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
    // Feature Canvas still stacks siblings sequentially in one centered column.
    expect(positions[billing.id]!.y).toBeGreaterThan(positions[signIn.id]!.y)
    expect(positions[billing.id]!.x).toBe(positions['feat_auth']!.x)
  })
})
