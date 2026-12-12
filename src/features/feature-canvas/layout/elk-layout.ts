import type { ELK, ElkNode } from 'elkjs/lib/elk-api'
import {
  type FeatureHierarchyNode,
  NODE_DIMENSIONS_BY_KIND,
  type NodePosition,
} from '../domain/hierarchy-schema'

export type NodeDimensionsMap = Record<string, { width: number; height: number }>

/**
 * Structural minimum the hierarchy layout needs. `FeatureHierarchyNode`
 * satisfies it; the Tasks workspace adds `tasks-container` pseudo-nodes with
 * the same shape so both canvases share one vertical layout engine.
 */
export interface HierarchyLayoutNode {
  id: string
  kind: string
  parentId: string | null
  order: number
}

export const TASKS_CONTAINER_KIND = 'tasks-container'
export const SUBFEATURES_CONTAINER_KIND = 'subfeatures-container'

const ROOT_TO_MODULE_Y = 80
const MODULE_TO_FEATURE_Y = 34
const FEATURE_STACK_GAP = 14
const SUBFEATURE_STACK_GAP = 10
const CONTAINER_STACK_GAP = 10
const MODULE_COLUMN_GAP = 48
const FALLBACK_DIMENSION = { width: 176, height: 56 }

interface LocalBranchPlacement {
  branchId: string
  width: number
  height: number
  offsets: Record<string, NodePosition>
}

function getDimension(
  node: HierarchyLayoutNode,
  dimensions?: NodeDimensionsMap,
): { width: number; height: number } {
  const measured = dimensions?.[node.id]
  if (measured) {
    return measured
  }
  const byKind = (NODE_DIMENSIONS_BY_KIND as Record<string, { width: number; height: number }>)[
    node.kind
  ]
  return byKind ?? FALLBACK_DIMENSION
}

function sortByOrder(a: HierarchyLayoutNode, b: HierarchyLayoutNode): number {
  return a.order - b.order || a.id.localeCompare(b.id)
}

function childrenOfKind(
  nodes: readonly HierarchyLayoutNode[],
  parentId: string,
  kind: string,
): HierarchyLayoutNode[] {
  return nodes.filter((n) => n.parentId === parentId && n.kind === kind).sort(sortByOrder)
}

/**
 * Places one module and its descendants within a single centered column.
 * Every node shares the column's horizontal centerline; subfeatures are
 * narrower but stay center-aligned. No arbitrary indentation is applied.
 * `tasks-container` children (Tasks workspace extension) stack directly
 * below their owner: subfeature containers after their subfeature, feature
 * containers after the feature's subfeatures, module containers between the
 * module and its features.
 */
function computeModuleBranchLocalPlacement(
  moduleNode: HierarchyLayoutNode,
  allNodes: readonly HierarchyLayoutNode[],
  dimensions?: NodeDimensionsMap,
): LocalBranchPlacement {
  const modDim = getDimension(moduleNode, dimensions)
  const moduleContainers = childrenOfKind(allNodes, moduleNode.id, TASKS_CONTAINER_KIND)
  const features = childrenOfKind(allNodes, moduleNode.id, 'feature')

  const featureEntries = features.map((feature) => ({
    feature,
    dim: getDimension(feature, dimensions),
    subs: childrenOfKind(allNodes, feature.id, 'subfeature').map((sub) => ({
      sub,
      dim: getDimension(sub, dimensions),
      containers: childrenOfKind(allNodes, sub.id, TASKS_CONTAINER_KIND),
    })),
    containers: childrenOfKind(allNodes, feature.id, TASKS_CONTAINER_KIND),
  }))

  let columnWidth = modDim.width
  for (const container of moduleContainers) {
    columnWidth = Math.max(columnWidth, getDimension(container, dimensions).width)
  }
  for (const entry of featureEntries) {
    columnWidth = Math.max(columnWidth, entry.dim.width)
    for (const container of entry.containers) {
      columnWidth = Math.max(columnWidth, getDimension(container, dimensions).width)
    }
    for (const subEntry of entry.subs) {
      columnWidth = Math.max(columnWidth, subEntry.dim.width)
      for (const container of subEntry.containers) {
        columnWidth = Math.max(columnWidth, getDimension(container, dimensions).width)
      }
    }
  }

  const centerX = (width: number) => Math.round((columnWidth - width) / 2)
  const offsets: Record<string, NodePosition> = {
    [moduleNode.id]: { x: centerX(modDim.width), y: 0 },
  }

  let cursorY = modDim.height + MODULE_TO_FEATURE_Y
  for (const container of moduleContainers) {
    const dim = getDimension(container, dimensions)
    offsets[container.id] = { x: centerX(dim.width), y: cursorY }
    cursorY += dim.height + CONTAINER_STACK_GAP
  }

  for (const entry of featureEntries) {
    offsets[entry.feature.id] = { x: centerX(entry.dim.width), y: cursorY }
    cursorY += entry.dim.height + FEATURE_STACK_GAP

    for (const subEntry of entry.subs) {
      offsets[subEntry.sub.id] = { x: centerX(subEntry.dim.width), y: cursorY }
      cursorY += subEntry.dim.height + SUBFEATURE_STACK_GAP

      for (const container of subEntry.containers) {
        const dim = getDimension(container, dimensions)
        offsets[container.id] = { x: centerX(dim.width), y: cursorY }
        cursorY += dim.height + CONTAINER_STACK_GAP
      }
    }

    for (const container of entry.containers) {
      const dim = getDimension(container, dimensions)
      offsets[container.id] = { x: centerX(dim.width), y: cursorY }
      cursorY += dim.height + CONTAINER_STACK_GAP
    }

    if (entry.subs.length > 0) {
      cursorY += 6
    }
  }

  return {
    branchId: moduleNode.id,
    width: columnWidth,
    height: Math.max(modDim.height, cursorY - 12),
    offsets,
  }
}

function computeSingleNodeBranch(
  node: HierarchyLayoutNode,
  dimensions?: NodeDimensionsMap,
): LocalBranchPlacement {
  const dim = getDimension(node, dimensions)
  return {
    branchId: node.id,
    width: dim.width,
    height: dim.height,
    offsets: { [node.id]: { x: 0, y: 0 } },
  }
}

/**
 * Synchronous deterministic hierarchy layout: project root centered above
 * the full module arrangement, modules on one baseline with equal column
 * gaps, and features / subfeatures (and any Tasks Containers) stacked
 * vertically and center-aligned. Project-level Tasks Containers form their
 * own single-node columns on the module baseline, before module branches.
 */
export function computeHierarchyLayoutPositions(
  nodes: readonly HierarchyLayoutNode[],
  dimensions?: NodeDimensionsMap,
): Record<string, NodePosition> {
  if (nodes.length === 0) {
    return {}
  }

  const root = nodes.find((n) => n.kind === 'project')
  if (!root) {
    // No project root (e.g. hierarchy-less preview): one vertical stack.
    const positions: Record<string, NodePosition> = {}
    let cursorY = 0
    for (const node of [...nodes].sort(sortByOrder)) {
      positions[node.id] = { x: 0, y: cursorY }
      cursorY += getDimension(node, dimensions).height + 24
    }
    return positions
  }

  const rootDim = getDimension(root, dimensions)
  const projectContainers = childrenOfKind(nodes, root.id, TASKS_CONTAINER_KIND)
  const modules = childrenOfKind(nodes, root.id, 'module')

  const branchPlacements: LocalBranchPlacement[] = [
    ...projectContainers.map((container) => computeSingleNodeBranch(container, dimensions)),
    ...modules.map((mod) => computeModuleBranchLocalPlacement(mod, nodes, dimensions)),
  ]

  const positions: Record<string, NodePosition> = {}

  if (branchPlacements.length === 0) {
    positions[root.id] = { x: 0, y: 0 }
    return positions
  }

  // Place branch columns left -> right with equal gaps.
  let cursorX = 0
  const columnXs: number[] = []
  for (const branch of branchPlacements) {
    columnXs.push(cursorX)
    cursorX += branch.width + MODULE_COLUMN_GAP
  }
  const totalWidth = cursorX - MODULE_COLUMN_GAP

  // Root centered above the complete horizontal branch arrangement.
  const rootLeft = Math.round(totalWidth / 2 - rootDim.width / 2)
  positions[root.id] = { x: rootLeft, y: 0 }

  const moduleBaselineY = rootDim.height + ROOT_TO_MODULE_Y
  branchPlacements.forEach((branch, index) => {
    const columnX = columnXs[index] ?? 0
    for (const [nodeId, offset] of Object.entries(branch.offsets)) {
      positions[nodeId] = {
        x: columnX + offset.x,
        y: moduleBaselineY + offset.y,
      }
    }
  })

  // Ensure any remaining unattached / invalid-parent nodes get safe positions.
  let orphanX = 0
  let maxY = 0
  for (const pos of Object.values(positions)) {
    maxY = Math.max(maxY, pos.y)
  }
  for (const node of nodes) {
    if (!positions[node.id]) {
      positions[node.id] = { x: orphanX, y: maxY + 120 }
      orphanX += 220
    }
  }

  return positions
}

/**
 * ELK-backed entry point used by the Feature Canvas worker. When a project
 * root exists the deterministic hierarchy layout above is authoritative;
 * ELK only lays out rootless orphan sets.
 */
export async function runElkHierarchyLayout(
  elk: ELK,
  nodes: readonly FeatureHierarchyNode[],
  dimensions?: NodeDimensionsMap,
): Promise<Record<string, NodePosition>> {
  if (nodes.length === 0) {
    return {}
  }

  const root = nodes.find((n) => n.kind === 'project')
  if (root) {
    return computeHierarchyLayoutPositions(nodes, dimensions)
  }

  const fallbackGraph: ElkNode = {
    id: 'orphan-root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '40',
    },
    children: nodes.map((node) => {
      const dim = getDimension(node, dimensions)
      return { id: node.id, width: dim.width, height: dim.height }
    }),
    edges: [],
  }
  const laidOut = await elk.layout(fallbackGraph)
  const result: Record<string, NodePosition> = {}
  for (const child of laidOut.children ?? []) {
    result[child.id] = {
      x: Math.round(child.x ?? 0),
      y: Math.round(child.y ?? 0),
    }
  }
  return result
}
