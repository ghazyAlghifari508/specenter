import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ImplementationTask } from '@/schemas/task'

export interface TaskListGroup {
  key: string
  ownerId: string | null
  title: string
  tasks: ImplementationTask[]
  doneCount: number
  totalCount: number
}

export interface TaskOwnerResolution {
  ownerId: string | null
  /** Primary owner for compact surfaces: parent feature for subfeature-owned tasks. */
  ownerTitle: string
  featureTitle: string | null
  subfeatureTitle: string | null
  isProjectLevel: boolean
}

interface OwnerContext {
  nodeById: Map<string, FeatureHierarchyNode>
  nodeIndex: Map<string, number>
  root: FeatureHierarchyNode | undefined
}

function buildOwnerContext(
  hierarchyNodes: readonly FeatureHierarchyNode[],
): OwnerContext {
  return {
    nodeById: new Map(hierarchyNodes.map((node) => [node.id, node])),
    nodeIndex: new Map(hierarchyNodes.map((node, index) => [node.id, index])),
    root: hierarchyNodes.find((node) => node.kind === 'project'),
  }
}

/**
 * Resolves a task's canonical feature ownership (R38.20 §18): valid
 * subfeature ownership keeps the specific subfeature for detail surfaces and
 * rolls compact surfaces up to the parent feature; valid feature/module
 * ownership resolves to that node; anything else is project-level.
 */
export function resolveTaskOwner(
  task: ImplementationTask,
  hierarchyNodes: readonly FeatureHierarchyNode[],
): TaskOwnerResolution {
  const { nodeById, root } = buildOwnerContext(hierarchyNodes)
  for (const subfeatureId of task.subfeatureIds ?? []) {
    const subfeature = nodeById.get(subfeatureId)
    if (subfeature?.kind !== 'subfeature') continue
    const parent = subfeature.parentId ? nodeById.get(subfeature.parentId) : undefined
    if (parent?.kind === 'feature') {
      return {
        ownerId: parent.id,
        ownerTitle: parent.title,
        featureTitle: parent.title,
        subfeatureTitle: subfeature.title,
        isProjectLevel: false,
      }
    }
  }
  for (const featureId of task.featureIds) {
    const node = nodeById.get(featureId)
    if (node?.kind === 'feature' || node?.kind === 'module') {
      return {
        ownerId: node.id,
        ownerTitle: node.title,
        featureTitle: node.kind === 'feature' ? node.title : null,
        isProjectLevel: false,
        subfeatureTitle: null,
      }
    }
  }
  return {
    ownerId: root?.id ?? null,
    ownerTitle: root?.title ?? 'Project foundation',
    featureTitle: null,
    subfeatureTitle: null,
    isProjectLevel: true,
  }
}

/** Compact owner label for cards and other dense surfaces. */
export function getTaskOwnerTitle(
  task: ImplementationTask,
  hierarchyNodes: readonly FeatureHierarchyNode[],
): string {
  return resolveTaskOwner(task, hierarchyNodes).ownerTitle
}
interface ResolvedGroup {
  key: string
  ownerId: string | null
  title: string
  sortIndex: number
}

/**
 * Groups already phase-scoped tasks by their primary feature owner for the
 * implementation List (R38.19 §18–22). Subfeature-owned tasks roll up to the
 * parent feature without duplication; module-owned tasks keep a module group;
 * everything else lands in one project-level group. Input order (the canonical
 * recommended order) is preserved inside each group, and counts describe only
 * the tasks passed in.
 */
export function buildTaskListGroups(
  tasks: readonly ImplementationTask[],
  hierarchyNodes: readonly FeatureHierarchyNode[],
): TaskListGroup[] {
  const { nodeIndex } = buildOwnerContext(hierarchyNodes)
  const resolveGroup = (task: ImplementationTask): ResolvedGroup => {
    const owner = resolveTaskOwner(task, hierarchyNodes)
    const isProject = owner.isProjectLevel
    if (isProject) {
      return {
        key: `project:${owner.ownerId ?? 'project'}`,
        ownerId: owner.ownerId,
        title: owner.ownerTitle,
        sortIndex: -1,
      }
    }
    return {
      key: `owner:${owner.ownerId}`,
      ownerId: owner.ownerId,
      title: owner.ownerTitle,
      sortIndex: nodeIndex.get(owner.ownerId ?? '') ?? Number.MAX_SAFE_INTEGER,
    }
  }

  const buckets = new Map<string, { resolved: ResolvedGroup; tasks: ImplementationTask[] }>()
  for (const task of tasks) {
    const resolved = resolveGroup(task)
    const bucket = buckets.get(resolved.key)
    if (bucket) {
      bucket.tasks.push(task)
    } else {
      buckets.set(resolved.key, { resolved, tasks: [task] })
    }
  }

  return [...buckets.values()]
    .sort((a, b) => a.resolved.sortIndex - b.resolved.sortIndex)
    .map(({ resolved, tasks: grouped }) => ({
      key: resolved.key,
      ownerId: resolved.ownerId,
      title: resolved.title,
      tasks: grouped,
      doneCount: grouped.filter((task) => task.status === 'Done').length,
      totalCount: grouped.length,
    }))
}

export type TaskSelectionState = 'all' | 'some' | 'none'

/** Tri-state of a checkbox covering `taskIds` against the selected id set. */
export function getTaskSelectionState(
  selectedTaskIds: readonly string[],
  taskIds: readonly string[],
): TaskSelectionState {
  if (taskIds.length === 0) return 'none'
  const selected = new Set(selectedTaskIds)
  const count = taskIds.filter((id) => selected.has(id)).length
  if (count === 0) return 'none'
  return count === taskIds.length ? 'all' : 'some'
}
