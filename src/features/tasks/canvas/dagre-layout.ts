import dagre from '@dagrejs/dagre'
import type { ImplementationTask, TaskNodePosition } from '@/schemas/task'
import { isValidDependencyGraph } from '../domain/dependency-validation'

export const TASK_NODE_WIDTH = 224
export const TASK_NODE_BASE_HEIGHT = 120

export interface TaskNodeDimension {
  width: number
  height: number
}

/** Wrapped titles need extra vertical room; dimensions stay deterministic. */
export function measureTaskNode(task: ImplementationTask): TaskNodeDimension {
  const titleLines = Math.max(1, Math.ceil(task.title.length / 30))
  const contextLines = task.groupId.length > 24 ? 2 : 1
  return {
    width: TASK_NODE_WIDTH,
    height: TASK_NODE_BASE_HEIGHT + Math.max(0, titleLines - 1) * 17 + (contextLines - 1) * 12,
  }
}

export interface DagreLayoutResult {
  ok: boolean
  positions: Record<string, TaskNodePosition>
  reason?: string
}

/**
 * Dagre returns node centres while React Flow expects top-left coordinates.
 * The conversion is explicit and testable.
 */
export function dagreCenterToTopLeft(
  center: { x: number; y: number },
  dimension: TaskNodeDimension,
): TaskNodePosition {
  return {
    x: center.x - dimension.width / 2,
    y: center.y - dimension.height / 2,
  }
}

export function runTaskDagreLayout(
  tasks: readonly ImplementationTask[],
  projectId: string,
  options: { rankdir?: 'LR' | 'TB'; nodesep?: number; ranksep?: number } = {},
): DagreLayoutResult {
  if (tasks.length === 0) {
    return { ok: true, positions: {} }
  }
  if (!isValidDependencyGraph(tasks, projectId)) {
    return { ok: false, positions: {}, reason: 'Cannot lay out an invalid dependency graph.' }
  }

  const graph = new dagre.graphlib.Graph()
  graph.setGraph({
    rankdir: options.rankdir ?? 'LR',
    nodesep: options.nodesep ?? 40,
    ranksep: options.ranksep ?? 76,
    marginx: 40,
    marginy: 40,
  })
  graph.setDefaultEdgeLabel(() => ({}))

  const dimensions = new Map<string, TaskNodeDimension>()
  for (const task of tasks) {
    const dimension = measureTaskNode(task)
    dimensions.set(task.id, dimension)
    graph.setNode(task.id, { ...dimension })
  }
  const byId = new Map(tasks.map((task) => [task.id, task]))
  for (const task of tasks) {
    for (const prerequisiteId of task.prerequisiteTaskIds) {
      if (byId.has(prerequisiteId)) {
        graph.setEdge(prerequisiteId, task.id, {})
      }
    }
  }

  try {
    dagre.layout(graph)
  } catch {
    return { ok: false, positions: {}, reason: 'Automatic layout could not be calculated.' }
  }

  const positions: Record<string, TaskNodePosition> = {}
  for (const task of tasks) {
    const node = graph.node(task.id) as { x?: number; y?: number } | undefined
    const dimension = dimensions.get(task.id)!
    if (!node || typeof node.x !== 'number' || typeof node.y !== 'number') {
      return { ok: false, positions: {}, reason: 'Layout returned an incomplete result.' }
    }
    const position = dagreCenterToTopLeft({ x: node.x, y: node.y }, dimension)
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
      return { ok: false, positions: {}, reason: 'Layout returned invalid coordinates.' }
    }
    positions[task.id] = position
  }
  return { ok: true, positions }
}

/** Visual-only group anchors; never added to task counts or dependency data. */
export function computePhaseAnchors(
  tasks: readonly ImplementationTask[],
  positions: Record<string, TaskNodePosition>,
): Array<{ groupId: string; x: number }> {
  const anchors = new Map<string, number>()
  for (const task of tasks) {
    const position = positions[task.id]
    if (!position) {
      continue
    }
    const current = anchors.get(task.groupId)
    if (current === undefined || position.x < current) {
      anchors.set(task.groupId, position.x)
    }
  }
  return [...anchors.entries()].map(([groupId, x]) => ({ groupId, x })).sort((a, b) => a.x - b.x)
}
