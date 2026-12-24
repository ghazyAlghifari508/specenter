import { z } from 'zod'
import { ImplementationTaskSchema, TaskPhaseSchema } from '@/schemas/task'

/**
 * Bounded provisional Build plan snapshot persisted while the durable worker
 * streams a structured model response. It holds only validated phases/tasks
 * whose dependencies are satisfied inside the completed subset. It is a
 * read-only preview: canonical implementation progress is never touched.
 */
export const BUILD_PROGRESS_LIMITS = {
  maxPhases: 24,
  maxTasks: 200,
  maxSerializedBytes: 64 * 1024,
} as const

export const BuildProvisionalDocumentSchema = z.object({
  summary: z.string().trim().min(1).max(2_000),
  phases: z.array(TaskPhaseSchema).max(BUILD_PROGRESS_LIMITS.maxPhases),
  tasks: z.array(ImplementationTaskSchema).max(BUILD_PROGRESS_LIMITS.maxTasks),
  updatedAt: z.string().min(1),
})
export type BuildProvisionalDocument = z.infer<typeof BuildProvisionalDocumentSchema>

function dependencyClosed(
  tasks: BuildProvisionalDocument['tasks'],
): BuildProvisionalDocument['tasks'] {
  let current = tasks
  for (;;) {
    const ids = new Set(current.map((task) => task.id))
    const next = current.filter((task) =>
      task.prerequisiteTaskIds.every((dependencyId) => ids.has(dependencyId)),
    )
    if (next.length === current.length) return current
    current = next
  }
}

/** Keeps the persisted preview bounded and dependency-closed. */
export function boundBuildProvisional(
  document: BuildProvisionalDocument,
): BuildProvisionalDocument | null {
  let tasks = dependencyClosed(document.tasks.slice(0, BUILD_PROGRESS_LIMITS.maxTasks))
  let phases = document.phases.slice(0, BUILD_PROGRESS_LIMITS.maxPhases)
  for (;;) {
    if (tasks.length === 0 || phases.length === 0) return null
    const candidate: BuildProvisionalDocument = {
      ...document,
      phases,
      tasks,
    }
    const bytes = new TextEncoder().encode(JSON.stringify(candidate)).byteLength
    if (bytes <= BUILD_PROGRESS_LIMITS.maxSerializedBytes) return candidate
    if (tasks.length > 0) {
      tasks = dependencyClosed(tasks.slice(0, -1))
      continue
    }
    phases = phases.slice(0, -1)
  }
}
