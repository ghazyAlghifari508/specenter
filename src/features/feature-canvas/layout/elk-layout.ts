import {
  NODE_DIMENSIONS_BY_KIND,
  measureCapabilityNodeDimensions,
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

/**
 * Shared hierarchy layout engine for Features Map and Build Map.
 *
 * Modeled on the Everythings Vibe whiteboard layout: fixed columns flow
 * left → right (project, area, capability, implementation tasks group),
 * behaviors are embedded inside their capability node (so they contribute
 * to its measured height but are never separate graph columns), sibling
 * capability branches stack as independent vertical rows, and every member
 * of a branch is vertically centered inside its branch band. Band heights
 * derive from actual rendered dimensions, so the arrangement is
 * deterministic for a given hierarchy + collections and never overlaps.
 *
 * A parent's centre aligns with the actual centre of its middle direct
 * child (halfway between the two middle children for an even count) instead
 * of its allocated band midpoint. Task groups sit directly right of their
 * owning capability/derived group with no intermediate subfeatures column.
 */

const LEVEL_GAP_X = 80
const SIBLING_GAP_Y = 24
const MODULE_GAP_Y = 48
const ORIGIN_X = 40
const ORIGIN_Y = 40

export const TASKS_CONTAINER_WIDTH = 224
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

/**
 * Tasks a container previews. One row makes room for the state of a branch that
 * is not fully planned when the container also links to its complete list, so
 * such a container is never taller than a complete one.
 */
export function previewTaskCount(taskCount: number, hasStateRow = false): number {
  return Math.min(
    taskCount,
    hasStateRow && taskCount > MAX_CONTAINER_PREVIEW_TASKS
      ? MAX_CONTAINER_PREVIEW_TASKS - 1
      : MAX_CONTAINER_PREVIEW_TASKS,
  )
}

export function measureTasksContainer(taskCount: number, hasStateRow = false): NodeDimensions {
  if (!hasStateRow) return measureContainer(TASKS_CONTAINER_WIDTH, taskCount)
  if (taskCount > MAX_CONTAINER_PREVIEW_TASKS) {
    return measureContainer(TASKS_CONTAINER_WIDTH, taskCount)
  }
  const { width, height } = measureContainer(TASKS_CONTAINER_WIDTH, taskCount)
  return {
    width,
    height:
      height + CONTAINER_PREVIEW_ROW_HEIGHT + (taskCount === 0 ? CONTAINER_PREVIEW_MARGIN_TOP : 0),
  }
}

/** Space every task group reserves, so its branch never moves when tasks arrive. */
const RESERVED_CONTAINER_HEIGHT = measureTasksContainer(MAX_CONTAINER_PREVIEW_TASKS + 1).height

export function tasksContainerNodeId(ownerId: string): string {
  return `tasks:${ownerId}`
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

/**
 * Parent centre derived from its direct children's ACTUAL centres
 * (R38.37 §3): odd count → middle child centre, even count → halfway
 * between the two middle child centres, single child → that child.
 * Returns NaN for an empty collection; callers handle the no-child
 * case separately with their existing allocated-position fallback.
 */
export function resolveParentCenterY(orderedChildCenters: readonly number[]): number {
  const count = orderedChildCenters.length
  if (count === 0) return Number.NaN
  const middle = Math.floor(count / 2)
  if (count % 2 === 1) return orderedChildCenters[middle]!
  return (orderedChildCenters[middle - 1]! + orderedChildCenters[middle]!) / 2
}

/**
 * Y for a parent whose centre must match `resolveParentCenterY` of its
 * direct children (using actual node dimensions — never the top-left Y
 * as a centre substitute). Parents without direct children keep their
 * existing allocated-position fallback.
 */
function alignedParentY(
  childCenters: readonly number[],
  nodeHeight: number,
  fallbackY: number,
): number {
  if (childCenters.length === 0) return fallbackY
  return Math.round(resolveParentCenterY(childCenters) - nodeHeight / 2)
}

interface FeatureBranchPlan {
  feature: HierarchyLayoutNode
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

  // Embedded behaviors contribute to their capability's measured height but
  // are never positioned as independent graph nodes.
  const behaviorCountByParent = new Map<string, number>()
  for (const node of nodes) {
    if (node.kind !== 'subfeature' || !node.parentId) continue
    behaviorCountByParent.set(node.parentId, (behaviorCountByParent.get(node.parentId) ?? 0) + 1)
  }
  const dimOf = (node: HierarchyLayoutNode): NodeDimensions => {
    const measured = dimensions?.[node.id]
    if (measured) return measured
    if (node.kind === 'feature') {
      return measureCapabilityNodeDimensions(behaviorCountByParent.get(node.id) ?? 0)
    }
    const byKind = NODE_DIMENSIONS_BY_KIND[node.kind as keyof typeof NODE_DIMENSIONS_BY_KIND]
    if (byKind) return byKind
    if (node.kind === TASKS_CONTAINER_KIND) return measureTasksContainer(0)
    return {
      width: NODE_DIMENSIONS_BY_KIND.feature.width,
      height: NODE_DIMENSIONS_BY_KIND.feature.height,
    }
  }

  const root = sortByOrder(nodes.filter((node) => node.kind === 'project'))[0]
  if (!root) {
    return computeRootlessFallbackPositions(nodes, dimensions)
  }

  const modules = childrenOfKind(nodes, root.id, 'module')
  const moduleWidth =
    modules.length > 0
      ? Math.max(...modules.map((node) => dimOf(node).width))
      : NODE_DIMENSIONS_BY_KIND.module.width
  const featureLevelNodes = nodes.filter((node) => node.kind === 'feature')
  const featureWidth =
    featureLevelNodes.length > 0
      ? Math.max(...featureLevelNodes.map((node) => dimOf(node).width))
      : NODE_DIMENSIONS_BY_KIND.feature.width
  const projectX = ORIGIN_X
  const moduleX = projectX + dimOf(root).width + LEVEL_GAP_X
  const featureX = moduleX + moduleWidth + LEVEL_GAP_X
  const tasksX = featureX + featureWidth + LEVEL_GAP_X

  const placed = new Set<string>([root.id])
  for (const node of nodes) {
    if (node.kind === 'subfeature') placed.add(node.id)
  }

  const planFeatureBranch = (feature: HierarchyLayoutNode): FeatureBranchPlan => {
    const tasksContainer = childrenOfKind(nodes, feature.id, TASKS_CONTAINER_KIND)[0] ?? null
    const bandHeight = Math.max(
      dimOf(feature).height,
      tasksContainer ? Math.max(dimOf(tasksContainer).height, RESERVED_CONTAINER_HEIGHT) : 0,
    )
    return { feature, tasksContainer, bandHeight }
  }

  const placeFeatureBranch = (plan: FeatureBranchPlan, bandTop: number) => {
    const { feature, tasksContainer, bandHeight } = plan
    const childCenters: number[] = []

    if (tasksContainer) {
      const tasksDim = dimOf(tasksContainer)
      const tasksY = centeredY(bandTop, bandHeight, tasksDim.height)
      positions[tasksContainer.id] = { x: tasksX, y: tasksY }
      placed.add(tasksContainer.id)
      childCenters.push(tasksY + tasksDim.height / 2)
    }

    // The capability aligns with the middle of its direct children (its
    // tasks group); a childless capability keeps its band-centred fallback.
    const featureDim = dimOf(feature)
    positions[feature.id] = {
      x: featureX,
      y: alignedParentY(
        childCenters,
        featureDim.height,
        centeredY(bandTop, bandHeight, featureDim.height),
      ),
    }
    placed.add(feature.id)
  }

  let cursorY = ORIGIN_Y

  // Derived technical branches (Foundation, module-wide groups) reuse the
  // ordinary module/feature kinds, so they flow through the same bands as
  // product branches. Any container whose owner is not a placed
  // feature-level node is parked by the orphan pass below instead of dropped.
  for (const moduleNode of modules) {
    const features = childrenOfKind(nodes, moduleNode.id, 'feature')
    const featurePlans = features.map(planFeatureBranch)

    const rowHeights = featurePlans.map((plan) => plan.bandHeight)
    const rowGapCount = Math.max(0, rowHeights.length - 1)
    const moduleBandHeight =
      rowHeights.reduce((sum, height) => sum + height, 0) + rowGapCount * SIBLING_GAP_Y
    const moduleDim = dimOf(moduleNode)
    const effectiveBandHeight = Math.max(moduleBandHeight, moduleDim.height)

    // Centre the feature group inside the reserved band when the module
    // itself is taller than the group, so aligning the module to its
    // middle feature can never push it outside the band.
    let rowY = cursorY + Math.max(0, (effectiveBandHeight - moduleBandHeight) / 2)
    const featureCenters: number[] = []
    for (const plan of featurePlans) {
      placeFeatureBranch(plan, rowY)
      const featurePos = positions[plan.feature.id]!
      featureCenters.push(featurePos.y + dimOf(plan.feature).height / 2)
      rowY += plan.bandHeight + SIBLING_GAP_Y
    }

    // The module aligns with the actual centre of its middle direct
    // feature child (R38.37 §3) — not the midpoint of its allocated
    // descendant band, which drifts whenever sibling branch heights
    // differ. Featureless modules keep the band-centred fallback.
    positions[moduleNode.id] = {
      x: moduleX,
      y: alignedParentY(
        featureCenters,
        moduleDim.height,
        centeredY(cursorY, effectiveBandHeight, moduleDim.height),
      ),
    }
    placed.add(moduleNode.id)

    cursorY += effectiveBandHeight + MODULE_GAP_Y
  }

  const totalHeight = Math.max(0, cursorY - MODULE_GAP_Y - ORIGIN_Y)
  const rootDim = dimOf(root)
  const moduleCenters = modules.map(
    (moduleNode) => positions[moduleNode.id]!.y + dimOf(moduleNode).height / 2,
  )
  positions[root.id] = {
    x: projectX,
    // The project root follows the same middle-child rule over modules
    // (R38.37 §3); a moduleless hierarchy keeps the total-band fallback.
    y: alignedParentY(
      moduleCenters,
      rootDim.height,
      Math.round(ORIGIN_Y + totalHeight / 2 - rootDim.height / 2),
    ),
  }

  // Anything not reachable from the root (orphans, invalid parents) is parked
  // in a row below the arrangement instead of being dropped or overlapped.
  const orphans = sortByOrder(
    nodes.filter(
      (node) => !placed.has(node.id) && node.kind !== 'project' && node.kind !== 'subfeature',
    ),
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
    if (node.kind === 'subfeature') continue
    const dim =
      dimensions?.[node.id] ??
      (node.kind === 'feature'
        ? measureCapabilityNodeDimensions(0)
        : (NODE_DIMENSIONS_BY_KIND[node.kind as keyof typeof NODE_DIMENSIONS_BY_KIND] ??
          NODE_DIMENSIONS_BY_KIND.feature))
    positions[node.id] = { x: ORIGIN_X, y }
    y += dim.height + SIBLING_GAP_Y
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
  const graphNodes = nodes.filter((node) => node.kind !== 'subfeature')
  const behaviorCountByParent = new Map<string, number>()
  for (const node of nodes) {
    if (node.kind !== 'subfeature' || !node.parentId) continue
    behaviorCountByParent.set(node.parentId, (behaviorCountByParent.get(node.parentId) ?? 0) + 1)
  }
  const dimensionOf = (node: FeatureHierarchyNode): NodeDimensions => {
    const measured = dimensions?.[node.id]
    if (measured) return measured
    if (node.kind === 'feature') {
      return measureCapabilityNodeDimensions(behaviorCountByParent.get(node.id) ?? 0)
    }
    return NODE_DIMENSIONS_BY_KIND[node.kind]
  }
  const children = graphNodes.map((node) => ({
    id: node.id,
    ...dimensionOf(node),
  }))
  const graphNodeIds = new Set(graphNodes.map((node) => node.id))
  const edges = graphNodes
    .filter((node) => node.parentId && graphNodeIds.has(node.parentId))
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
  for (const node of graphNodes) {
    if (!positions[node.id]) {
      positions[node.id] = { x: ORIGIN_X, y: ORIGIN_Y }
    }
  }
  return positions
}
