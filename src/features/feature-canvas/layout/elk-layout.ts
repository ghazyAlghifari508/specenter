import type { ELK, ElkNode } from 'elkjs/lib/elk-api'
import {
  type FeatureHierarchyNode,
  NODE_DIMENSIONS_BY_KIND,
  type NodePosition,
} from '../domain/hierarchy-schema'

export type NodeDimensionsMap = Record<string, { width: number; height: number }>

const ROOT_TO_MODULE_Y = 80
const MODULE_TO_FEATURE_Y = 34
const FEATURE_STACK_GAP = 14
const SUBFEATURE_STACK_GAP = 10
const MODULE_COLUMN_GAP = 48

interface LocalBranchPlacement {
  moduleId: string
  width: number
  height: number
  offsets: Record<string, NodePosition>
}

function getDimension(
  node: FeatureHierarchyNode,
  dimensions?: NodeDimensionsMap,
): { width: number; height: number } {
  return dimensions?.[node.id] ?? NODE_DIMENSIONS_BY_KIND[node.kind]
}

function sortByOrder(a: FeatureHierarchyNode, b: FeatureHierarchyNode): number {
  return a.order - b.order || a.id.localeCompare(b.id)
}

/**
 * Places one module and its descendants within a single centered column.
 * Every node shares the column's horizontal centerline; subfeatures are
 * narrower but stay center-aligned. No arbitrary indentation is applied.
 */
function computeModuleBranchLocalPlacement(
  moduleNode: FeatureHierarchyNode,
  allNodes: readonly FeatureHierarchyNode[],
  dimensions?: NodeDimensionsMap,
): LocalBranchPlacement {
  const modDim = getDimension(moduleNode, dimensions)
  const features = allNodes
    .filter((n) => n.parentId === moduleNode.id && n.kind === 'feature')
    .sort(sortByOrder)

  const featureEntries = features.map((feature) => ({
    feature,
    dim: getDimension(feature, dimensions),
    subs: allNodes
      .filter((n) => n.parentId === feature.id && n.kind === 'subfeature')
      .sort(sortByOrder),
  }))

  let columnWidth = modDim.width
  for (const entry of featureEntries) {
    columnWidth = Math.max(columnWidth, entry.dim.width)
    for (const sub of entry.subs) {
      columnWidth = Math.max(columnWidth, getDimension(sub, dimensions).width)
    }
  }

  const centerX = (width: number) => Math.round((columnWidth - width) / 2)
  const offsets: Record<string, NodePosition> = {
    [moduleNode.id]: { x: centerX(modDim.width), y: 0 },
  }

  let cursorY = modDim.height + MODULE_TO_FEATURE_Y
  for (const entry of featureEntries) {
    offsets[entry.feature.id] = { x: centerX(entry.dim.width), y: cursorY }
    cursorY += entry.dim.height + FEATURE_STACK_GAP

    for (const sub of entry.subs) {
      const subDim = getDimension(sub, dimensions)
      offsets[sub.id] = { x: centerX(subDim.width), y: cursorY }
      cursorY += subDim.height + SUBFEATURE_STACK_GAP
    }

    if (entry.subs.length > 0) {
      cursorY += 6
    }
  }

  return {
    moduleId: moduleNode.id,
    width: columnWidth,
    height: Math.max(modDim.height, cursorY - 12),
    offsets,
  }
}

/**
 * Deterministic hierarchy layout: project root centered above the full module
 * arrangement, modules on one baseline with equal column gaps, and features /
 * subfeatures stacked vertically and center-aligned.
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
  if (!root) {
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

  const rootDim = getDimension(root, dimensions)
  const modules = nodes
    .filter((n) => n.kind === 'module' && n.parentId === root.id)
    .sort(sortByOrder)

  const branchPlacements = modules.map((mod) =>
    computeModuleBranchLocalPlacement(mod, nodes, dimensions),
  )

  const positions: Record<string, NodePosition> = {}

  if (branchPlacements.length === 0) {
    positions[root.id] = { x: 0, y: 0 }
    return positions
  }

  // Place module columns left -> right with equal gaps.
  let cursorX = 0
  const columnXs: number[] = []
  for (const branch of branchPlacements) {
    columnXs.push(cursorX)
    cursorX += branch.width + MODULE_COLUMN_GAP
  }
  const totalWidth = cursorX - MODULE_COLUMN_GAP

  // Root centered above the complete horizontal module arrangement.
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
