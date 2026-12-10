import type { TaskGenerationResult, TaskSeed } from '@/schemas/task'

export interface TaskSeedIssue {
  path: string
  message: string
  taskId?: string
}

export function validateTaskGenerationResult(
  result: TaskGenerationResult,
  projectId: string,
): TaskSeedIssue[] {
  const issues: TaskSeedIssue[] = []
  const add = (path: string, message: string, taskId?: string) => {
    issues.push({ path, message, taskId })
  }

  if (result.projectId !== projectId) {
    add('projectId', 'Task seed belongs to another project.')
  }
  const byId = new Map<string, TaskSeed>()
  const displayIds = new Set<string>()
  for (const task of result.tasks) {
    if (byId.has(task.id)) {
      add('id', `Duplicate task identity ${task.id}.`, task.id)
    }
    if (displayIds.has(task.displayId)) {
      add('displayId', `Duplicate task display identity ${task.displayId}.`, task.id)
    }
    if (!task.title.trim()) {
      add('title', 'Task title must contain meaningful text.', task.id)
    }
    byId.set(task.id, task)
    displayIds.add(task.displayId)
  }

  if (result.phases) {
    const phaseIds = new Set<string>()
    const phaseOrders = new Set<number>()
    for (const phase of result.phases) {
      if (phaseIds.has(phase.id)) {
        add('phases', `Duplicate phase identity ${phase.id}.`)
      }
      if (phaseOrders.has(phase.order)) {
        add('phases', `Duplicate phase order ${phase.order}.`)
      }
      phaseIds.add(phase.id)
      phaseOrders.add(phase.order)
    }
    for (const task of result.tasks) {
      if (task.phaseId && !phaseIds.has(task.phaseId)) {
        add('phaseId', `Phase ${task.phaseId} does not exist in the seed.`, task.id)
      }
    }
  }

  for (const task of result.tasks) {
    const seenPrerequisites = new Set<string>()
    for (const prerequisiteId of task.prerequisiteTaskIds) {
      if (prerequisiteId === task.id) {
        add('prerequisiteTaskIds', 'A task cannot depend on itself.', task.id)
      }
      if (!byId.has(prerequisiteId)) {
        add(
          'prerequisiteTaskIds',
          `Prerequisite ${prerequisiteId} does not exist in the seed.`,
          task.id,
        )
      }
      if (seenPrerequisites.has(prerequisiteId)) {
        add('prerequisiteTaskIds', `Duplicate prerequisite ${prerequisiteId}.`, task.id)
      }
      seenPrerequisites.add(prerequisiteId)
    }
  }

  const visiting = new Set<string>()
  const visited = new Set<string>()
  function visit(taskId: string, trail: string[]): boolean {
    if (visiting.has(taskId)) {
      add('prerequisiteTaskIds', `Dependency cycle: ${[...trail, taskId].join(' -> ')}.`, taskId)
      return true
    }
    if (visited.has(taskId)) {
      return false
    }
    visiting.add(taskId)
    const task = byId.get(taskId)
    if (task) {
      for (const prerequisiteId of task.prerequisiteTaskIds) {
        if (byId.has(prerequisiteId) && visit(prerequisiteId, [...trail, taskId])) {
          break
        }
      }
    }
    visiting.delete(taskId)
    visited.add(taskId)
    return false
  }

  for (const task of result.tasks) {
    visit(task.id, [])
  }
  return issues
}
