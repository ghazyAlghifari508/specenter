import {
  buildAdaptiveQuestionFixtures,
  buildDiscoveryRecommendation,
  classifyIdeaMetadata,
} from '@/features/discovery/content/discovery-fixtures'
import {
  canAdvanceQuestion,
  isAnswerProvided,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import {
  DiscoveryAnalysisError,
  type AnalyzeIdeaRequest,
  type AnalyzeIdeaResult,
  type DiscoveryService,
  type FollowUpQuestionsOperationState,
  type GenerateFollowUpQuestionsRequest,
  type RecommendAllDiscoveryAnswersRequest,
  type RecommendAllDiscoveryAnswersResult,
  type RecommendDiscoveryAnswerRequest,
} from '@/services/discovery'

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DiscoveryAnalysisError('cancelled', 'Analysis cancelled.'))
  }
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(new DiscoveryAnalysisError('cancelled', 'Analysis cancelled.'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function preserveAnswer(question: DiscoveryQuestion, answer: DiscoveryAnswer | undefined) {
  if (!answer || !isAnswerProvided(question, answer)) {
    return false
  }
  return answer.provenance !== 'recommended' || answer.recommendationConfirmed === true
}

export function createMockDiscoveryService(options?: {
  defaultDelayMs?: number
  defaultOutcome?: AnalyzeIdeaRequest['outcome']
  followUpDelayMs?: number
  followUpQuestionDelayMs?: number
  recommendationDelayMs?: number
  recommendAllDelayMs?: number
}): DiscoveryService {
  const defaultDelayMs = options?.defaultDelayMs ?? 180
  const defaultOutcome = options?.defaultOutcome ?? 'success'
  const followUpQuestionDelayMs = options?.followUpQuestionDelayMs ?? options?.followUpDelayMs ?? 0
  const recommendationDelayMs = options?.recommendationDelayMs ?? defaultDelayMs
  const recommendAllDelayMs = options?.recommendAllDelayMs ?? recommendationDelayMs
  const operations = new Map<string, FollowUpQuestionsOperationState>()

  const service: DiscoveryService = {
    async analyzeIdea(request: AnalyzeIdeaRequest): Promise<AnalyzeIdeaResult> {
      const trimmedIdea = request.ideaText.trim()
      if (trimmedIdea.length === 0) {
        throw new DiscoveryAnalysisError('failed', 'Please enter a project idea before continuing.')
      }
      await waitWithSignal(request.delayMs ?? defaultDelayMs, request.signal)
      if (request.signal?.aborted) {
        throw new DiscoveryAnalysisError('cancelled', 'Analysis cancelled.')
      }
      const outcome = request.outcome ?? defaultOutcome
      if (outcome === 'failed') {
        throw new DiscoveryAnalysisError(
          'failed',
          "Couldn't analyze your idea. Please try again or edit your description.",
        )
      }
      if (outcome === 'network-interrupted') {
        throw new DiscoveryAnalysisError(
          'network-interrupted',
          'Connection lost. Your unsaved changes are still here.',
        )
      }
      if (outcome === 'insufficient-usage') {
        throw new DiscoveryAnalysisError(
          'insufficient-usage',
          'Not enough AI usage to continue analysis.',
        )
      }
      return classifyIdeaMetadata(trimmedIdea)
    },

    async generateFollowUpQuestions(
      request: GenerateFollowUpQuestionsRequest,
    ): Promise<DiscoveryQuestion[]> {
      const operationId = request.operationId
      if (operationId) {
        operations.set(operationId, { status: 'running' })
      }
      await waitWithSignal(request.delayMs ?? followUpQuestionDelayMs, request.signal)
      if (request.signal?.aborted) {
        throw new DiscoveryAnalysisError('cancelled', 'Follow-up preparation cancelled.')
      }
      const questions = buildAdaptiveQuestionFixtures({
        ideaText: request.ideaText,
        answers: request.answers,
      })
      if (operationId) {
        operations.set(operationId, { status: 'succeeded', questions })
      }
      return questions
    },

    async getFollowUpQuestionsOperation(
      operationId: string,
    ): Promise<FollowUpQuestionsOperationState> {
      return operations.get(operationId) ?? { status: 'failed', reason: 'Not found.' }
    },

    async recommendAnswer(request: RecommendDiscoveryAnswerRequest): Promise<DiscoveryAnswer> {
      await waitWithSignal(request.delayMs ?? recommendationDelayMs, request.signal)
      if (request.signal?.aborted) {
        throw new DiscoveryAnalysisError('cancelled', 'Recommendation cancelled.')
      }
      return buildDiscoveryRecommendation({
        ideaText: request.ideaText,
        question: request.question,
        answers: request.answers,
        questions: request.questions,
      })
    },

    async recommendAllAnswers(
      request: RecommendAllDiscoveryAnswersRequest,
    ): Promise<RecommendAllDiscoveryAnswersResult> {
      await waitWithSignal(request.delayMs ?? recommendAllDelayMs, request.signal)
      if (request.signal?.aborted) {
        throw new DiscoveryAnalysisError('cancelled', 'Recommendation cancelled.')
      }
      const baselineIds = new Set(
        request.questions.filter((question) => question.id.startsWith('BL')).map((q) => q.id),
      )
      const phaseQuestions =
        request.phase === 'basic'
          ? request.questions.filter((question) => baselineIds.has(question.id))
          : request.questions.filter((question) => !baselineIds.has(question.id))
      const answers: Record<string, DiscoveryAnswer> = { ...request.answers }
      const recommendedQuestionIds: string[] = []
      for (const question of phaseQuestions) {
        if (preserveAnswer(question, answers[question.id])) {
          continue
        }
        const candidate = buildDiscoveryRecommendation({
          ideaText: request.ideaText,
          question,
          answers,
          questions: request.questions,
        })
        if (isAnswerProvided(question, candidate) && canAdvanceQuestion(question, candidate)) {
          answers[question.id] = {
            ...candidate,
            provenance: 'recommended',
            recommendationConfirmed: false,
          }
          recommendedQuestionIds.push(question.id)
        }
      }
      return { answers, recommendedQuestionIds }
    },
  }

  return service
}
