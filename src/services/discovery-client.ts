import {
  analyzeIdeaAiFn,
  generateFollowUpQuestionsAiFn,
  getAiOperationStatusFn,
  recommendAllDiscoveryAnswersAiFn,
  recommendDiscoveryAnswerAiFn,
} from '@/services/ai-functions'
import type { AiOperationFailure } from '@/schemas/ai'
import {
  DiscoveryQuestionSchema,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import {
  DiscoveryAnalysisError,
  type AnalysisOutcome,
  type AnalyzeIdeaRequest,
  type AnalyzeIdeaResult,
  type DiscoveryService,
  type FollowUpQuestionsOperationState,
  type GenerateFollowUpQuestionsRequest,
  type RecommendAllDiscoveryAnswersRequest,
  type RecommendAllDiscoveryAnswersResult,
  type RecommendDiscoveryAnswerRequest,
} from '@/services/discovery'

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

  generateFollowUpQuestions(
    request: GenerateFollowUpQuestionsRequest,
  ): Promise<DiscoveryQuestion[]> {
    return invokeOperation(
      "Couldn't prepare follow-up questions. Please try again.",
      request.signal,
      () =>
        generateFollowUpQuestionsAiFn({
          data: {
            projectId: request.projectId,
            ideaText: request.ideaText,
            basicQuestions: request.basicQuestions,
            answers: request.answers,
            ...(request.operationId ? { operationId: request.operationId } : {}),
            ...(request.expectedWriteRevision !== undefined
              ? { expectedWriteRevision: request.expectedWriteRevision }
              : {}),
          },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },

  async getFollowUpQuestionsOperation(
    operationId: string,
  ): Promise<FollowUpQuestionsOperationState> {
    const outcome = await getAiOperationStatusFn({ data: { operationId } })
    if (!outcome.ok) {
      return {
        status: 'failed',
        reason:
          outcome.reason === 'not-found'
            ? 'The follow-up operation could not be found.'
            : outcome.message,
      }
    }
    const operation = outcome.operation
    if (
      operation.status === 'queued' ||
      operation.status === 'running' ||
      operation.status === 'cancellation_requested'
    ) {
      return { status: operation.status }
    }
    if (operation.status === 'succeeded') {
      const payload = operation.result
      if (payload?.operationType !== 'discovery.generate-follow-up-questions') {
        return {
          status: 'failed',
          reason: 'The stored follow-up result is unavailable.',
        }
      }
      const parsed = DiscoveryQuestionSchema.array().safeParse(payload.result)
      if (!parsed.success) {
        return {
          status: 'failed',
          reason: 'The stored follow-up questions are invalid.',
        }
      }
      return { status: 'succeeded', questions: parsed.data }
    }
    return {
      status: operation.status === 'cancelled' ? 'cancelled' : 'failed',
      reason: operation.errorMessage ?? 'Follow-up generation failed.',
    }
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
            ...(request.operationId ? { operationId: request.operationId } : {}),
            ...(request.expectedWriteRevision !== undefined
              ? { expectedWriteRevision: request.expectedWriteRevision }
              : {}),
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
            phase: request.phase,
            questions: request.questions,
            answers: request.answers,
            ...(request.operationId ? { operationId: request.operationId } : {}),
            ...(request.expectedWriteRevision !== undefined
              ? { expectedWriteRevision: request.expectedWriteRevision }
              : {}),
          },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },
}
