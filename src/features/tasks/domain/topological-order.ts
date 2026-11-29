import type { ImplementationTask } from '@/schemas/task'
import { findDependencyCycle } from './dependency-validation'

export interface RecommendedOrder {
  /** Stable task IDs in valid implementation order. Empty when the graph is invalid. */
  taskIds: string[]
  hasCycle: boolean
  unresolvedIds: string[]
}

function compareTasks(a: ImplementationTask, b: ImplementationTask): number {
  return a.order - b.order || a.displayId.localeCompare(b.displayId, 'en', { numeric: true })
}

/**
 * Deterministic Kahn traversal. Group/order metadata only breaks ties between
 * tasks whose prerequisites are already satisfied; it never reorders a
 * prerequisite after its dependent.
 */
export function computeRecommendedOrder(tasks: readonly ImplementationTask[]): RecommendedOrder {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const remainingParents = new Map<string, Set<string>>()
  const children = new Map<string, string[]>()

  for (const task of tasks) {
    remainingParents.set(task.id, new Set(task.prerequisiteTaskIds.filter((id) => byId.has(id))))
  }
  for (const task of tasks) {
    for (const prerequisiteId of task.prerequisiteTaskIds) {
      if (!byId.has(prerequisiteId)) {
        continue
      }
      const list = children.get(prerequisiteId) ?? []
      list.push(task.id)
      children.set(prerequisiteId, list)
    }
  }

  const ready = tasks
    .filter((task) => (remainingParents.get(task.id)?.size ?? 0) === 0)
    .sort(compareTasks)
  const taskIds: string[] = []

  while (ready.length > 0) {
    const next = ready.shift()!
    taskIds.push(next.id)
    for (const childId of children.get(next.id) ?? []) {
      const parents = remainingParents.get(childId)
      if (!parents) {
        continue
      }
      parents.delete(next.id)
      if (parents.size === 0) {
        ready.push(byId.get(childId)!)
        ready.sort(compareTasks)
      }
    }
  }

  const unresolvedIds = tasks
    .filter((task) => !taskIds.includes(task.id))
    .sort(compareTasks)
    .map((task) => task.id)

  return {
    taskIds,
    hasCycle: unresolvedIds.length > 0 && findDependencyCycle(tasks) !== null,
    unresolvedIds,
  }
}
