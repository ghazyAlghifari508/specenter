import type {
  FeatureHierarchyNode,
  FeaturePriority,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  type HierarchyLayoutNode,
  type NodeDimensionsMap,
  SUBFEATURES_CONTAINER_KIND,
  TASKS_CONTAINER_KIND,
} from '@/features/feature-canvas/layout/elk-layout'
import type { ImplementationTask } from '@/schemas/task'

export const TASKS_CONTAINER_WIDTH = 224
export const SUBFEATURES_CONTAINER_WIDTH = 224
export const MAX_CONTAINER_PREVIEW_TASKS = 3

// Fixed internal metrics shared by TasksContainerNode and
// SubfeaturesContainerNode; the layout measures from these so node heights
// always match the rendered content.
const CONTAINER_PADDING_Y = 16
const CONTAINER_HEADER_HEIGHT = 14
const PREVIEW_LIST_MARGIN_TOP = 6
const PREVIEW_ROW_HEIGHT = 18
const VIEW_ALL_SECTION_HEIGHT = 27

function measureContainer(width: number, totalCount: number): { width: number; height: number } {
  const visibleRows = Math.min(Math.max(totalCount, 0), MAX_CONTAINER_PREVIEW_TASKS)
  const height =
    CONTAINER_PADDING_Y +
    CONTAINER_HEADER_HEIGHT +
    (visibleRows > 0 ? PREVIEW_LIST_MARGIN_TOP + visibleRows * PREVIEW_ROW_HEIGHT : 0) +
    (totalCount > MAX_CONTAINER_PREVIEW_TASKS ? VIEW_ALL_SECTION_HEIGHT : 0)
  return { width, height }
}

export function measureTasksContainer(totalCount: number): { width: number; height: number } {
  return measureContainer(TASKS_CONTAINER_WIDTH, totalCount)
}

export function measureSubfeaturesContainer(totalCount: number): { width: number; height: number } {
  return measureContainer(SUBFEATURES_CONTAINER_WIDTH, totalCount)
}

export interface TaskContainerPreviewTask {
  id: string
  displayId: string
  title: string
  status: ImplementationTask['status']
  done: boolean
  /** Canonical direct owner (feature or subfeature) of this task. */
  directOwnerId: string
  directOwnerTitle: string
}

export interface TaskContainerInfo {
  /** Stable canvas node id, unique per branch owner. */
  id: string
  ownerId: string
  ownerKind: FeatureHierarchyNode['kind']
  ownerTitle: string
  /**
   * Complete aggregated branch collection in canonical workspace order:
   * feature-direct tasks plus every subfeature-owned task of that feature
   * (or the module/project-level collection for those branch owners).
   * Each task appears in exactly one container.
   */
  tasks: ImplementationTask[]
  previewTasks: TaskContainerPreviewTask[]
  doneCount: number
  totalCount: number
}

export interface SubfeaturePreviewItem {
  id: string
  title: string
  priority: FeaturePriority | null
}

export interface SubfeatureContainerInfo {
  /** Stable canvas node id, unique per feature. */
  id: string
  featureId: string
  featureTitle: string
  /** All confirmed subfeatures of the feature in canonical order. */
  subfeatures: SubfeaturePreviewItem[]
  previewSubfeatures: SubfeaturePreviewItem[]
  totalCount: number
}

export interface TaskHierarchyGraph {
  containers: TaskContainerInfo[]
  containersByOwner: Map<string, TaskContainerInfo>
  /** One grouped Subfeatures Container per feature that has subfeatures. */
  subfeatureContainers: SubfeatureContainerInfo[]
  subfeatureContainersByFeature: Map<string, SubfeatureContainerInfo>
  /** Hierarchy nodes (subfeatures grouped away) plus container pseudo-nodes. */
  layoutNodes: HierarchyLayoutNode[]
  dimensions: NodeDimensionsMap
}

export function tasksContainerNodeId(ownerId: string): string {
  return `tasks:${ownerId}`
}

export function subfeaturesContainerNodeId(featureId: string): string {
  return `subfeatures:${featureId}`
}

export interface TaskDirectOwner {
  id: string
  kind: FeatureHierarchyNode['kind']
  title: string
}

/**
 * First valid canonical owner reference (subfeatures before features, in
 * declared order). Drill-down surfaces use this to keep showing whether a
 * task is feature-direct or belongs to a specific subfeature, even though
 * the canvas aggregates tasks per feature branch.
 */
export function resolveTaskDirectOwner(
  task: ImplementationTask,
  nodeById: ReadonlyMap<string, FeatureHierarchyNode>,
): TaskDirectOwner | null {
  for (const candidate of [...(task.subfeatureIds ?? []), ...task.featureIds]) {
    const node = nodeById.get(candidate)
    if (node) {
      return { id: node.id, kind: node.kind, title: node.title }
    }
  }
  return null
}

/**
 * Branch-owner resolution: subfeature-owned tasks aggregate into their
 * parent feature's branch; feature-, module-, and project-owned tasks stay
 * at that level. Unresolved legacy tasks fall back to the project root
 * instead of being discarded. No historical association is invented.
 */
export function resolveTaskBranchOwnerId(
  task: ImplementationTask,
  nodeById: ReadonlyMap<string, FeatureHierarchyNode>,
  projectRootId: string,
): string {
  for (const candidate of [...(task.subfeatureIds ?? []), ...task.featureIds]) {
    const node = nodeById.get(candidate)
    if (!node) {
      continue
    }
    if (node.kind === 'subfeature') {
      const parent = node.parentId ? nodeById.get(node.parentId) : undefined
      if (parent?.kind === 'feature') {
        return parent.id
      }
      continue
    }
    return node.id
  }
  return projectRootId
}

function sortByOrder(a: FeatureHierarchyNode, b: FeatureHierarchyNode): number {
  return a.order - b.order || a.id.localeCompare(b.id)
}

/**
 * Derives the vertical Task Canvas graph from the confirmed Feature Canvas
 * hierarchy and the canonical task artifact. Pure presentation data: task
 * objects, prerequisites, and hierarchy nodes are never mutated or copied
 * into persistent storage. Individual subfeatures are grouped into one
 * compact Subfeatures Container per feature, and each feature branch owns
 * exactly one aggregated Tasks Container (direct + subfeature tasks).
 */
export function buildTaskHierarchyGraph(
  hierarchyNodes: readonly FeatureHierarchyNode[],
  tasks: readonly ImplementationTask[],
): TaskHierarchyGraph {
  const nodeById = new Map(hierarchyNodes.map((node) => [node.id, node]))
  const root = hierarchyNodes.find((node) => node.kind === 'project')
  const projectRootId = root?.id ?? 'project'

  interface BranchEntry {
    task: ImplementationTask
    direct: TaskDirectOwner | null
  }
  const tasksByBranchOwner = new Map<string, BranchEntry[]>()
  for (const task of tasks) {
    const ownerId = resolveTaskBranchOwnerId(task, nodeById, projectRootId)
    const entry: BranchEntry = { task, direct: resolveTaskDirectOwner(task, nodeById) }
    const owned = tasksByBranchOwner.get(ownerId)
    if (owned) {
      owned.push(entry)
    } else {
      tasksByBranchOwner.set(ownerId, [entry])
    }
  }

  const containers: TaskContainerInfo[] = []
  const containersByOwner = new Map<string, TaskContainerInfo>()
  const dimensions: NodeDimensionsMap = {}

  const buildContainer = (ownerId: string): TaskContainerInfo | null => {
    const entries = tasksByBranchOwner.get(ownerId)
    if (!entries || entries.length === 0) {
      return null
    }
    const owner = nodeById.get(ownerId)
    const fallbackDirect: TaskDirectOwner = {
      id: ownerId,
      kind: owner?.kind ?? 'project',
      title: owner?.title ?? 'Project',
    }
    const ownedTasks = entries.map((entry) => entry.task)
    const container: TaskContainerInfo = {
      id: tasksContainerNodeId(ownerId),
      ownerId,
      ownerKind: owner?.kind ?? 'project',
      ownerTitle: owner?.title ?? 'Project',
      tasks: ownedTasks,
      previewTasks: entries.slice(0, MAX_CONTAINER_PREVIEW_TASKS).map((entry) => {
        const direct = entry.direct ?? fallbackDirect
        return {
          id: entry.task.id,
          displayId: entry.task.displayId,
          title: entry.task.title,
          status: entry.task.status,
          done: entry.task.status === 'Done',
          directOwnerId: direct.id,
          directOwnerTitle: direct.title,
        }
      }),
      doneCount: ownedTasks.filter((task) => task.status === 'Done').length,
      totalCount: ownedTasks.length,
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
    if (node.kind === 'subfeature') {
      continue
    }
    emit(node.id)
  }
  emit(projectRootId)

  const subfeatureContainers: SubfeatureContainerInfo[] = []
  const subfeatureContainersByFeature = new Map<string, SubfeatureContainerInfo>()
  for (const node of hierarchyNodes) {
    if (node.kind !== 'feature') {
      continue
    }
    const subs = hierarchyNodes
      .filter((candidate) => candidate.kind === 'subfeature' && candidate.parentId === node.id)
      .sort(sortByOrder)
    if (subs.length === 0) {
      continue
    }
    const items: SubfeaturePreviewItem[] = subs.map((sub) => ({
      id: sub.id,
      title: sub.title,
      priority: sub.priority,
    }))
    const container: SubfeatureContainerInfo = {
      id: subfeaturesContainerNodeId(node.id),
      featureId: node.id,
      featureTitle: node.title,
      subfeatures: items,
      previewSubfeatures: items.slice(0, MAX_CONTAINER_PREVIEW_TASKS),
      totalCount: items.length,
    }
    subfeatureContainers.push(container)
    subfeatureContainersByFeature.set(node.id, container)
    dimensions[container.id] = measureSubfeaturesContainer(container.totalCount)
  }

  const layoutNodes: HierarchyLayoutNode[] = [
    ...hierarchyNodes
      .filter((node) => node.kind !== 'subfeature')
      .map((node) => ({
        id: node.id,
        kind: node.kind,
        parentId: node.parentId,
        order: node.order,
      })),
    ...subfeatureContainers.map((container) => ({
      id: container.id,
      kind: SUBFEATURES_CONTAINER_KIND,
      parentId: container.featureId,
      order: 0,
    })),
    ...containers.map((container) => ({
      id: container.id,
      kind: TASKS_CONTAINER_KIND,
      parentId: container.ownerId,
      order: 0,
    })),
  ]

  return {
    containers,
    containersByOwner,
    subfeatureContainers,
    subfeatureContainersByFeature,
    layoutNodes,
    dimensions,
  }
}
