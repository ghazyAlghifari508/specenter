import type { TaskPlanProposal, TaskWorkspaceState } from '@/schemas/task'

export type TaskAssistantErrorCode =
  | 'cancelled'
  | 'failed'
  | 'offline'
  | 'insufficient-usage'
  | 'validation'

export interface TaskAssistantRequest {
  projectId: string
  artifactId: string
  basePlanRevision: string
  sourcePrdRevision: string
  sourceAcRevision: string
  sourceFeatureRevision: string
  sourceStackRevision: string
  workspace?: TaskWorkspaceState
  instruction: string
  selectedTaskIds?: string[]
  planTier?: string
  delayMs?: number
  signal?: AbortSignal
  simulateOutcome?: 'failed' | 'cancelled' | 'offline' | 'insufficient-usage' | 'limited'
}

export interface TaskAssistantFailure {
  code: TaskAssistantErrorCode
  message: string
  canTopUp?: boolean
}

export interface TaskAssistantResponse {
  content: string
  proposal: TaskPlanProposal | null
  limited: boolean
  failure?: TaskAssistantFailure
}

export interface TaskAssistantService {
  askTask: (request: TaskAssistantRequest) => Promise<TaskAssistantResponse>
}

export class TaskAssistantError extends Error {
  constructor(
    public readonly code: TaskAssistantErrorCode,
    message: string,
    public readonly canTopUp = false,
  ) {
    super(message)
    this.name = 'TaskAssistantError'
  }
}
