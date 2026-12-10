import { describe, expect, it } from 'vitest'
import {
  NODE_DIMENSIONS_BY_KIND,
  type FeatureHierarchyNode,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeHierarchyLayoutPositions } from '@/features/feature-canvas/layout/elk-layout'
import type { ImplementationTask } from '@/schemas/task'
import {
  buildTaskHierarchyGraph,
  measureTasksContainer,
  resolveTaskOwnerId,
  tasksContainerNodeId,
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
  it('assigns every task to exactly one container across multiple modules', () => {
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

    const signIn = graph.containersByOwner.get(signInId)!
    expect(signIn.ownerTitle).toBe('Sign in')
    expect(signIn.doneCount).toBe(1)
    expect(signIn.totalCount).toBe(1)
    expect(graph.containersByOwner.get('feat_auth')!.tasks.map((t) => t.id)).toEqual(['t2'])
    expect(graph.containersByOwner.get(rootId)!.tasks.map((t) => t.id)).toEqual(['t5'])

    const ids = graph.containers.map((container) => container.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain(tasksContainerNodeId('feat_billing'))
  })

  it('keeps feature-direct and subfeature tasks in separate containers', () => {
    const { nodes, signInId, sessionsId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 'direct', featureIds: ['feat_auth'] }),
      makeTask({ id: 'sign1', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
      makeTask({ id: 'sess1', featureIds: ['feat_auth'], subfeatureIds: [sessionsId], status: 'Done' }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    expect(graph.containersByOwner.get('feat_auth')!.totalCount).toBe(1)
    expect(graph.containersByOwner.get(signInId)!.totalCount).toBe(1)
    const sessions = graph.containersByOwner.get(sessionsId)!
    expect(sessions.doneCount).toBe(1)
    expect(sessions.previewTasks[0]).toMatchObject({ id: 'sess1', done: true, status: 'Done' })
  })

  it('prefers the first valid subfeature over the feature as primary owner', () => {
    const { nodes, signInId } = hierarchyFixture()
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const task = makeTask({
      id: 'owned',
      featureIds: ['feat_auth'],
      subfeatureIds: [signInId, 'missing_sub'],
    })
    expect(resolveTaskOwnerId(task, nodeById, 'proj_tasks_root')).toBe(signInId)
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
    const positions = computeHierarchyLayoutPositions(graph.layoutNodes, graph.dimensions)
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

  it('creates no containers without tasks', () => {
    const { nodes } = hierarchyFixture()
    const graph = buildTaskHierarchyGraph(nodes, [])
    expect(graph.containers).toEqual([])
    expect(graph.layoutNodes.map((node) => node.id)).toEqual(nodes.map((node) => node.id))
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

  it('lays out a deterministic vertical hierarchy with no overlapping nodes', () => {
    const { nodes, rootId, signInId } = hierarchyFixture()
    const tasks = [
      makeTask({ id: 'root_task', featureIds: [] }),
      makeTask({ id: 'mod_task', featureIds: [nodes.find((n) => n.kind === 'module')!.id] }),
      makeTask({ id: 'direct', featureIds: ['feat_auth'] }),
      makeTask({ id: 'sign1', featureIds: ['feat_auth'], subfeatureIds: [signInId] }),
      makeTask({ id: 'bill1', featureIds: ['feat_billing'] }),
    ]
    const graph = buildTaskHierarchyGraph(nodes, tasks)
    const positions = computeHierarchyLayoutPositions(graph.layoutNodes, graph.dimensions)
    const positionsAgain = computeHierarchyLayoutPositions(graph.layoutNodes, graph.dimensions)
    expect(positionsAgain).toEqual(positions)

    const dimensionOf = (node: FeatureHierarchyNode | { id: string; kind: string }) =>
      graph.dimensions[node.id] ??
      NODE_DIMENSIONS_BY_KIND[node.kind as keyof typeof NODE_DIMENSIONS_BY_KIND]

    // Every parent sits strictly above each child (vertical top-to-bottom flow).
    for (const node of graph.layoutNodes) {
      if (!node.parentId) continue
      const parent = positions[node.parentId]
      const child = positions[node.id]
      expect(parent, `missing parent ${node.parentId}`).toBeDefined()
      expect(child, `missing child ${node.id}`).toBeDefined()
      expect(child!.y).toBeGreaterThan(parent!.y)
    }

    const rects = graph.layoutNodes.map((node) => {
      const dim = dimensionOf(node)
      const pos = positions[node.id]!
      return { id: node.id, x: pos.x, y: pos.y, width: dim.width, height: dim.height }
    })
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        expect(rectsOverlap(rects[i]!, rects[j]!)).toBe(false)
      }
    }
    expect(positions[rootId]).toBeDefined()
  })
})
