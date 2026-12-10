import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  type HierarchyLayoutNode,
  type NodeDimensionsMap,
  TASKS_CONTAINER_KIND,
} from '@/features/feature-canvas/layout/elk-layout'
import type { ImplementationTask } from '@/schemas/task'

export const TASKS_CONTAINER_WIDTH = 224
export const MAX_CONTAINER_PREVIEW_TASKS = 3

// Fixed internal metrics of TasksContainerNode; the layout measures from
// these so node heights always match the rendered content.
const CONTAINER_PADDING_Y = 16
const CONTAINER_HEADER_HEIGHT = 14
const PREVIEW_LIST_MARGIN_TOP = 6
const PREVIEW_ROW_HEIGHT = 18
const VIEW_ALL_SECTION_HEIGHT = 27

export function measureTasksContainer(totalCount: number): { width: number; height: number } {
  const visibleRows = Math.min(Math.max(totalCount, 0), MAX_CONTAINER_PREVIEW_TASKS)
  const height =
    CONTAINER_PADDING_Y +
    CONTAINER_HEADER_HEIGHT +
    (visibleRows > 0 ? PREVIEW_LIST_MARGIN_TOP + visibleRows * PREVIEW_ROW_HEIGHT : 0) +
    (totalCount > MAX_CONTAINER_PREVIEW_TASKS ? VIEW_ALL_SECTION_HEIGHT : 0)
  return { width: TASKS_CONTAINER_WIDTH, height }
}

export interface TaskContainerPreviewTask {
  id: string
  displayId: string
  title: string
  status: ImplementationTask['status']
  done: boolean
}

export interface TaskContainerInfo {
  /** Stable canvas node id, unique per owner. */
  id: string
  ownerId: string
  ownerKind: FeatureHierarchyNode['kind']
  ownerTitle: string
  /** All tasks of this owner in canonical workspace order. */
  tasks: ImplementationTask[]
  previewTasks: TaskContainerPreviewTask[]
  doneCount: number
  totalCount: number
}

export interface TaskHierarchyGraph {
  containers: TaskContainerInfo[]
  containersByOwner: Map<string, TaskContainerInfo>
  /** Hierarchy nodes plus Tasks Container pseudo-nodes, ready for layout. */
  layoutNodes: HierarchyLayoutNode[]
  dimensions: NodeDimensionsMap
}

export function tasksContainerNodeId(ownerId: string): string {
  return `tasks:${ownerId}`
}

/**
 * Deterministic primary-owner resolution: the first valid subfeature/feature
 * reference wins (canonical R38.17 ownership); unresolved tasks fall back to
 * the project root instead of being discarded. No historical subfeature
 * association is invented for legacy tasks.
 */
export function resolveTaskOwnerId(
  task: ImplementationTask,
  nodeById: ReadonlyMap<string, FeatureHierarchyNode>,
  projectRootId: string,
): string {
  for (const candidate of [...(task.subfeatureIds ?? []), ...task.featureIds]) {
    if (nodeById.has(candidate)) {
      return candidate
    }
  }
  return projectRootId
}

/**
 * Derives the vertical Task Canvas graph from the confirmed Feature Canvas
 * hierarchy and the canonical task artifact. Pure presentation data: task
 * objects, prerequisites, and hierarchy nodes are never mutated or copied
 * into persistent storage.
 */
export function buildTaskHierarchyGraph(
  hierarchyNodes: readonly FeatureHierarchyNode[],
  tasks: readonly ImplementationTask[],
): TaskHierarchyGraph {
  const nodeById = new Map(hierarchyNodes.map((node) => [node.id, node]))
  const root = hierarchyNodes.find((node) => node.kind === 'project')
  const projectRootId = root?.id ?? 'project'

  const tasksByOwner = new Map<string, ImplementationTask[]>()
  for (const task of tasks) {
    const ownerId = resolveTaskOwnerId(task, nodeById, projectRootId)
    const owned = tasksByOwner.get(ownerId)
    if (owned) {
      owned.push(task)
    } else {
      tasksByOwner.set(ownerId, [task])
    }
  }

  const containers: TaskContainerInfo[] = []
  const containersByOwner = new Map<string, TaskContainerInfo>()
  const dimensions: NodeDimensionsMap = {}

  const buildContainer = (ownerId: string): TaskContainerInfo | null => {
    const owned = tasksByOwner.get(ownerId)
    if (!owned || owned.length === 0) {
      return null
    }
    const owner = nodeById.get(ownerId)
    const container: TaskContainerInfo = {
      id: tasksContainerNodeId(ownerId),
      ownerId,
      ownerKind: owner?.kind ?? 'project',
      ownerTitle: owner?.title ?? 'Project',
      tasks: owned,
      previewTasks: owned.slice(0, MAX_CONTAINER_PREVIEW_TASKS).map((task) => ({
        id: task.id,
        displayId: task.displayId,
        title: task.title,
        status: task.status,
        done: task.status === 'Done',
      })),
      doneCount: owned.filter((task) => task.status === 'Done').length,
      totalCount: owned.length,
    }
    containersByOwner.set(ownerId, container)
    dimensions[container.id] = measureTasksContainer(container.totalCount)
    return container
  }

  // Emit containers in hierarchy order; an unresolved project container
  // (no project root in the hierarchy) comes last.
  const emittedOwnerIds = new Set<string>()
  const emit = (ownerId: string) => {
    if (emittedOwnerIds.has(ownerId)) {
      return
    }
    const container = buildContainer(ownerId)
    if (container) {
      containers.push(container)
      emittedOwnerIds.add(ownerId)
    }
  }
  for (const node of hierarchyNodes) {
    emit(node.id)
  }
  emit(projectRootId)

  const layoutNodes: HierarchyLayoutNode[] = [
    ...hierarchyNodes.map((node) => ({
      id: node.id,
      kind: node.kind,
      parentId: node.parentId,
      order: node.order,
    })),
    ...containers.map((container) => ({
      id: container.id,
      kind: TASKS_CONTAINER_KIND,
      parentId: container.ownerId,
      order: 0,
    })),
  ]

  return { containers, containersByOwner, layoutNodes, dimensions }
}
