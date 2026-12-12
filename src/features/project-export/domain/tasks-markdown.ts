import type { ImplementationTask, TaskWorkspaceState } from '@/schemas/task'
import { isValidDependencyGraph } from '@/features/tasks/domain/dependency-validation'
import { computeRecommendedOrder } from '@/features/tasks/domain/topological-order'
import { getGroupLabel, getTaskPhases, resolveTaskPhase } from '@/features/tasks/domain/task-selectors'

function listOrNone(items: readonly string[]): string[] {
  return items.length > 0 ? items.map((item) => `- ${item}`) : ['- None']
}

function taskReferenceLines(task: ImplementationTask): string[] {
  const references: string[] = []
  if (task.sourceRequirementIds.length > 0) {
    references.push(`Spec: ${task.sourceRequirementIds.join(', ')}`)
  }
  if (task.sourceCriterionIds.length > 0) {
    references.push(`Acceptance criteria: ${task.sourceCriterionIds.join(', ')}`)
  }
  if (task.featureIds.length > 0) {
    references.push(`Features: ${task.featureIds.join(', ')}`)
  }
  if ((task.subfeatureIds ?? []).length > 0) {
    references.push(`Subfeatures: ${(task.subfeatureIds ?? []).join(', ')}`)
  }
  return references.length > 0 ? references : ['None']
}

export function serializeTasksToMarkdown(
  projectName: string,
  workspace: TaskWorkspaceState,
): string {
  const name = projectName.trim() || 'Project'
  const tasks = workspace.tasks
  if (tasks.length === 0) {
    return `# ${name} - Implementation Tasks\n\nNo tasks are currently committed.\n`
  }
  const phases = getTaskPhases(workspace)
  const validGraph = isValidDependencyGraph(tasks, workspace.projectId)
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const recommended = validGraph
    ? computeRecommendedOrder(tasks)
        .taskIds.map((id) => byId.get(id)!)
        .filter(Boolean)
    : [...tasks].sort((a, b) => a.order - b.order || a.displayId.localeCompare(b.displayId))
  const lines = [
    `# ${name} - Implementation Tasks`,
    '',
    validGraph ? 'Recommended implementation order' : 'Dependency repair required',
    '',
  ]
  if (!validGraph) {
    lines.push(
      'The canonical dependency graph contains unresolved prerequisite relationships. Do not treat the order below as a valid implementation sequence until the graph is repaired.',
      '',
    )
  }

  recommended.forEach((task, index) => {
    const heading = validGraph
      ? `## ${index + 1}. ${task.displayId} - ${task.title}`
      : `## ${task.displayId} - ${task.title}`
    lines.push(heading, '')
    lines.push(`- Task ID: ${task.id}`)
    lines.push(`- Phase: ${getGroupLabel(task.groupId)}`)
    lines.push(`- Implementation phase: ${resolveTaskPhase(task, phases)?.title ?? getGroupLabel(task.groupId)}`)
    lines.push(`- Status: ${task.status}`)
    lines.push(
      `- Priority: ${(task.priority ?? 'medium').replace(/^./, (letter) => letter.toUpperCase())}`,
    )
    lines.push(`- Objective: ${task.description || 'Not specified'}`)
    lines.push(
      `- Prerequisites: ${
        task.prerequisiteTaskIds.length > 0
          ? task.prerequisiteTaskIds.map((id) => byId.get(id)?.displayId ?? id).join(', ')
          : 'None'
      }`,
    )
    lines.push(`- References: ${taskReferenceLines(task).join('; ')}`)
    lines.push('- Implementation scope:')
    lines.push(...listOrNone(task.implementationScope).map((line) => `  ${line}`))
    lines.push('- Verification requirements:')
    lines.push(...listOrNone(task.verificationRequirements).map((line) => `  ${line}`))
    if (task.reviewState.required) {
      lines.push(
        `- Review required: ${task.reviewState.reasons.join('; ') || 'Source requirements need review.'}`,
      )
    }
    if (task.lastStatusUpdate) {
      lines.push(
        `- Last status update: ${task.lastStatusUpdate.source === 'cli' ? 'CLI' : 'Manual'} at ${task.lastStatusUpdate.updatedAt}`,
      )
    }
    lines.push('')
  })
  return `${lines.join('\n').trimEnd()}\n`
}
