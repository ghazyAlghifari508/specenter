import type { AiOperationFailure } from '@/schemas/ai'
import {
  analyzeIdeaAiFn,
  generateAdaptiveQuestionsAiFn,
  generateFollowUpQuestionsAiFn,
  recommendAllDiscoveryAnswersAiFn,
  recommendDiscoveryAnswerAiFn,
} from '@/services/ai-functions'
import {
  DiscoveryAnalysisError,
  type AnalysisOutcome,
  type AnalyzeIdeaRequest,
  type AnalyzeIdeaResult,
  type DiscoveryService,
  type GenerateAdaptiveFollowUpQuestionsRequest,
  type GenerateAdaptiveQuestionsRequest,
  type RecommendAllDiscoveryAnswersRequest,
  type RecommendAllDiscoveryAnswersResult,
  type RecommendDiscoveryAnswerRequest,
} from '@/services/discovery'
import type { DiscoveryAnswer, DiscoveryQuestion } from '@/schemas/discovery'

type DiscoveryOk<T> = { ok: true; operationId: string; result: T }

function toDiscoveryError(failure: AiOperationFailure): DiscoveryAnalysisError {
  if (failure.reason === 'cancelled') {
    return new DiscoveryAnalysisError('cancelled', 'AI request cancelled.')
  }
  if (failure.reason === 'network') {
    return new DiscoveryAnalysisError('network-interrupted', failure.message)
  }
  // No authoritative commercial usage limit exists in P06; never fabricate an
  // insufficient-usage classification from operational safeguards.
  const code: Exclude<AnalysisOutcome, 'success'> = 'failed'
  return new DiscoveryAnalysisError(code, failure.message)
}

async function invokeOperation<T>(
  fallbackMessage: string,
  signal: AbortSignal | undefined,
  call: () => Promise<DiscoveryOk<T> | AiOperationFailure>,
): Promise<T> {
  try {
    const outcome = await call()
    if (!outcome.ok) {
      throw toDiscoveryError(outcome)
    }
    return outcome.result
  } catch (error) {
    if (error instanceof DiscoveryAnalysisError) throw error
    if (signal?.aborted) {
      throw new DiscoveryAnalysisError('cancelled', 'AI request cancelled.')
    }
    if (error instanceof TypeError) {
      throw new DiscoveryAnalysisError(
        'network-interrupted',
        'Connection lost. Your unsaved changes are still here.',
      )
    }
    throw new DiscoveryAnalysisError('failed', fallbackMessage)
  }
}

/** Runtime Discovery service backed by authenticated server functions. */
export const serverDiscoveryService: DiscoveryService = {
  analyzeIdea(request: AnalyzeIdeaRequest): Promise<AnalyzeIdeaResult> {
    return invokeOperation(
      "Couldn't analyze your idea. Please try again or edit your description.",
      request.signal,
      () =>
        analyzeIdeaAiFn({
          data: { ideaText: request.ideaText },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },

  generateAdaptiveQuestions(
    request: GenerateAdaptiveQuestionsRequest,
  ): Promise<DiscoveryQuestion[]> {
    return invokeOperation(
      "Couldn't prepare questions for this project. Please try again.",
      request.signal,
      () =>
        generateAdaptiveQuestionsAiFn({
          data: {
            projectId: request.projectId,
            ideaText: request.ideaText,
            categoryKey: request.categoryKey,
            projectName: request.projectName,
            baselineAnswers: request.baselineAnswers,
          },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },

  generateAdaptiveFollowUpQuestions(
    request: GenerateAdaptiveFollowUpQuestionsRequest,
  ): Promise<DiscoveryQuestion[]> {
    return invokeOperation(
      "Couldn't prepare follow-up questions. Please try again.",
      request.signal,
      () =>
        generateFollowUpQuestionsAiFn({
          data: {
            projectId: request.projectId,
            ideaText: request.ideaText,
            questions: request.questions,
            answers: request.answers,
          },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },

  recommendAnswer(request: RecommendDiscoveryAnswerRequest): Promise<DiscoveryAnswer> {
    return invokeOperation(
      'Could not prepare a recommendation. Your answer is unchanged.',
      request.signal,
      () =>
        recommendDiscoveryAnswerAiFn({
          data: {
            projectId: request.projectId,
            ideaText: request.ideaText,
            question: request.question,
            ...(request.questions ? { questions: request.questions } : {}),
            answers: request.answers,
          },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },

  recommendAllAnswers(
    request: RecommendAllDiscoveryAnswersRequest,
  ): Promise<RecommendAllDiscoveryAnswersResult> {
    return invokeOperation(
      'Could not prepare recommendations. Your answers are unchanged.',
      request.signal,
      () =>
        recommendAllDiscoveryAnswersAiFn({
          data: {
            projectId: request.projectId,
            ideaText: request.ideaText,
            questions: request.questions,
            baselineQuestions: request.baselineQuestions,
            answers: request.answers,
          },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },
}
