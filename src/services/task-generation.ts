import type { AcWorkspaceState } from '@/schemas/ac'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskGenerationResult } from '@/schemas/task'

export type TaskGenerationOutcome = 'ready' | 'failed' | 'offline' | 'insufficient-usage'

export type TaskGenerationErrorCode =
  | 'failed'
  | 'offline'
  | 'insufficient-usage'
  | 'cancelled'
  | 'validation'
  | 'existing-artifact'

export class TaskGenerationError extends Error {
  readonly code: TaskGenerationErrorCode
  readonly canUpgrade: boolean

  constructor(code: TaskGenerationErrorCode, message: string, canUpgrade = false) {
    super(message)
    this.name = 'TaskGenerationError'
    this.code = code
    this.canUpgrade = canUpgrade
  }
}

export interface TaskGenerationRequest {
  project: ProjectRecord
  workspace: AcWorkspaceState
  operationId: string
  projectId: string
  sourcePrdRevision: string
  sourceAcRevision: string
  sourceFeatureRevision: string
  sourceStackRevision: string
  delayMs?: number
  signal?: AbortSignal
  simulateOutcome?: TaskGenerationOutcome
}

export interface TaskGenerationService {
  generateTasks: (request: TaskGenerationRequest) => Promise<TaskGenerationResult>
}
