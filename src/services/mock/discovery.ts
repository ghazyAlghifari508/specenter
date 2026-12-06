import {
  buildAdaptiveFollowUpQuestionFixtures,
  buildAdaptiveQuestionFixtures,
  buildDiscoveryRecommendation,
  classifyIdea,
} from '@/features/discovery/content/discovery-fixtures'
import type { DiscoveryAnswer } from '@/schemas/discovery'
import {
  DiscoveryAnalysisError,
  type AnalyzeIdeaRequest,
  type AnalyzeIdeaResult,
  type DiscoveryService,
  type GenerateAdaptiveFollowUpQuestionsRequest,
  type GenerateAdaptiveQuestionsRequest,
  type PrepareFollowUpRequest,
  type RecommendDiscoveryAnswerRequest,
} from '@/services/discovery'

const DEFAULT_ANALYSIS_DELAY_MS = 180

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DiscoveryAnalysisError('cancelled', 'Analysis cancelled.'))
  }
  if (ms <= 0) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      resolve()
    }, ms)

    const onAbort = () => {
      clearTimeout(timer)
      cleanup()
      reject(new DiscoveryAnalysisError('cancelled', 'Analysis cancelled.'))
    }

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function createMockDiscoveryService(options?: {
  defaultDelayMs?: number
  defaultOutcome?: AnalyzeIdeaRequest['outcome']
  followUpDelayMs?: number
  adaptiveDelayMs?: number
  followUpQuestionDelayMs?: number
  recommendationDelayMs?: number
}): DiscoveryService {
  const defaultDelayMs = options?.defaultDelayMs ?? DEFAULT_ANALYSIS_DELAY_MS
  const defaultOutcome = options?.defaultOutcome ?? 'success'
  const followUpDelayMs = options?.followUpDelayMs ?? 0
  const adaptiveDelayMs = options?.adaptiveDelayMs ?? 0
  const followUpQuestionDelayMs = options?.followUpQuestionDelayMs ?? 0
  const recommendationDelayMs = options?.recommendationDelayMs ?? defaultDelayMs

  return {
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

      return classifyIdea(trimmedIdea)
    },

    async prepareFollowUp(request: PrepareFollowUpRequest): Promise<void> {
      const delay = request.delayMs ?? followUpDelayMs
      if (delay <= 0) {
        return
      }
      await waitWithSignal(delay, request.signal)
    },

    async generateAdaptiveQuestions(
      request: GenerateAdaptiveQuestionsRequest,
    ): Promise<AnalyzeIdeaResult['questions']> {
      await waitWithSignal(request.delayMs ?? adaptiveDelayMs, request.signal)
      if (request.signal?.aborted) {
        throw new DiscoveryAnalysisError('cancelled', 'Question preparation cancelled.')
      }

      return buildAdaptiveQuestionFixtures({
        ideaText: request.ideaText,
        answers: request.baselineAnswers,
      })
    },

    async generateAdaptiveFollowUpQuestions(
      request: GenerateAdaptiveFollowUpQuestionsRequest,
    ): Promise<AnalyzeIdeaResult['questions']> {
      await waitWithSignal(request.delayMs ?? followUpQuestionDelayMs, request.signal)
      if (request.signal?.aborted) {
        throw new DiscoveryAnalysisError('cancelled', 'Follow-up preparation cancelled.')
      }

      return buildAdaptiveFollowUpQuestionFixtures({
        questions: request.questions,
        answers: request.answers,
      })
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
  }
}

export const mockDiscoveryService: DiscoveryService = createMockDiscoveryService()
