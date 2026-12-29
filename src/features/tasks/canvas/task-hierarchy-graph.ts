import { measureCapabilityNodeDimensions } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { getHiddenIdsByParent } from '@/features/feature-canvas/domain/hierarchy-selectors'
import {
  type HierarchyLayoutNode,
  type NodeDimensionsMap,
  TASKS_CONTAINER_KIND,
  measureTasksContainer,
  previewTaskCount,
  tasksContainerNodeId,
} from '@/features/feature-canvas/layout/elk-layout'
import type { BuildPlanUnit } from '@/features/tasks/domain/generation/provisional-plan'
import { getGroupLabel } from '@/features/tasks/domain/task-selectors'
import type { ImplementationTask } from '@/schemas/task'

export {
  measureTasksContainer,
  tasksContainerNodeId,
} from '@/features/feature-canvas/layout/elk-layout'

/** Derived Task Canvas presentation ids. Never canonical hierarchy ids. */
export const FOUNDATION_NODE_ID = 'derived:foundation'
export const RECOVERY_NODE_ID = 'derived:recovery'
export const RECOVERY_GROUP_ID = 'derived:recovery:unresolved'
export const SYNTHETIC_PROJECT_NODE_ID = 'project'

export interface TaskContainerPreviewTask {
  id: string
  displayId: string
  title: string
  status: ImplementationTask['status']
  done: boolean
  /** Canonical direct owner (capability or behavior) of this task. */
  directOwnerId: string
  directOwnerTitle: string
}

export type TaskContainerBranchKind = 'feature' | 'foundation' | 'module-technical' | 'recovery'

/** Why a product branch is not fully planned yet; absent once it is. */
export type TaskContainerState = Exclude<BuildPlanUnit['status'], 'ready'>

export interface TaskContainerInfo {
  /** Stable canvas node id, unique per branch owner. */
  id: string
  /** Capability id for product branches; derived technical-group id otherwise. */
  ownerId: string
  ownerKind: FeatureHierarchyNode['kind']
  ownerTitle: string
  /** How this task group attaches to the hierarchy. */
  branchKind: TaskContainerBranchKind
  /** Canonical parent of the owning capability (area, Foundation, or recovery root). */
  parentId: string | null
  /**
   * Complete aggregated collection in canonical workspace order:
   * capability-direct tasks plus every behavior-owned task of that capability
   * (or the derived technical-group collection). Each task appears in exactly
   * one task group. Canonical task objects are referenced, never mutated.
   */
  tasks: ImplementationTask[]
  previewTasks: TaskContainerPreviewTask[]
  doneCount: number
  totalCount: number
  /** Generation state of the owning capability while its tasks are incomplete. */
  state?: TaskContainerState
}

export type DerivedHierarchyNodeKind =
  | 'synthetic-project'
  | 'foundation'
  | 'foundation-group'
  | 'module-group'
  | 'recovery'
  | 'recovery-group'

/**
 * Presentation-only hierarchy node derived from canonical task metadata.
 * Rendered with the existing area/capability/project node components; never
 * inserted into the canonical product hierarchy and never counted in
 * canonical area/capability counts.
 */
export interface DerivedHierarchyNode {
  id: string
  kind: 'project' | 'module' | 'feature'
  parentId: string | null
  title: string
  order: number
  derivedKind: DerivedHierarchyNodeKind
  /** Owning canonical area for module-technical groups, else null. */
  moduleId: string | null
  /** Technical taxonomy key for derived groups, else null. */
  groupKey: string | null
}

export interface TaskHierarchyGraph {
  containers: TaskContainerInfo[]
  containersByOwner: Map<string, TaskContainerInfo>
  /** Derived (presentation-only) hierarchy nodes: Foundation, technical groups, recovery. */
  derivedNodes: DerivedHierarchyNode[]
  derivedNodeById: Map<string, DerivedHierarchyNode>
  foundationNodeId: string | null
  recoveryNodeId: string | null
  /** Tasks whose references resolve to no valid hierarchy node, in input order. */
  unresolvedTasks: ImplementationTask[]
  /** Canonical graph nodes (behaviors embedded inside capabilities) plus derived nodes and task groups. */
  layoutNodes: HierarchyLayoutNode[]
  dimensions: NodeDimensionsMap
}

export interface TaskDirectOwner {
  id: string
  kind: FeatureHierarchyNode['kind']
  title: string
}

/**
 * First valid canonical owner reference (behaviors before capabilities, in
 * declared order). Drill-down surfaces use this to show whether a task is
 * capability-direct or belongs to a specific behavior, even though the
 * Build Map aggregates tasks per capability branch.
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

export type TaskOwnership =
  | { kind: 'feature'; featureId: string }
  | { kind: 'module'; moduleId: string }
  | { kind: 'foundation' }
  | { kind: 'unresolved' }

/**
 * Canonical ownership resolution. The first reference that resolves to a
 * valid product ancestor wins (behavior → its valid parent capability, or a
 * capability/area reference directly). Tasks with no references, or
 * references only to the project root, are intentional project-wide work
 * with no product owner. Tasks whose references are all missing or invalid
 * are unresolved: they are preserved in the recovery group and must not be
 * reclassified as Foundation, because a broken reference does not make a
 * task technical infrastructure.
 */
export function resolveTaskOwnership(
  task: ImplementationTask,
  nodeById: ReadonlyMap<string, FeatureHierarchyNode>,
): TaskOwnership {
  let sawReference = false
  let sawProjectReference = false
  for (const candidate of [...(task.subfeatureIds ?? []), ...task.featureIds]) {
    sawReference = true
    const node = nodeById.get(candidate)
    if (!node) {
      continue
    }
    if (node.kind === 'subfeature') {
      const parent = node.parentId ? nodeById.get(node.parentId) : undefined
      if (parent?.kind === 'feature') {
        return { kind: 'feature', featureId: parent.id }
      }
      continue
    }
    if (node.kind === 'feature') {
      return { kind: 'feature', featureId: node.id }
    }
    if (node.kind === 'module') {
      return { kind: 'module', moduleId: node.id }
    }
    sawProjectReference = true
  }
  if (sawProjectReference || !sawReference) {
    return { kind: 'foundation' }
  }
  return { kind: 'unresolved' }
}

interface TechnicalGroupDef {
  key: string
  title: string
  pattern: RegExp
}

/** Display order for the technical taxonomy. */
const TECHNICAL_GROUP_ORDER: Record<string, number> = {
  'project-setup': 0,
  'shared-ui-system': 1,
  'data-services': 2,
  'auth-access': 3,
  'api-foundation': 4,
  'integration-verification': 5,
}

/**
 * Title-pattern priority for classifying ownerless/area-wide tasks.
 * Specific infrastructure signals are tested before generic project-setup
 * signals so e.g. "Set up shared design system" lands in Shared UI system,
 * not Project setup. Group metadata wins for verification tasks.
 */
const TECHNICAL_GROUP_PATTERNS: TechnicalGroupDef[] = [
  {
    key: 'integration-verification',
    title: 'Integration & verification',
    pattern: /\b(verify|verification|integrat\w*)\b/,
  },
  {
    key: 'shared-ui-system',
    title: 'Shared UI system',
    pattern:
      /(design system|shared ui|design tokens?|typography|visual foundation|shared (components?|interface|primitives?)|interface primitives)/,
  },
  {
    key: 'data-services',
    title: 'Data & services',
    pattern: /(data models?|persistence|database|data storage|storage|migrations?|serialization)/,
  },
  {
    key: 'auth-access',
    title: 'Authentication & access',
    pattern: /(auth\w*|access|isolation|permissions?|sessions?|sign[ -]?in|log ?in|user accounts?)/,
  },
  {
    key: 'api-foundation',
    title: 'API foundation',
    pattern: /(\bapi\b|routing|error handling|request validation)/,
  },
  {
    key: 'project-setup',
    title: 'Project setup',
    pattern:
      /(initiali[sz]\w*|bootstrap|project setup|application shell|\bshell\b|tooling|project structure)/,
  },
]

const TECHNICAL_GROUP_TITLES: Record<string, string> = Object.fromEntries(
  TECHNICAL_GROUP_PATTERNS.map((def) => [def.key, def.title]),
)

/**
 * Derives the technical group for a task without a product-capability owner
 * from its structured metadata (groupId first for verification, then the
 * task title's infrastructure signals, then the groupId label). Only
 * groups that actually receive tasks are ever created.
 */
function classifyTechnicalGroup(task: ImplementationTask): { key: string; title: string } {
  if (task.groupId === 'verification') {
    return { key: 'integration-verification', title: 'Integration & verification' }
  }
  const title = task.title.toLowerCase()
  for (const def of TECHNICAL_GROUP_PATTERNS) {
    if (def.pattern.test(title)) {
      return { key: def.key, title: def.title }
    }
  }
  const slug = task.groupId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return { key: slug ? `group-${slug}` : 'group-other', title: getGroupLabel(task.groupId) }
}

function technicalGroupOrder(key: string): number {
  return TECHNICAL_GROUP_ORDER[key] ?? (TECHNICAL_GROUP_TITLES[key] ? 50 : 100)
}

interface BranchEntry {
  task: ImplementationTask
  direct: TaskDirectOwner | null
}

interface TechnicalBucket {
  id: string
  title: string
  groupKey: string
  branchKind: 'foundation' | 'module-technical'
  /** Foundation node id or owning canonical area id. */
  parentId: string
  moduleId: string | null
  firstSeen: number
  entries: BranchEntry[]
}

/**
 * Derives the Build Map graph from the confirmed Features Map hierarchy and
 * the canonical task artifact. Pure presentation data: task objects,
 * prerequisites, and hierarchy nodes are never mutated.
 *
 * Structure: Project → Area → Capability (behaviors embedded; task group
 * directly attached) for product work; Project → Foundation → technical
 * group → task group for ownerless project-wide work; Project → Area →
 * technical group → task group for area-wide work; the recovery branch
 * preserves tasks with unresolved references. Behaviors are never separate
 * graph nodes and no synthetic intermediate subfeatures container exists.
 *
 * `units` are the capabilities of a plan that is still being generated. A
 * capability that is not fully planned keeps its task group with that state
 * even before it has a task.
 */
export function buildTaskHierarchyGraph(
  hierarchyNodes: readonly FeatureHierarchyNode[],
  tasks: readonly ImplementationTask[],
  units: readonly BuildPlanUnit[] = [],
): TaskHierarchyGraph {
  const nodeById = new Map(hierarchyNodes.map((node) => [node.id, node]))
  const root = hierarchyNodes.find((node) => node.kind === 'project')
  const projectRootId = root?.id ?? SYNTHETIC_PROJECT_NODE_ID

  const tasksByFeature = new Map<string, BranchEntry[]>()
  const foundationBuckets = new Map<string, TechnicalBucket>()
  const moduleBuckets = new Map<string, TechnicalBucket>()
  const unresolvedTasks: ImplementationTask[] = []
  const recoveryEntries: BranchEntry[] = []
  let bucketSequence = 0

  const bucketFor = (
    map: Map<string, TechnicalBucket>,
    id: string,
    create: () => TechnicalBucket,
  ): TechnicalBucket => {
    const existing = map.get(id)
    if (existing) {
      return existing
    }
    const bucket = create()
    map.set(id, bucket)
    return bucket
  }

  for (const task of tasks) {
    const entry: BranchEntry = { task, direct: resolveTaskDirectOwner(task, nodeById) }
    const ownership = resolveTaskOwnership(task, nodeById)
    if (ownership.kind === 'feature') {
      const owned = tasksByFeature.get(ownership.featureId)
      if (owned) {
        owned.push(entry)
      } else {
        tasksByFeature.set(ownership.featureId, [entry])
      }
      continue
    }
    if (ownership.kind === 'unresolved') {
      unresolvedTasks.push(task)
      recoveryEntries.push(entry)
      continue
    }
    const group = classifyTechnicalGroup(task)
    if (ownership.kind === 'foundation') {
      const bucket = bucketFor(foundationBuckets, `${FOUNDATION_NODE_ID}:${group.key}`, () => ({
        id: `${FOUNDATION_NODE_ID}:${group.key}`,
        title: group.title,
        groupKey: group.key,
        branchKind: 'foundation',
        parentId: FOUNDATION_NODE_ID,
        moduleId: null,
        firstSeen: bucketSequence++,
        entries: [],
      }))
      bucket.entries.push(entry)
    } else {
      const bucketId = `derived:module:${ownership.moduleId}:${group.key}`
      const bucket = bucketFor(moduleBuckets, bucketId, () => ({
        id: bucketId,
        title: group.title,
        groupKey: group.key,
        branchKind: 'module-technical',
        parentId: ownership.moduleId,
        moduleId: ownership.moduleId,
        firstSeen: bucketSequence++,
        entries: [],
      }))
      bucket.entries.push(entry)
    }
  }

  const sortBuckets = (buckets: Iterable<TechnicalBucket>): TechnicalBucket[] =>
    [...buckets].sort(
      (a, b) =>
        technicalGroupOrder(a.groupKey) - technicalGroupOrder(b.groupKey) ||
        a.firstSeen - b.firstSeen ||
        a.id.localeCompare(b.id),
    )
  const sortedFoundationBuckets = sortBuckets(foundationBuckets.values())
  const sortedModuleBuckets = sortBuckets(moduleBuckets.values())

  // Derived presentation nodes. Foundation sorts before the canonical
  // areas; recovery sorts after everything; module-technical groups
  // sort after the area's product capabilities.
  const derivedNodes: DerivedHierarchyNode[] = []
  const derivedNodeById = new Map<string, DerivedHierarchyNode>()
  const addDerived = (node: DerivedHierarchyNode) => {
    derivedNodes.push(node)
    derivedNodeById.set(node.id, node)
  }

  if (!root && hierarchyNodes.length === 0 && tasks.length > 0) {
    addDerived({
      id: SYNTHETIC_PROJECT_NODE_ID,
      kind: 'project',
      parentId: null,
      title: 'Project',
      order: 0,
      derivedKind: 'synthetic-project',
      moduleId: null,
      groupKey: null,
    })
  }
  if (sortedFoundationBuckets.length > 0) {
    addDerived({
      id: FOUNDATION_NODE_ID,
      kind: 'module',
      parentId: projectRootId,
      title: 'Foundation',
      order: -1,
      derivedKind: 'foundation',
      moduleId: null,
      groupKey: null,
    })
    sortedFoundationBuckets.forEach((bucket, index) => {
      addDerived({
        id: bucket.id,
        kind: 'feature',
        parentId: FOUNDATION_NODE_ID,
        title: bucket.title,
        order: index,
        derivedKind: 'foundation-group',
        moduleId: null,
        groupKey: bucket.groupKey,
      })
    })
  }
  const moduleGroupIndex = new Map<string, number>()
  for (const bucket of sortedModuleBuckets) {
    const index = moduleGroupIndex.get(bucket.parentId) ?? 0
    moduleGroupIndex.set(bucket.parentId, index + 1)
    addDerived({
      id: bucket.id,
      kind: 'feature',
      parentId: bucket.parentId,
      title: bucket.title,
      order: 1000 + index,
      derivedKind: 'module-group',
      moduleId: bucket.moduleId,
      groupKey: bucket.groupKey,
    })
  }
  if (recoveryEntries.length > 0) {
    addDerived({
      id: RECOVERY_NODE_ID,
      kind: 'module',
      parentId: projectRootId,
      title: 'Unresolved',
      order: 1_000_000,
      derivedKind: 'recovery',
      moduleId: null,
      groupKey: null,
    })
    addDerived({
      id: RECOVERY_GROUP_ID,
      kind: 'feature',
      parentId: RECOVERY_NODE_ID,
      title: 'Unresolved tasks',
      order: 0,
      derivedKind: 'recovery-group',
      moduleId: null,
      groupKey: 'unresolved',
    })
  }

  const behaviorCountByFeature = new Map<string, number>()
  for (const node of hierarchyNodes) {
    if (node.kind !== 'subfeature' || !node.parentId) continue
    behaviorCountByFeature.set(node.parentId, (behaviorCountByFeature.get(node.parentId) ?? 0) + 1)
  }

  const containers: TaskContainerInfo[] = []
  const containersByOwner = new Map<string, TaskContainerInfo>()
  const dimensions: NodeDimensionsMap = {}

  const buildContainer = (
    ownerId: string,
    ownerKind: FeatureHierarchyNode['kind'],
    ownerTitle: string,
    branchKind: TaskContainerBranchKind,
    parentId: string | null,
    entries: BranchEntry[],
    state?: TaskContainerState,
  ): TaskContainerInfo => {
    const ownedTasks = entries.map((entry) => entry.task)
    const fallbackDirect: TaskDirectOwner = { id: ownerId, kind: ownerKind, title: ownerTitle }
    const container: TaskContainerInfo = {
      id: tasksContainerNodeId(ownerId),
      ownerId,
      ownerKind,
      ownerTitle,
      branchKind,
      parentId,
      tasks: ownedTasks,
      previewTasks: entries
        .slice(0, previewTaskCount(entries.length, Boolean(state)))
        .map((entry) => {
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
      ...(state ? { state } : {}),
    }
    containersByOwner.set(ownerId, container)
    dimensions[container.id] = measureTasksContainer(container.totalCount, Boolean(state))
    return container
  }

  const stateByFeature = new Map(
    units.flatMap((unit) =>
      unit.status === 'ready' ? [] : [[unit.featureId, unit.status] as const],
    ),
  )

  // Product-capability task groups in canonical hierarchy order.
  for (const node of hierarchyNodes) {
    if (node.kind !== 'feature') {
      continue
    }
    dimensions[node.id] = measureCapabilityNodeDimensions(behaviorCountByFeature.get(node.id) ?? 0)
    const entries = tasksByFeature.get(node.id) ?? []
    const state = stateByFeature.get(node.id)
    if (entries.length > 0 || state) {
      containers.push(
        buildContainer(node.id, 'feature', node.title, 'feature', node.parentId, entries, state),
      )
    }
  }
  for (const bucket of sortedFoundationBuckets) {
    containers.push(
      buildContainer(
        bucket.id,
        'feature',
        bucket.title,
        'foundation',
        FOUNDATION_NODE_ID,
        bucket.entries,
      ),
    )
  }
  for (const bucket of sortedModuleBuckets) {
    containers.push(
      buildContainer(
        bucket.id,
        'feature',
        bucket.title,
        'module-technical',
        bucket.parentId,
        bucket.entries,
      ),
    )
  }
  if (recoveryEntries.length > 0) {
    containers.push(
      buildContainer(
        RECOVERY_GROUP_ID,
        'feature',
        'Unresolved tasks',
        'recovery',
        RECOVERY_NODE_ID,
        recoveryEntries,
      ),
    )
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
    ...derivedNodes.map((node) => ({
      id: node.id,
      kind: node.kind,
      parentId: node.parentId,
      order: node.order,
    })),
    ...containers.map((container) => ({
      id: container.id,
      kind: TASKS_CONTAINER_KIND,
      // Task groups attach directly to their owning capability/derived group.
      parentId: container.ownerId,
      order: 0,
    })),
  ]

  return {
    containers,
    containersByOwner,
    derivedNodes,
    derivedNodeById,
    foundationNodeId: sortedFoundationBuckets.length > 0 ? FOUNDATION_NODE_ID : null,
    recoveryNodeId: recoveryEntries.length > 0 ? RECOVERY_NODE_ID : null,
    unresolvedTasks,
    layoutNodes,
    dimensions,
  }
}

/**
 * Collapse projection over a built graph: a task group or derived node is
 * visible only when neither it nor any ancestor (capability, area,
 * Foundation, recovery branch) is collapsed. Pure filtering — canonical data
 * is never mutated, and removing a collapsed id restores the actual children.
 */
export function filterVisibleTaskHierarchyGraph(
  graph: TaskHierarchyGraph,
  collapsedIds: readonly string[],
): TaskHierarchyGraph {
  if (collapsedIds.length === 0) {
    return graph
  }
  const hidden = getHiddenIdsByParent(graph.layoutNodes, collapsedIds)
  const visibleLayoutNodes = graph.layoutNodes.filter((node) => !hidden.has(node.id))
  const visibleIds = new Set(visibleLayoutNodes.map((node) => node.id))
  const containers = graph.containers.filter((container) => visibleIds.has(container.id))
  const derivedNodes = graph.derivedNodes.filter((node) => visibleIds.has(node.id))
  const collapsedSet = new Set(collapsedIds)
  const dimensions: NodeDimensionsMap = { ...graph.dimensions }
  for (const node of visibleLayoutNodes) {
    if (node.kind === 'feature' && collapsedSet.has(node.id)) {
      dimensions[node.id] = measureCapabilityNodeDimensions(0, true)
    }
  }
  return {
    ...graph,
    containers,
    containersByOwner: new Map(containers.map((container) => [container.ownerId, container])),
    derivedNodes,
    derivedNodeById: new Map(derivedNodes.map((node) => [node.id, node])),
    foundationNodeId: visibleIds.has(FOUNDATION_NODE_ID) ? graph.foundationNodeId : null,
    recoveryNodeId: visibleIds.has(RECOVERY_NODE_ID) ? graph.recoveryNodeId : null,
    layoutNodes: visibleLayoutNodes,
    dimensions,
  }
}

/**
 * Phase projection over a graph built from phase-scoped tasks: the builder
 * already scoped every task group — including previews/counts, dimensions,
 * and Foundation/technical buckets — to the matching tasks, so this retains
 * only the canonical branches that own surviving task groups: those
 * capabilities, their area ancestors, the project root, and derived task
 * branches. Unrelated branches are removed whole, leaving no empty areas,
 * orphan task groups, or disconnected nodes. Pure presentation filtering —
 * canonical tasks and hierarchy data are never mutated.
 */
export function filterTaskHierarchyGraphToPopulatedBranches(
  graph: TaskHierarchyGraph,
): TaskHierarchyGraph {
  const derivedIds = new Set(graph.derivedNodes.map((node) => node.id))
  const canonicalById = new Map(
    graph.layoutNodes.filter((node) => !derivedIds.has(node.id)).map((node) => [node.id, node]),
  )
  const survivingFeatureIds = new Set<string>()
  for (const container of graph.containers) {
    if (canonicalById.get(container.ownerId)?.kind === 'feature') {
      survivingFeatureIds.add(container.ownerId)
    }
  }
  const survivingModuleIds = new Set<string>()
  for (const featureId of survivingFeatureIds) {
    const parentId = canonicalById.get(featureId)?.parentId
    if (parentId) survivingModuleIds.add(parentId)
  }
  for (const node of graph.derivedNodes) {
    if (node.derivedKind === 'module-group' && node.parentId) {
      survivingModuleIds.add(node.parentId)
    }
  }
  const layoutNodes = graph.layoutNodes.filter((node) => {
    if (derivedIds.has(node.id)) return true
    if (node.kind === TASKS_CONTAINER_KIND) return true
    if (node.kind === 'project') return true
    if (node.kind === 'module') return survivingModuleIds.has(node.id)
    if (node.kind === 'feature') return survivingFeatureIds.has(node.id)
    return false
  })
  return {
    ...graph,
    layoutNodes,
  }
}

export type TaskHierarchyEdgeKind = 'hierarchy' | 'tasks'

export interface TaskHierarchyEdgeSpec {
  id: string
  source: string
  target: string
  edgeKind: TaskHierarchyEdgeKind
}

/**
 * Logical connections for the visible graph: area/capability (canonical or
 * derived) nodes connect from their parent; each task group connects
 * directly from the capability or derived group that owns it. Never from the
 * project root or an area. Both endpoints must be visible, so collapsing a
 * branch removes its edges.
 */
export function buildTaskHierarchyEdges(
  graph: TaskHierarchyGraph,
  visibleLayoutNodeIds: ReadonlySet<string>,
): TaskHierarchyEdgeSpec[] {
  const edges: TaskHierarchyEdgeSpec[] = []
  for (const node of graph.layoutNodes) {
    if (
      !node.parentId ||
      !visibleLayoutNodeIds.has(node.id) ||
      !visibleLayoutNodeIds.has(node.parentId)
    ) {
      continue
    }
    if (node.kind === 'module' || node.kind === 'feature') {
      edges.push({
        id: `e_${node.parentId}__${node.id}`,
        source: node.parentId,
        target: node.id,
        edgeKind: 'hierarchy',
      })
    } else if (node.kind === TASKS_CONTAINER_KIND) {
      edges.push({
        id: `e_${node.parentId}__${node.id}`,
        source: node.parentId,
        target: node.id,
        edgeKind: 'tasks',
      })
    }
  }
  return edges
}
