import type { AcWorkspaceState } from '@/schemas/ac'
import type { BuildFeatureRetry } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskGenerationResult } from '@/schemas/task'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import type { DurableGenerationHandle, ServerOperationListener } from './prd-generation'

export type TaskGenerationOutcome = 'ready' | 'failed' | 'offline' | 'insufficient-usage'

export type TaskGenerationErrorCode =
  | 'failed'
  | 'offline'
  | 'insufficient-usage'
  | 'cancelled'
  | 'validation'
  | 'existing-artifact'
  | 'stale'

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

export interface TaskGenerationProgress {
  /** Feature states and the tasks validated so far. */
  provisional: BuildProvisionalDocument
}

export interface TaskGenerationRequest {
  project: ProjectRecord
  workspace: AcWorkspaceState
  operationId: string
  projectId: string
  /** Concise visible instruction for the generation request. */
  instruction?: string
  /** Generates only these features of an earlier draft instead of a new plan. */
  retry?: BuildFeatureRetry
  sourcePrdRevision: string
  sourceAcRevision: string
  sourceFeatureRevision: string
  sourceStackRevision: string
  // R38.36 committed Design version the plan must be generated against
  // (''/absent for non-UI projects or when no Design is committed). The
  // committed artifact itself travels on `project`; this is its fingerprint.
  sourceDesignVersionId?: string
  delayMs?: number
  signal?: AbortSignal
  simulateOutcome?: TaskGenerationOutcome
  onProgress?: (progress: TaskGenerationProgress) => void
  onServerOperation?: ServerOperationListener
}

export interface TaskGenerationService {
  generateTasks: (
    request: TaskGenerationRequest,
  ) => Promise<TaskGenerationResult | DurableGenerationHandle>
}
