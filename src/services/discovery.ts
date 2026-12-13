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
  questions: DiscoveryQuestion[]
}

export interface PrepareFollowUpRequest {
  projectId: string
  questionIndex: number
  signal?: AbortSignal
  delayMs?: number
}

export interface GenerateAdaptiveQuestionsRequest {
  projectId: string
  ideaText: string
  categoryKey: DiscoveryCategoryKey
  projectName: string
  baselineAnswers: Record<string, DiscoveryAnswer>
  signal?: AbortSignal
  delayMs?: number
}

export interface GenerateAdaptiveFollowUpQuestionsRequest {
  projectId: string
  ideaText: string
  questions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  signal?: AbortSignal
  delayMs?: number
}

export interface RecommendDiscoveryAnswerRequest {
  projectId: string
  ideaText: string
  question: DiscoveryQuestion
  questions?: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  signal?: AbortSignal
  delayMs?: number
}

export interface RecommendAllDiscoveryAnswersRequest {
  projectId: string
  ideaText: string
  /** The unified sequence currently presented by Discovery. */
  questions: DiscoveryQuestion[]
  /** Contextual baseline questions of the project. */
  baselineQuestions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  signal?: AbortSignal
  delayMs?: number
}

export interface RecommendAllDiscoveryAnswersResult {
  questions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  recommendedQuestionIds: string[]
}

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
  generateAdaptiveQuestions?: (
    request: GenerateAdaptiveQuestionsRequest,
  ) => Promise<DiscoveryQuestion[]>
  generateAdaptiveFollowUpQuestions?: (
    request: GenerateAdaptiveFollowUpQuestionsRequest,
  ) => Promise<DiscoveryQuestion[]>
  recommendAnswer?: (request: RecommendDiscoveryAnswerRequest) => Promise<DiscoveryAnswer>
  recommendAllAnswers?: (
    request: RecommendAllDiscoveryAnswersRequest,
  ) => Promise<RecommendAllDiscoveryAnswersResult>
  prepareFollowUp?: (request: PrepareFollowUpRequest) => Promise<void>
}
