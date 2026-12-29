import type { ImplementationTask } from '@/schemas/task'

export type DependencyIssueCode =
  | 'duplicate-id'
  | 'duplicate-display-id'
  | 'cross-project'
  | 'self-dependency'
  | 'duplicate-dependency'
  | 'missing-prerequisite'
  | 'cycle'

export interface DependencyIssue {
  code: DependencyIssueCode
  message: string
  taskId?: string
  prerequisiteId?: string
}

/**
 * Edges are stored once, as prerequisiteTaskIds on the dependent task.
 * The directed edge is always prerequisite -> dependent.
 */
export function findDependencyCycle(tasks: readonly ImplementationTask[]): string[] | null {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const state = new Map<string, 'visiting' | 'visited'>()
  const trail: string[] = []

  function visit(taskId: string): string[] | null {
    const current = state.get(taskId)
    if (current === 'visiting') {
      const start = trail.indexOf(taskId)
      return [...trail.slice(start), taskId]
    }
    if (current === 'visited') {
      return null
    }
    state.set(taskId, 'visiting')
    trail.push(taskId)
    const task = byId.get(taskId)
    for (const prerequisiteId of task?.prerequisiteTaskIds ?? []) {
      if (!byId.has(prerequisiteId)) {
        continue
      }
      const cycle = visit(prerequisiteId)
      if (cycle) {
        return cycle
      }
    }
    trail.pop()
    state.set(taskId, 'visited')
    return null
  }

  for (const task of tasks) {
    const cycle = visit(task.id)
    if (cycle) {
      return cycle
    }
  }
  return null
}

/**
 * True when adding prerequisiteId as a prerequisite of taskId closes a cycle:
 * the prerequisite already waits, directly or not, for the task.
 */
export function wouldCreateCycle(
  tasks: readonly ImplementationTask[],
  taskId: string,
  prerequisiteId: string,
): boolean {
  if (taskId === prerequisiteId) {
    return true
  }
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const pending = [prerequisiteId]
  const seen = new Set<string>()
  while (pending.length > 0) {
    const current = pending.pop()!
    if (current === taskId) {
      return true
    }
    if (seen.has(current)) {
      continue
    }
    seen.add(current)
    for (const parent of byId.get(current)?.prerequisiteTaskIds ?? []) {
      pending.push(parent)
    }
  }
  return false
}

export function collectDependencyIssues(
  tasks: readonly ImplementationTask[],
  projectId: string,
): DependencyIssue[] {
  const issues: DependencyIssue[] = []
  const ids = new Set<string>()
  const displayIds = new Set<string>()
  const byId = new Map<string, ImplementationTask>()

  for (const task of tasks) {
    if (ids.has(task.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate task identity ${task.id}.`,
        taskId: task.id,
      })
    }
    if (displayIds.has(task.displayId)) {
      issues.push({
        code: 'duplicate-display-id',
        message: `Duplicate task display ID ${task.displayId}.`,
        taskId: task.id,
      })
    }
    if (task.projectId !== projectId) {
      issues.push({
        code: 'cross-project',
        message: `Task ${task.id} belongs to another project.`,
        taskId: task.id,
      })
    }
    ids.add(task.id)
    displayIds.add(task.displayId)
    byId.set(task.id, task)
  }

  for (const task of tasks) {
    const seen = new Set<string>()
    for (const prerequisiteId of task.prerequisiteTaskIds) {
      if (prerequisiteId === task.id) {
        issues.push({
          code: 'self-dependency',
          message: `Task ${task.displayId} cannot depend on itself.`,
          taskId: task.id,
          prerequisiteId,
        })
      }
      if (!byId.has(prerequisiteId)) {
        issues.push({
          code: 'missing-prerequisite',
          message: `Prerequisite ${prerequisiteId} does not exist in this project.`,
          taskId: task.id,
          prerequisiteId,
        })
      }
      if (seen.has(prerequisiteId)) {
        issues.push({
          code: 'duplicate-dependency',
          message: `Duplicate prerequisite ${prerequisiteId} on ${task.displayId}.`,
          taskId: task.id,
          prerequisiteId,
        })
      }
      seen.add(prerequisiteId)
    }
  }

  const cycle = findDependencyCycle(tasks)
  if (cycle) {
    issues.push({
      code: 'cycle',
      message: `Dependency cycle: ${cycle.join(' -> ')}.`,
      taskId: cycle[0],
    })
  }
  return issues
}

/** Every committed graph mutation is validated against this complete check. */
export function isValidDependencyGraph(
  tasks: readonly ImplementationTask[],
  projectId: string,
): boolean {
  return collectDependencyIssues(tasks, projectId).length === 0
}

export function getInvalidPrerequisiteChoices(
  tasks: readonly ImplementationTask[],
  targetTaskId: string,
): Map<string, string> {
  const reasons = new Map<string, string>()
  const byId = new Map(tasks.map((task) => [task.id, task]))
  for (const task of tasks) {
    if (task.id === targetTaskId) {
      reasons.set(task.id, 'A task cannot depend on itself.')
    } else if (!byId.has(task.id)) {
      reasons.set(task.id, 'Task is not part of this project.')
    } else if (wouldCreateCycle(tasks, targetTaskId, task.id)) {
      reasons.set(task.id, 'Would create a dependency cycle.')
    }
  }
  return reasons
}
