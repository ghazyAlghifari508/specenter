import {
  NODE_DIMENSIONS_BY_KIND,
  type FeatureHierarchyNode,
  type NodePosition,
} from '../domain/hierarchy-schema'
import type { ELK } from 'elkjs/lib/elk-api'

export interface NodeDimensions {
  width: number
  height: number
}

export type NodeDimensionsMap = Record<string, NodeDimensions>

export type HierarchyLayoutNode = {
  id: string
  kind: string
  parentId: string | null
  order: number
}

export const TASKS_CONTAINER_KIND = 'tasks-container'
export const SUBFEATURES_CONTAINER_KIND = 'subfeatures-container'

/**
 * Shared hierarchy layout engine for Feature Canvas and Task Canvas.
 *
 * Modeled on the Everythings Vibe whiteboard layout: fixed columns flow
 * left → right (project, module, feature, subfeatures container, tasks
 * container), sibling feature branches stack as independent vertical rows,
 * and every member of a branch is vertically centered inside its branch
 * band. Band heights are derived from the actual rendered dimensions of the
 * nodes in the branch, so the arrangement is deterministic for a given
 * hierarchy + collections and never overlaps.
 */

const LEVEL_GAP_X = 80
const SIBLING_GAP_Y = 24
const MODULE_GAP_Y = 48
const ORIGIN_X = 40
const ORIGIN_Y = 40
/** Rows for canonical subfeatures placed inside their synthesized container. */
const SUBFEATURE_ROW_STRIDE = 36
const SUBFEATURE_ROWS_OFFSET_Y = 36

export const TASKS_CONTAINER_WIDTH = 224
export const SUBFEATURES_CONTAINER_WIDTH = 224
export const MAX_CONTAINER_PREVIEW_TASKS = 3

const CONTAINER_PADDING_Y = 16
const CONTAINER_HEADER_HEIGHT = 14
const CONTAINER_PREVIEW_MARGIN_TOP = 6
const CONTAINER_PREVIEW_ROW_HEIGHT = 18
const CONTAINER_VIEW_ALL_SECTION_HEIGHT = 27

function measureContainer(width: number, rowCount: number): NodeDimensions {
  const visibleRows = Math.max(0, Math.min(rowCount, MAX_CONTAINER_PREVIEW_TASKS))
  const height =
    CONTAINER_PADDING_Y +
    CONTAINER_HEADER_HEIGHT +
    (rowCount > 0 ? CONTAINER_PREVIEW_MARGIN_TOP + visibleRows * CONTAINER_PREVIEW_ROW_HEIGHT : 0) +
    (rowCount > MAX_CONTAINER_PREVIEW_TASKS ? CONTAINER_VIEW_ALL_SECTION_HEIGHT : 0)
  return { width, height }
}

export function measureTasksContainer(taskCount: number): NodeDimensions {
  return measureContainer(TASKS_CONTAINER_WIDTH, taskCount)
}

export function measureSubfeaturesContainer(subfeatureCount: number): NodeDimensions {
  return measureContainer(SUBFEATURES_CONTAINER_WIDTH, subfeatureCount)
}

export function tasksContainerNodeId(ownerId: string): string {
  return `tasks:${ownerId}`
}

export function subfeaturesContainerNodeId(featureId: string): string {
  return `subfeatures:${featureId}`
}

function getDimension(node: HierarchyLayoutNode, dimensions?: NodeDimensionsMap): NodeDimensions {
  const measured = dimensions?.[node.id]
  if (measured) {
    return measured
  }
  const byKind = NODE_DIMENSIONS_BY_KIND[node.kind as keyof typeof NODE_DIMENSIONS_BY_KIND]
  if (byKind) {
    return byKind
  }
  if (node.kind === TASKS_CONTAINER_KIND) {
    return measureTasksContainer(0)
  }
  if (node.kind === SUBFEATURES_CONTAINER_KIND) {
    return measureSubfeaturesContainer(0)
  }
  return { width: 176, height: 56 }
}

function sortByOrder<T extends HierarchyLayoutNode>(nodes: readonly T[]): T[] {
  return [...nodes].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

function childrenOfKind<T extends HierarchyLayoutNode>(
  nodes: readonly T[],
  parentId: string,
  kind: string,
): T[] {
  return sortByOrder(nodes.filter((node) => node.parentId === parentId && node.kind === kind))
}

function centeredY(bandTop: number, bandHeight: number, nodeHeight: number): number {
  return Math.round(bandTop + (bandHeight - nodeHeight) / 2)
}

interface FeatureBranchPlan {
  feature: HierarchyLayoutNode
  /** Explicit subfeatures container pseudo-node, when the projection provides one. */
  subContainer: HierarchyLayoutNode | null
  /** Canonical subfeatures grouped into the container (feature-canvas projection). */
  canonicalSubfeatures: HierarchyLayoutNode[]
  tasksContainer: HierarchyLayoutNode | null
  bandHeight: number
}

export function computeHierarchyLayoutPositions(
  nodes: readonly HierarchyLayoutNode[],
  dimensions?: NodeDimensionsMap,
): Record<string, NodePosition> {
  const positions: Record<string, NodePosition> = {}
  if (nodes.length === 0) {
    return positions
  }

  const root = sortByOrder(nodes.filter((node) => node.kind === 'project'))[0]
  if (!root) {
    return computeRootlessFallbackPositions(nodes, dimensions)
  }

  const modules = childrenOfKind(nodes, root.id, 'module')
  const projectTasksContainers = childrenOfKind(nodes, root.id, TASKS_CONTAINER_KIND)

  const dimOf = (node: HierarchyLayoutNode) => getDimension(node, dimensions)

  // Column widths derive from the widest member of each level present in the
  // projection; container columns use their measured widths.
  const maxWidthOf = (levelNodes: readonly HierarchyLayoutNode[], fallback: number) =>
    levelNodes.length > 0 ? Math.max(...levelNodes.map((node) => dimOf(node).width)) : fallback

  const moduleWidth = maxWidthOf(modules, NODE_DIMENSIONS_BY_KIND.module.width)
  const featureWidth = maxWidthOf(
    nodes.filter((node) => node.kind === 'feature'),
    NODE_DIMENSIONS_BY_KIND.feature.width,
  )
  const subfeatureColumnWidth = Math.max(
    ...nodes
      .filter((node) => node.kind === SUBFEATURES_CONTAINER_KIND)
      .map((node) => dimOf(node).width)
      .concat(nodes.some((node) => node.kind === 'subfeature') ? [SUBFEATURES_CONTAINER_WIDTH] : [])
      .concat([0]),
  )

  const projectX = ORIGIN_X
  const moduleX = projectX + dimOf(root).width + LEVEL_GAP_X
  const featureX = moduleX + moduleWidth + LEVEL_GAP_X
  const subfeaturesX = featureX + featureWidth + LEVEL_GAP_X
  const tasksX =
    subfeaturesX + (subfeatureColumnWidth > 0 ? subfeatureColumnWidth : featureWidth) + LEVEL_GAP_X

  const placed = new Set<string>([root.id])

  const planFeatureBranch = (feature: HierarchyLayoutNode): FeatureBranchPlan => {
    const explicitSubContainer =
      childrenOfKind(nodes, feature.id, SUBFEATURES_CONTAINER_KIND)[0] ?? null
    const canonicalSubfeatures = explicitSubContainer
      ? []
      : childrenOfKind(nodes, feature.id, 'subfeature')
    const tasksContainer = childrenOfKind(nodes, feature.id, TASKS_CONTAINER_KIND)[0] ?? null

    const subHeight = explicitSubContainer
      ? dimOf(explicitSubContainer).height
      : canonicalSubfeatures.length > 0
        ? (dimensions?.[subfeaturesContainerNodeId(feature.id)]?.height ??
          measureSubfeaturesContainer(canonicalSubfeatures.length).height)
        : 0
    const bandHeight = Math.max(
      dimOf(feature).height,
      subHeight,
      tasksContainer ? dimOf(tasksContainer).height : 0,
    )
    return {
      feature,
      subContainer: explicitSubContainer,
      canonicalSubfeatures,
      tasksContainer,
      bandHeight,
    }
  }

  const placeFeatureBranch = (plan: FeatureBranchPlan, bandTop: number) => {
    const { feature, subContainer, canonicalSubfeatures, tasksContainer, bandHeight } = plan
    const featureDim = dimOf(feature)
    positions[feature.id] = {
      x: featureX,
      y: centeredY(bandTop, bandHeight, featureDim.height),
    }
    placed.add(feature.id)

    if (subContainer) {
      const subDim = dimOf(subContainer)
      positions[subContainer.id] = {
        x: subfeaturesX,
        y: centeredY(bandTop, bandHeight, subDim.height),
      }
      placed.add(subContainer.id)
    } else if (canonicalSubfeatures.length > 0) {
      const containerId = subfeaturesContainerNodeId(feature.id)
      const containerDim =
        dimensions?.[containerId] ?? measureSubfeaturesContainer(canonicalSubfeatures.length)
      const containerY = centeredY(bandTop, bandHeight, containerDim.height)
      positions[containerId] = { x: subfeaturesX, y: containerY }
      canonicalSubfeatures.forEach((subfeature, index) => {
        positions[subfeature.id] = {
          x: subfeaturesX,
          y: containerY + SUBFEATURE_ROWS_OFFSET_Y + index * SUBFEATURE_ROW_STRIDE,
        }
        placed.add(subfeature.id)
      })
    }

    if (tasksContainer) {
      const tasksDim = dimOf(tasksContainer)
      positions[tasksContainer.id] = {
        x: tasksX,
        y: centeredY(bandTop, bandHeight, tasksDim.height),
      }
      placed.add(tasksContainer.id)
    }
  }

  const placeSupportingTasksRow = (container: HierarchyLayoutNode, bandTop: number): number => {
    const tasksDim = dimOf(container)
    positions[container.id] = {
      x: tasksX,
      y: centeredY(bandTop, tasksDim.height, tasksDim.height),
    }
    placed.add(container.id)
    return tasksDim.height
  }

  let cursorY = ORIGIN_Y

  // Project-level tasks get their own supporting row above the module bands,
  // attached to the project column flow at the tasks column.
  for (const container of projectTasksContainers) {
    cursorY += placeSupportingTasksRow(container, cursorY) + MODULE_GAP_Y
  }

  for (const moduleNode of modules) {
    const moduleTasksContainers = childrenOfKind(nodes, moduleNode.id, TASKS_CONTAINER_KIND)
    const features = childrenOfKind(nodes, moduleNode.id, 'feature')
    const featurePlans = features.map(planFeatureBranch)

    const rowHeights: number[] = []
    for (const container of moduleTasksContainers) {
      rowHeights.push(dimOf(container).height)
    }
    for (const plan of featurePlans) {
      rowHeights.push(plan.bandHeight)
    }
    const rowGapCount = Math.max(0, rowHeights.length - 1)
    const moduleBandHeight =
      rowHeights.reduce((sum, height) => sum + height, 0) + rowGapCount * SIBLING_GAP_Y
    const moduleDim = dimOf(moduleNode)
    const effectiveBandHeight = Math.max(moduleBandHeight, moduleDim.height)

    positions[moduleNode.id] = {
      x: moduleX,
      y: centeredY(cursorY, effectiveBandHeight, moduleDim.height),
    }
    placed.add(moduleNode.id)

    let rowY = cursorY
    for (const container of moduleTasksContainers) {
      placeSupportingTasksRow(container, rowY)
      rowY += dimOf(container).height + SIBLING_GAP_Y
    }
    for (const plan of featurePlans) {
      placeFeatureBranch(plan, rowY)
      rowY += plan.bandHeight + SIBLING_GAP_Y
    }

    cursorY += effectiveBandHeight + MODULE_GAP_Y
  }

  const totalHeight = Math.max(0, cursorY - MODULE_GAP_Y - ORIGIN_Y)
  const rootDim = dimOf(root)
  positions[root.id] = {
    x: projectX,
    y: Math.round(ORIGIN_Y + totalHeight / 2 - rootDim.height / 2),
  }

  // Anything not reachable from the root (orphans, invalid parents) is parked
  // in a row below the arrangement instead of being dropped or overlapped.
  const orphans = sortByOrder(
    nodes.filter((node) => !placed.has(node.id) && node.kind !== 'project'),
  )
  let orphanX = ORIGIN_X
  const orphanY = ORIGIN_Y + totalHeight + SIBLING_GAP_Y * 2
  for (const orphan of orphans) {
    positions[orphan.id] = { x: orphanX, y: orphanY }
    orphanX += dimOf(orphan).width + LEVEL_GAP_X
  }

  return positions
}

function computeRootlessFallbackPositions(
  nodes: readonly HierarchyLayoutNode[],
  dimensions?: NodeDimensionsMap,
): Record<string, NodePosition> {
  const positions: Record<string, NodePosition> = {}
  let y = ORIGIN_Y
  for (const node of sortByOrder(nodes)) {
    positions[node.id] = { x: ORIGIN_X, y }
    y += getDimension(node, dimensions).height + SIBLING_GAP_Y
  }
  return positions
}

export async function runElkHierarchyLayout(
  elk: ELK,
  nodes: readonly FeatureHierarchyNode[],
  dimensions?: NodeDimensionsMap,
): Promise<Record<string, NodePosition>> {
  if (nodes.length === 0) {
    return {}
  }
  const hasRoot = nodes.some((node) => node.kind === 'project')
  if (hasRoot) {
    return computeHierarchyLayoutPositions(nodes, dimensions)
  }

  // Rootless preview sets (no project node) keep the ELK layered fallback.
  const children = nodes.map((node) => ({
    id: node.id,
    width: NODE_DIMENSIONS_BY_KIND[node.kind].width,
    height: NODE_DIMENSIONS_BY_KIND[node.kind].height,
  }))
  const edges = nodes
    .filter((node) => node.parentId && nodes.some((candidate) => candidate.id === node.parentId))
    .map((node) => ({
      id: `e_${node.parentId}__${node.id}`,
      sources: [node.parentId as string],
      targets: [node.id],
    }))
  const graph = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '32',
      'elk.layered.spacing.nodeNodeBetweenLayers': '48',
    },
    children,
    edges,
  })
  const positions: Record<string, NodePosition> = {}
  for (const child of graph.children ?? []) {
    positions[child.id] = { x: Math.round(child.x ?? 0), y: Math.round(child.y ?? 0) }
  }
  for (const node of nodes) {
    if (!positions[node.id]) {
      positions[node.id] = { x: ORIGIN_X, y: ORIGIN_Y }
    }
  }
  return positions
}
