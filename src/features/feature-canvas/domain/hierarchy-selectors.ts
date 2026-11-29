import type { Edge } from '@xyflow/react'
import type { ProjectRecord } from '@/schemas/project'
import {
  computeHierarchyRevision,
  NODE_DIMENSIONS_BY_KIND,
  type FeatureHierarchyNode,
  type NodePosition,
  type ProjectFeatureCanvasState,
} from './hierarchy-schema'
import { getDescendantIds, validateHierarchy } from './hierarchy-validation'

export interface HierarchyCounts {
  moduleCount: number
  featureCount: number
  subfeatureCount: number
}

export function computeHierarchyCounts(nodes: readonly FeatureHierarchyNode[]): HierarchyCounts {
  let moduleCount = 0
  let featureCount = 0
  let subfeatureCount = 0

  for (const node of nodes) {
    if (node.kind === 'module') moduleCount += 1
    else if (node.kind === 'feature') featureCount += 1
    else if (node.kind === 'subfeature') subfeatureCount += 1
  }

  return { moduleCount, featureCount, subfeatureCount }
}

export function computeNodeBranchCounts(
  nodes: readonly FeatureHierarchyNode[],
  nodeId: string,
): { featureCount: number; subfeatureCount: number } {
  const directChildren = nodes.filter((n) => n.parentId === nodeId)
  const target = nodes.find((n) => n.id === nodeId)
  if (!target) {
    return { featureCount: 0, subfeatureCount: 0 }
  }

  if (target.kind === 'module') {
    const featureCount = directChildren.filter((c) => c.kind === 'feature').length
    const featureIds = new Set(directChildren.map((c) => c.id))
    const subfeatureCount = nodes.filter(
      (n) => n.kind === 'subfeature' && n.parentId && featureIds.has(n.parentId),
    ).length
    return { featureCount, subfeatureCount }
  }

  if (target.kind === 'feature') {
    const subfeatureCount = directChildren.filter((c) => c.kind === 'subfeature').length
    return { featureCount: 0, subfeatureCount }
  }

  return { featureCount: 0, subfeatureCount: 0 }
}

export function getHiddenNodeIds(
  nodes: readonly FeatureHierarchyNode[],
  collapsedIds: readonly string[],
): Set<string> {
  const collapsedSet = new Set(collapsedIds)
  const hidden = new Set<string>()
  for (const node of nodes) {
    if (collapsedSet.has(node.id)) {
      for (const desc of getDescendantIds(nodes, node.id)) {
        hidden.add(desc)
      }
    }
  }
  return hidden
}

export function getVisibleHierarchyProjection(
  nodes: readonly FeatureHierarchyNode[],
  collapsedIds: readonly string[],
): {
  visibleNodes: FeatureHierarchyNode[]
  edges: Edge[]
} {
  const hiddenIds = getHiddenNodeIds(nodes, collapsedIds)
  const visibleNodes = nodes.filter((n) => !hiddenIds.has(n.id))
  const visibleIdSet = new Set(visibleNodes.map((n) => n.id))

  const seenEdges = new Set<string>()
  const edges: Edge[] = []

  for (const node of visibleNodes) {
    if (!node.parentId || !visibleIdSet.has(node.parentId)) {
      continue
    }
    const edgeId = `e_${node.parentId}__${node.id}`
    if (seenEdges.has(edgeId)) {
      continue
    }
    seenEdges.add(edgeId)
    edges.push({
      id: edgeId,
      source: node.parentId,
      target: node.id,
      type: 'smoothstep',
      animated: false,
      selectable: false,
      focusable: false,
    })
  }

  return { visibleNodes, edges }
}

export function getAncestorIds(nodes: readonly FeatureHierarchyNode[], nodeId: string): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const ancestors: string[] = []
  const seen = new Set<string>([nodeId])
  let cursor = byId.get(nodeId)
  while (cursor?.parentId && !seen.has(cursor.parentId)) {
    ancestors.push(cursor.parentId)
    seen.add(cursor.parentId)
    cursor = byId.get(cursor.parentId)
  }
  return ancestors
}

export interface FeatureSearchResult {
  node: FeatureHierarchyNode
  contextLabel: string
}

export function searchHierarchyNodes(
  nodes: readonly FeatureHierarchyNode[],
  rawQuery: string,
): FeatureSearchResult[] {
  const query = rawQuery.trim().toLowerCase()
  if (query.length === 0) {
    return []
  }

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const results: FeatureSearchResult[] = []

  for (const node of nodes) {
    if (node.kind === 'project') {
      continue
    }
    if (!node.title.toLowerCase().includes(query)) {
      continue
    }
    const parent = node.parentId ? byId.get(node.parentId) : undefined
    results.push({
      node,
      contextLabel: parent?.title ?? 'Project',
    })
  }

  return results
}

const FINTRACK_DESCRIPTION_MAP: Record<string, string> = {
  feat_add_tx:
    'Allow users to record income and expenses with an amount, category, date, and note.',
  feat_sign_in: 'Authenticate users securely to access their private ledger.',
  feat_profile: 'Manage account display name and preferences.',
  feat_account_settings: 'Configure currency and workspace settings.',
  feat_categories: 'Organize spending into custom or default categories.',
  feat_tx_history: 'Filter and review recorded income and expense entries.',
  feat_monthly_budget: 'Set monthly spending targets across categories.',
  feat_budget_limits: 'Track threshold alerts when approaching limits.',
  feat_spending_summary: 'Compare planned budgets against actual spending.',
  feat_financial_overview: 'High-level income vs expense metrics.',
  feat_expense_reports: 'Breakdown charts across categories and time ranges.',
  feat_export_data: 'Download structured CSV/PDF transaction summaries.',
  sub_amount: 'Numeric currency input with positive/negative validation.',
  sub_category: 'Choose an existing or custom spending category.',
  sub_note: 'Optional note attached to the recorded transaction.',
}

/**
 * Deterministic fallback/initial top-down branch layout matching FigCraft 32931
 * so first paint and headless JSDOM render without overlaps before ELK worker layout updates.
 */
export function computeDeterministicHierarchyPositions(
  nodes: readonly FeatureHierarchyNode[],
): Record<string, NodePosition> {
  const positions: Record<string, NodePosition> = {}
  const root = nodes.find((n) => n.kind === 'project')
  if (!root) {
    return positions
  }

  const modules = nodes
    .filter((n) => n.kind === 'module' && n.parentId === root.id)
    .sort((a, b) => a.order - b.order)

  const colWidth = 236
  const totalWidth = Math.max(modules.length * colWidth - 36, NODE_DIMENSIONS_BY_KIND.project.width)
  positions[root.id] = {
    x: Math.round(totalWidth / 2 - NODE_DIMENSIONS_BY_KIND.project.width / 2),
    y: 0,
  }

  const moduleY = 112
  modules.forEach((mod, modIdx) => {
    const modX = modIdx * colWidth
    positions[mod.id] = { x: modX, y: moduleY }

    const features = nodes
      .filter((n) => n.kind === 'feature' && n.parentId === mod.id)
      .sort((a, b) => a.order - b.order)

    let cursorY = moduleY + 92
    for (const feat of features) {
      positions[feat.id] = { x: modX + 12, y: cursorY }
      cursorY += 74

      const subfeatures = nodes
        .filter((n) => n.kind === 'subfeature' && n.parentId === feat.id)
        .sort((a, b) => a.order - b.order)

      for (const sub of subfeatures) {
        positions[sub.id] = { x: modX + 32, y: cursorY }
        cursorY += 46
      }
    }
  })

  // Fallback coordinates for orphaned nodes during recovery rendering
  let orphanY = 112
  for (const node of nodes) {
    if (!positions[node.id]) {
      positions[node.id] = { x: modules.length * colWidth + 40, y: orphanY }
      orphanY += 72
    }
  }

  return positions
}

export function buildInitialCanvasStateFromHandoff(
  project: ProjectRecord,
): ProjectFeatureCanvasState | null {
  const handoff = project.featureGenerationHandoff
  if (!handoff) {
    return null
  }

  const siblingOrderCounters = new Map<string, number>()
  const existingRoot = handoff.seedNodes.find((seed) => seed.kind === 'project')
  const syntheticRootId = existingRoot?.id ?? `root_${project.id}`

  const normalizedSeeds = existingRoot
    ? handoff.seedNodes
    : [
        {
          id: syntheticRootId,
          kind: 'project' as const,
          parentId: null,
          title: project.name,
        },
        ...handoff.seedNodes.map((seed) =>
          seed.kind === 'module' && seed.parentId === null
            ? { ...seed, parentId: syntheticRootId }
            : seed,
        ),
      ]

  const nodes: FeatureHierarchyNode[] = normalizedSeeds.map((seed) => {
    const parentKey = seed.parentId ?? '__root__'
    const nextOrder = siblingOrderCounters.get(parentKey) ?? 0
    siblingOrderCounters.set(parentKey, nextOrder + 1)

    const isFintrackFeat = FINTRACK_DESCRIPTION_MAP[seed.id]
    const defaultTitle = seed.kind === 'project' ? project.name : seed.title
    const description =
      seed.kind === 'project'
        ? project.description
        : (isFintrackFeat ??
          (seed.subtitle || (seed.kind === 'feature' ? 'Capability details' : '')))

    return {
      id: seed.id,
      kind: seed.kind,
      parentId: seed.parentId,
      title: defaultTitle,
      description,
      priority: seed.kind === 'feature' || seed.kind === 'subfeature' ? 'must-have' : null,
      order: nextOrder,
    }
  })

  const validation = validateHierarchy(nodes)
  const positions = computeDeterministicHierarchyPositions(nodes)

  return {
    projectId: project.id,
    hierarchyRevision: computeHierarchyRevision(nodes),
    discoveryRevision: handoff.discoveryRevision,
    stackRevision: handoff.stackRevision,
    nodes,
    positions,
    hasInitialLayout: validation.valid ? false : true,
    collapsedIds: [],
    viewport: null,
    partialGeneration: null,
    updatedAt: new Date().toISOString(),
  }
}
