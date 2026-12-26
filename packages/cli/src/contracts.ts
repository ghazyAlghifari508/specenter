/**
 * Specenter CLI — shared public contracts.
 *
 * These types are the stable wire contract between the CLI and the Agent API.
 * Keep them in sync with the server route (`src/routes/api/agent/v1/$.ts`).
 */

export const CLI_VERSION = '0.1.0'
export const AGENT_API_VERSION = 'v1'

/** Error codes the Agent API returns; stable, documented, actionable. */
export const CLI_ERROR_CODES = [
  'authentication_required',
  'access_denied',
  'project_not_found',
  'invalid_project_binding',
  'task_not_found',
  'dependency_not_satisfied',
  'invalid_transition',
  'stale_artifact_revision',
  'concurrent_update_conflict',
  'api_version_incompatible',
  'invalid_request',
  'rate_limited',
  'unavailable',
] as const
export type CliErrorCode = (typeof CLI_ERROR_CODES)[number]

export interface CliErrorBody {
  error: {
    code: CliErrorCode
    message: string
    /** Optional actionable recovery hint. */
    hint?: string
  }
}

export interface ProjectBinding {
  /** Specenter project id. */
  projectId: string
  /** API base URL the project is bound to. */
  apiUrl: string
  /** Agent API version the binding was created against. */
  apiVersion: string
}

export interface ProjectInfo {
  id: string
  name: string
  description: string
  planningStage: string
  lifecycle: string
  updatedAt: string
  artifacts: {
    discovery: { available: boolean; revision: string | null }
    techStack: { available: boolean; revision: string | null }
    featuresMap: { available: boolean; revision: string | null }
    spec: { available: boolean; revision: string | null }
    acceptanceCriteria: { available: boolean; revision: string | null }
    design: { available: boolean; revision: string | null; screenCount: number }
    build: { available: boolean; planRevision: string | null; progressRevision: string | null }
  }
}

export interface TaskDependencySummary {
  id: string
  displayId: string
  title: string
  status: string
}

export interface TaskSummary {
  id: string
  displayId: string
  title: string
  description: string
  status: string
  priority: string | null
  phaseId: string | null
  featureIds: string[]
  sourceRequirementIds: string[]
  sourceCriterionIds: string[]
  prerequisiteTaskIds: string[]
  implementationScope: string[]
  verificationRequirements: string[]
  order: number
  reviewRequired: boolean
  reviewReasons: string[]
  lastStatusUpdate: {
    source: string
    updatedAt: string
    evidence?: string
    blockedReason?: string
  } | null
}

export interface TaskDetail extends TaskSummary {
  projectId: string
  dependencies: TaskDependencySummary[]
  dependents: TaskDependencySummary[]
  eligible: boolean
  eligibilityReason: string | null
}

export interface TaskListPayload {
  projectId: string
  planRevision: string
  progressRevision: string
  tasks: TaskSummary[]
  phases: { id: string; title: string; order: number }[]
}

export interface NextTaskPayload {
  projectId: string
  planRevision: string
  progressRevision: string
  task: TaskDetail | null
  reason: string
}

export interface TaskMutationPayload {
  projectId: string
  task: TaskDetail
  planRevision: string
  progressRevision: string
  /** True when the command was a no-op because the task was already in that status. */
  unchanged: boolean
}

export interface ArtifactPayload<T> {
  projectId: string
  revision: string
  artifact: T
}

export interface WhoamiPayload {
  authenticated: boolean
  accountId: string | null
  email: string | null
  displayName: string | null
  tokenExpiresAt: string | null
  tokenScopes: string[]
}
