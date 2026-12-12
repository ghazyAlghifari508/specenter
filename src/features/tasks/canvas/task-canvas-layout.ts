import {
  NODE_DIMENSIONS_BY_KIND,
  type NodePosition,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  SUBFEATURES_CONTAINER_KIND,
  TASKS_CONTAINER_KIND,
  type HierarchyLayoutNode,
  type NodeDimensionsMap,
} from '@/features/feature-canvas/layout/elk-layout'

const ROOT_TO_MODULE_Y = 80
const MODULE_TO_FEATURE_Y = 34
const BRANCH_LEVEL_GAP_Y = 20
const FEATURE_BRANCH_GAP_X = 48
const MODULE_BRANCH_GAP_X = 48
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
 * One independent feature branch: the feature node on top, then its grouped
 * Subfeatures Container (when the feature has confirmed subfeatures), then
 * its single aggregated Tasks Container (when the branch has tasks). Branch
 * width is the widest member; members stack vertically, each centered in
 * the band. No placeholder space is reserved for absent members.
 */
function computeFeatureBranch(
  feature: HierarchyLayoutNode,
  allNodes: readonly HierarchyLayoutNode[],
  dimensions?: NodeDimensionsMap,
): LocalBranchPlacement {
  const subContainer = childrenOfKind(allNodes, feature.id, SUBFEATURES_CONTAINER_KIND)[0]
  const tasksContainer = childrenOfKind(allNodes, feature.id, TASKS_CONTAINER_KIND)[0]
  const stack = [feature, subContainer, tasksContainer].filter(
    (node): node is HierarchyLayoutNode => node !== undefined,
  )
  const dims = stack.map((node) => getDimension(node, dimensions))
  const width = Math.max(...dims.map((dim) => dim.width))

  const offsets: Record<string, NodePosition> = {}
  let cursorY = 0
  stack.forEach((node, index) => {
    const dim = dims[index]!
    offsets[node.id] = { x: Math.round((width - dim.width) / 2), y: cursorY }
    cursorY += dim.height + BRANCH_LEVEL_GAP_Y
  })

  return {
    branchId: feature.id,
    width,
    height: cursorY - BRANCH_LEVEL_GAP_Y,
    offsets,
  }
}

/**
 * One module subtree: the module node centered above its side-by-side
 * feature branches. A module-level Tasks Container (tasks owned directly
 * by the module) forms its own branch column before the feature branches,
 * never between sibling features.
 */
function computeModuleBranch(
  moduleNode: HierarchyLayoutNode,
  allNodes: readonly HierarchyLayoutNode[],
  dimensions?: NodeDimensionsMap,
): LocalBranchPlacement {
  const modDim = getDimension(moduleNode, dimensions)
  const moduleTasks = childrenOfKind(allNodes, moduleNode.id, TASKS_CONTAINER_KIND)[0]
  const featureBranches = childrenOfKind(allNodes, moduleNode.id, 'feature').map((feature) =>
    computeFeatureBranch(feature, allNodes, dimensions),
  )
  const childBranches: LocalBranchPlacement[] = [
    ...(moduleTasks ? [computeSingleNodeBranch(moduleTasks, dimensions)] : []),
    ...featureBranches,
  ]

  if (childBranches.length === 0) {
    return {
      branchId: moduleNode.id,
      width: modDim.width,
      height: modDim.height,
      offsets: { [moduleNode.id]: { x: 0, y: 0 } },
    }
  }

  const childrenWidth =
    childBranches.reduce((sum, branch) => sum + branch.width, 0) +
    FEATURE_BRANCH_GAP_X * (childBranches.length - 1)
  const width = Math.max(modDim.width, childrenWidth)
  const maxChildHeight = Math.max(...childBranches.map((branch) => branch.height))
  const childrenY = modDim.height + MODULE_TO_FEATURE_Y

  const offsets: Record<string, NodePosition> = {
    [moduleNode.id]: { x: Math.round((width - modDim.width) / 2), y: 0 },
  }
  let cursorX = Math.round((width - childrenWidth) / 2)
  for (const branch of childBranches) {
    for (const [nodeId, offset] of Object.entries(branch.offsets)) {
      offsets[nodeId] = { x: cursorX + offset.x, y: childrenY + offset.y }
    }
    cursorX += branch.width + FEATURE_BRANCH_GAP_X
  }

  return {
    branchId: moduleNode.id,
    width,
    height: childrenY + maxChildHeight,
    offsets,
  }
}

function placeOrphans(
  nodes: readonly HierarchyLayoutNode[],
  positions: Record<string, NodePosition>,
): void {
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
}

/**
 * Narrowly scoped Task Canvas layout (vertical, top-to-bottom). Sibling
 * feature branches stand side-by-side on one shared feature baseline, each
 * branch measured from its actual member dimensions; modules sit on one
 * baseline centered over their branches; the project root is centered over
 * the complete arrangement. Project-level tasks form their own supporting
 * branch column before the module branches. This adapter exists so the
 * original Feature Canvas layout (`computeHierarchyLayoutPositions`) stays
 * unchanged.
 */
export function computeTaskCanvasLayoutPositions(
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
    ...modules.map((mod) => computeModuleBranch(mod, nodes, dimensions)),
  ]

  const positions: Record<string, NodePosition> = {}

  if (branchPlacements.length === 0) {
    positions[root.id] = { x: 0, y: 0 }
    placeOrphans(nodes, positions)
    return positions
  }

  // Place branch columns left -> right with equal gaps.
  let cursorX = 0
  const columnXs: number[] = []
  for (const branch of branchPlacements) {
    columnXs.push(cursorX)
    cursorX += branch.width + MODULE_BRANCH_GAP_X
  }
  const totalWidth = cursorX - MODULE_BRANCH_GAP_X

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

  placeOrphans(nodes, positions)

  return positions
}
