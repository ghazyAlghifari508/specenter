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
  const nodeById = new Map(hierarchyNodes.map((node) => [node.id, node]))
  const nodeIndex = new Map(hierarchyNodes.map((node, index) => [node.id, index]))
  const root = hierarchyNodes.find((node) => node.kind === 'project')
  const projectGroup: ResolvedGroup = {
    key: `project:${root?.id ?? 'project'}`,
    ownerId: root?.id ?? null,
    title: root?.title ?? 'Project foundation',
    sortIndex: -1,
  }

  const resolveGroup = (task: ImplementationTask): ResolvedGroup => {
    for (const subfeatureId of task.subfeatureIds ?? []) {
      const subfeature = nodeById.get(subfeatureId)
      if (subfeature?.kind !== 'subfeature') continue
      const parent = subfeature.parentId ? nodeById.get(subfeature.parentId) : undefined
      if (parent?.kind === 'feature') {
        return {
          key: `owner:${parent.id}`,
          ownerId: parent.id,
          title: parent.title,
          sortIndex: nodeIndex.get(parent.id) ?? Number.MAX_SAFE_INTEGER,
        }
      }
    }
    for (const featureId of task.featureIds) {
      const node = nodeById.get(featureId)
      if (node?.kind === 'feature' || node?.kind === 'module') {
        return {
          key: `owner:${node.id}`,
          ownerId: node.id,
          title: node.title,
          sortIndex: nodeIndex.get(node.id) ?? Number.MAX_SAFE_INTEGER,
        }
      }
    }
    return projectGroup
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
