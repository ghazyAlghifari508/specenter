import type { DiscoveryAnswer, DiscoveryCategoryKey, DiscoveryQuestion } from '@/schemas/discovery'

export type AnalysisOutcome = 'success' | 'failed' | 'network-interrupted' | 'insufficient-usage'

export interface AnalyzeIdeaRequest {
  ideaText: string
  signal?: AbortSignal
  delayMs?: number
  outcome?: AnalysisOutcome
}

export interface AnalyzeIdeaResult {
  categoryKey: DiscoveryCategoryKey
  inferredName: string
  analysisSummary: string
}

export interface GenerateFollowUpQuestionsRequest {
  projectId: string
  ideaText: string
  basicQuestions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  operationId?: string
  expectedWriteRevision?: number
  signal?: AbortSignal
  delayMs?: number
}

export interface RecommendDiscoveryAnswerRequest {
  projectId: string
  ideaText: string
  question: DiscoveryQuestion
  questions?: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  operationId?: string
  expectedWriteRevision?: number
  signal?: AbortSignal
  delayMs?: number
}

export interface RecommendAllDiscoveryAnswersRequest {
  projectId: string
  ideaText: string
  /** Current phase; only unanswered questions in this phase are recommended. */
  phase: DiscoveryPhase
  /** All questions currently available (basic + generated follow-ups). */
  questions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  operationId?: string
  expectedWriteRevision?: number
  signal?: AbortSignal
  delayMs?: number
}

export interface RecommendAllDiscoveryAnswersResult {
  answers: Record<string, DiscoveryAnswer>
  recommendedQuestionIds: string[]
}

/**
 * Recovery view of the single follow-up batch operation. Polling this state
 * never calls the provider; a succeeded operation exposes its validated batch.
 */
export type FollowUpQuestionsOperationState =
  | { status: 'queued' | 'running' | 'cancellation_requested' }
  | { status: 'succeeded'; questions: DiscoveryQuestion[] }
  | { status: 'failed' | 'cancelled'; reason: string }

export class DiscoveryAnalysisError extends Error {
  readonly code: Exclude<AnalysisOutcome, 'success'> | 'cancelled'

  constructor(code: Exclude<AnalysisOutcome, 'success'> | 'cancelled', message: string) {
    super(message)
    this.name = 'DiscoveryAnalysisError'
    this.code = code
  }
}

export interface DiscoveryService {
  analyzeIdea: (request: AnalyzeIdeaRequest) => Promise<AnalyzeIdeaResult>
  generateFollowUpQuestions?: (
    request: GenerateFollowUpQuestionsRequest,
  ) => Promise<DiscoveryQuestion[]>
  generateAdaptiveFollowUpQuestions?: (
    request: GenerateAdaptiveFollowUpQuestionsRequest,
  ) => Promise<DiscoveryQuestion[]>
  recommendAnswer?: (request: RecommendDiscoveryAnswerRequest) => Promise<DiscoveryAnswer>
  recommendAllAnswers?: (
    request: RecommendAllDiscoveryAnswersRequest,
  ) => Promise<RecommendAllDiscoveryAnswersResult>
}
