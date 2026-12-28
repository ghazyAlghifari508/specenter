import type {
  DiscoveryAnswer,
  DiscoveryCategoryKey,
  DiscoveryPhase,
  DiscoveryQuestion,
} from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'

export type AnalysisOutcome = 'success' | 'failed' | 'network-interrupted' | 'insufficient-usage'

export interface AnalyzeIdeaRequest {
  ideaText: string
  /** Confirmed Web/Mobile platform selected in the composer. */
  platform?: ProjectPlatform
  signal?: AbortSignal
  delayMs?: number
  outcome?: AnalysisOutcome
}

export interface AnalyzeIdeaResult {
  categoryKey: DiscoveryCategoryKey
  inferredName: string
  analysisSummary: string
}

export type FollowUpQuestionProgressStage = 'preparing' | 'generating' | 'reviewing'

export interface GenerateFollowUpQuestionsRequest {
  projectId: string
  ideaText: string
  basicQuestions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  operationId?: string
  expectedWriteRevision?: number
  signal?: AbortSignal
  delayMs?: number
  /** Called for each complete, validated question received from the provider stream. */
  onQuestion?: (question: DiscoveryQuestion) => void
  /** Called when the operation enters a real generation or review stage. */
  onStage?: (stage: FollowUpQuestionProgressStage) => void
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

export type RecommendAllProgressStage = 'recommending' | 'applying'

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
  /** Called for each validated recommendation as it becomes available. */
  onRecommendation?: (recommendation: { questionId: string; answer: DiscoveryAnswer }) => void
  /** Called when the batch enters validation/application. */
  onStage?: (stage: RecommendAllProgressStage) => void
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
  getFollowUpQuestionsOperation?: (operationId: string) => Promise<FollowUpQuestionsOperationState>
  recommendAnswer?: (request: RecommendDiscoveryAnswerRequest) => Promise<DiscoveryAnswer>
  recommendAllAnswers?: (
    request: RecommendAllDiscoveryAnswersRequest,
  ) => Promise<RecommendAllDiscoveryAnswersResult>
}
