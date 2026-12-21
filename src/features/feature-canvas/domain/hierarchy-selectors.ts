import type { Edge } from '@xyflow/react'
import type { ProjectRecord } from '@/schemas/project'
import {
  FEATURE_CANVAS_LAYOUT_VERSION,
  computeHierarchyRevision,
  type FeatureHierarchyNode,
  type FeaturePriority,
  type NodePosition,
  type ProjectFeatureCanvasState,
  type ScopeExclusion,
} from './hierarchy-schema'
import { getDescendantIds, validateHierarchy } from './hierarchy-validation'
import { computeHierarchyLayoutPositions } from '../layout/elk-layout'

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

export function getFeaturePriorityLabel(priority: FeaturePriority | null): string {
  switch (priority) {
    case 'must-have':
      return 'Must have'
    case 'should-have':
      return 'Should have'
    case 'optional':
      return 'Optional'
    default:
      return 'Not set'
  }
}

export function getScopeExclusions(
  state: Pick<ProjectFeatureCanvasState, 'scopeExclusions'> | null | undefined,
): ScopeExclusion[] {
  return state?.scopeExclusions ?? []
}

export function sortNodesByCanonicalOrder(
  nodes: readonly FeatureHierarchyNode[],
): FeatureHierarchyNode[] {
  return [...nodes].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

export function getOrderedModules(nodes: readonly FeatureHierarchyNode[]): FeatureHierarchyNode[] {
  const rootId = nodes.find((node) => node.kind === 'project')?.id
  return sortNodesByCanonicalOrder(
    nodes.filter((node) => node.kind === 'module' && (!rootId || node.parentId === rootId)),
  )
}

/**
 * Generic collapse visibility over any parent-linked node list (canonical
 * hierarchy nodes, derived Task Canvas nodes, and container pseudo-nodes):
 * a node is hidden when any ancestor is collapsed. Collapsed nodes
 * themselves stay visible. Cycle-safe. Shared by Feature Canvas and Task
 * Canvas so both surfaces collapse identically (R38.36.5 §8–9).
 */
export function getHiddenIdsByParent(
  nodes: readonly { id: string; parentId: string | null }[],
  collapsedIds: readonly string[],
): Set<string> {
  const collapsed = new Set(collapsedIds)
  if (collapsed.size === 0) {
    return new Set()
  }
  const parentById = new Map(nodes.map((node) => [node.id, node.parentId]))
  const hidden = new Set<string>()
  for (const node of nodes) {
    const seen = new Set<string>([node.id])
    let cursor = parentById.get(node.id)
    while (cursor && !seen.has(cursor)) {
      if (collapsed.has(cursor)) {
        hidden.add(node.id)
        break
      }
      seen.add(cursor)
      cursor = parentById.get(cursor)
    }
  }
  return hidden
}

export function getHiddenNodeIds(
  nodes: readonly FeatureHierarchyNode[],
  collapsedIds: readonly string[],
): Set<string> {
  return getHiddenIdsByParent(nodes, collapsedIds)
}

function sortCanonical(nodes: readonly FeatureHierarchyNode[]): FeatureHierarchyNode[] {
  return [...nodes].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

export interface SubfeatureGroup {
  featureId: string
  featureTitle: string
  /** Valid subfeatures of the feature in canonical order. */
  subfeatures: FeatureHierarchyNode[]
}

/**
 * Single shared subfeature grouping for Feature Canvas and Task Canvas
 * (R38.36.5 §7–8): a group exists only when the parent is a valid feature
 * with at least one valid subfeature record. With `collapsedIds`, only
 * groups whose feature and subfeatures are all visible are returned, so a
 * collapsed feature (or collapsed ancestor module) yields no group.
 * Without `collapsedIds`, every valid group in the canonical hierarchy is
 * returned in deterministic feature order.
 */
export function getSubfeatureGroups(
  nodes: readonly FeatureHierarchyNode[],
  collapsedIds?: readonly string[],
): SubfeatureGroup[] {
  const hidden =
    collapsedIds && collapsedIds.length > 0 ? getHiddenNodeIds(nodes, collapsedIds) : null
  const features = sortCanonical(nodes.filter((node) => node.kind === 'feature'))
  const groups: SubfeatureGroup[] = []
  for (const feature of features) {
    if (hidden?.has(feature.id)) {
      continue
    }
    const subfeatures = sortCanonical(
      nodes.filter(
        (candidate) =>
          candidate.kind === 'subfeature' &&
          candidate.parentId === feature.id &&
          !hidden?.has(candidate.id),
      ),
    )
    if (subfeatures.length === 0) {
      continue
    }
    groups.push({ featureId: feature.id, featureTitle: feature.title, subfeatures })
  }
  return groups
}

export function getVisibleSubfeatureGroups(
  nodes: readonly FeatureHierarchyNode[],
  collapsedIds: readonly string[],
): SubfeatureGroup[] {
  return getSubfeatureGroups(nodes, collapsedIds)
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
 * Deterministic fallback/initial layout: delegates to the shared hierarchy
 * layout engine so first paint matches the auto-layout arrangement exactly.
 */
export function computeDeterministicHierarchyPositions(
  nodes: readonly FeatureHierarchyNode[],
): Record<string, NodePosition> {
  return computeHierarchyLayoutPositions(nodes)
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
    layoutVersion: FEATURE_CANVAS_LAYOUT_VERSION,
    collapsedIds: [],
    viewport: null,
    partialGeneration: null,
    scopeExclusions: [],
    updatedAt: new Date().toISOString(),
  }
}

/**
 * Drops freshly generated candidate nodes that reintroduce an excluded
 * capability (R39.3 §20): matches by branch identity, branch kind+title, or a
 * manually recorded exclusion title, including the matched node's subtree.
 */
export function filterExcludedCandidateNodes(
  nodes: readonly FeatureHierarchyNode[],
  exclusions: readonly ScopeExclusion[],
): FeatureHierarchyNode[] {
  if (exclusions.length === 0) {
    return [...nodes]
  }
  const branchIds = new Set(exclusions.flatMap((item) => item.branchNodes.map((n) => n.id)))
  const branchKeys = new Set(
    exclusions.flatMap((item) =>
      item.branchNodes.map((n) => `${n.kind}:${n.title.trim().toLowerCase()}`),
    ),
  )
  const manualTitles = new Set(
    exclusions
      .filter((item) => item.branchNodes.length === 0)
      .map((item) => item.title.trim().toLowerCase()),
  )
  const directRemoved = new Set(
    nodes
      .filter(
        (node) =>
          node.kind !== 'project' &&
          (branchIds.has(node.id) ||
            branchKeys.has(`${node.kind}:${node.title.trim().toLowerCase()}`) ||
            manualTitles.has(node.title.trim().toLowerCase())),
      )
      .map((node) => node.id),
  )
  if (directRemoved.size === 0) {
    return [...nodes]
  }
  const removed = new Set<string>()
  for (const id of directRemoved) {
    removed.add(id)
    for (const descendantId of getDescendantIds(nodes, id)) {
      removed.add(descendantId)
    }
  }
  return nodes.filter((node) => !removed.has(node.id))
}

export function canRecoverFeatureCanvas(state: ProjectFeatureCanvasState | null): boolean {
  return Boolean(
    state &&
    state.nodes.some(({ kind }) => kind === 'project') &&
    !state.nodes.some(({ kind }) => kind === 'module'),
  )
}

export function rebuildEmptyFeatureCanvas(
  next: ProjectFeatureCanvasState,
  previous: ProjectFeatureCanvasState,
): ProjectFeatureCanvasState {
  const previousRoot = previous.nodes.find((node) => node.kind === 'project')
  const generatedRoot = next.nodes.find((node) => node.kind === 'project')
  if (!previousRoot || !generatedRoot) return next
  const exclusions = previous.scopeExclusions
  const nodes = filterExcludedCandidateNodes(next.nodes, exclusions).map((node) => {
    if (node.kind === 'project') return previousRoot
    return node.parentId === generatedRoot.id ? { ...node, parentId: previousRoot.id } : node
  })
  return {
    ...next,
    nodes,
    positions: computeDeterministicHierarchyPositions(nodes),
    scopeExclusions: exclusions,
    hierarchyRevision: computeHierarchyRevision(nodes, exclusions),
  }
}
