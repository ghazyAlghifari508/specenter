import type { ELK, ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api'
import {
  type FeatureHierarchyNode,
  NODE_DIMENSIONS_BY_KIND,
  type NodePosition,
} from '../domain/hierarchy-schema'

export type NodeDimensionsMap = Record<string, { width: number; height: number }>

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

function computeModuleBranchLocalPlacement(
  moduleNode: FeatureHierarchyNode,
  allNodes: readonly FeatureHierarchyNode[],
  dimensions?: NodeDimensionsMap,
): LocalBranchPlacement {
  const modDim = getDimension(moduleNode, dimensions)
  const features = allNodes
    .filter((n) => n.parentId === moduleNode.id && n.kind === 'feature')
    .sort(sortByOrder)

  const offsets: Record<string, NodePosition> = {
    [moduleNode.id]: { x: 0, y: 0 },
  }

  let cursorY = modDim.height + 34
  let maxRight = modDim.width

  const FEATURE_INDENT = 16
  const SUBFEATURE_INDENT = 44

  for (const feature of features) {
    const featDim = getDimension(feature, dimensions)
    offsets[feature.id] = { x: FEATURE_INDENT, y: cursorY }
    maxRight = Math.max(maxRight, FEATURE_INDENT + featDim.width)
    cursorY += featDim.height + 14

    const subfeatures = allNodes
      .filter((n) => n.parentId === feature.id && n.kind === 'subfeature')
      .sort(sortByOrder)

    for (const sub of subfeatures) {
      const subDim = getDimension(sub, dimensions)
      offsets[sub.id] = { x: SUBFEATURE_INDENT, y: cursorY }
      maxRight = Math.max(maxRight, SUBFEATURE_INDENT + subDim.width)
      cursorY += subDim.height + 10
    }

    if (subfeatures.length > 0) {
      cursorY += 8
    } else {
      cursorY += 6
    }
  }

  return {
    moduleId: moduleNode.id,
    width: Math.max(modDim.width, maxRight),
    height: Math.max(modDim.height, cursorY - 12),
    offsets,
  }
}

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
  const branchById = new Map(branchPlacements.map((b) => [`branch_${b.moduleId}`, b]))

  const elkChildren: ElkNode[] = [
    {
      id: root.id,
      width: rootDim.width,
      height: rootDim.height,
    },
    ...branchPlacements.map((branch) => ({
      id: `branch_${branch.moduleId}`,
      width: branch.width,
      height: branch.height,
    })),
  ]

  const elkEdges: ElkExtendedEdge[] = branchPlacements.map((branch) => ({
    id: `edge_${root.id}_${branch.moduleId}`,
    sources: [root.id],
    targets: [`branch_${branch.moduleId}`],
  }))

  const topGraph: ElkNode = {
    id: 'specenter-feature-hierarchy',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': '60',
      'elk.layered.crossingMinimization.strategy': 'NONE',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
    },
    children: elkChildren,
    edges: elkEdges,
  }

  const laidOut = await elk.layout(topGraph)
  const positions: Record<string, NodePosition> = {}

  for (const child of laidOut.children ?? []) {
    const baseX = Math.round(child.x ?? 0)
    const baseY = Math.round(child.y ?? 0)

    if (child.id === root.id) {
      positions[root.id] = { x: baseX, y: baseY }
      continue
    }

    const branch = branchById.get(child.id)
    if (branch) {
      for (const [nodeId, offset] of Object.entries(branch.offsets)) {
        positions[nodeId] = {
          x: baseX + offset.x,
          y: baseY + offset.y,
        }
      }
    }
  }

  // Ensure any remaining unattached / invalid-parent nodes also get safe non-overlapping positions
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
