import {
  analyzeIdeaAiFn,
  getAiOperationStatusFn,
  recommendDiscoveryAnswerAiFn,
} from '@/services/ai-functions'
import type { AiOperationFailure } from '@/schemas/ai'
import {
  DiscoveryAnswerSchema,
  DiscoveryQuestionSchema,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { toDiscoveryAnalysisError } from '@/services/discovery-failure'
import { runDiscoveryStream } from '@/services/discovery-stream'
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

type DiscoveryOk<T> = { ok: true; operationId: string; result: T }

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

async function invokeOperation<T>(
  fallbackMessage: string,
  signal: AbortSignal | undefined,
  call: () => Promise<DiscoveryOk<T> | AiOperationFailure>,
): Promise<T> {
  try {
    const outcome = await call()
    if (!outcome.ok) {
      throw toDiscoveryAnalysisError(outcome)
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
          data: {
            ideaText: request.ideaText,
            ...(request.platform ? { platform: request.platform } : {}),
          },
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    )
  },

  async generateFollowUpQuestions(
    request: GenerateFollowUpQuestionsRequest,
  ): Promise<DiscoveryQuestion[]> {
    const outcome = await runDiscoveryStream<DiscoveryQuestion[]>({
      operation: 'follow-up-questions',
      input: {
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
      fallbackMessage: "Couldn't prepare follow-up questions. Please try again.",
      onEvent: (event, data) => {
        if (event === 'stage') {
          const stage = asRecord(data)?.stage
          if (stage === 'preparing' || stage === 'generating' || stage === 'reviewing') {
            request.onStage?.(stage)
          }
          return
        }
        if (event === 'question') {
          const parsed = DiscoveryQuestionSchema.safeParse(asRecord(data)?.question)
          if (parsed.success) {
            request.onQuestion?.(parsed.data)
          }
        }
      },
    })
    const parsed = DiscoveryQuestionSchema.array().safeParse(outcome.result)
    if (!parsed.success) {
      throw new DiscoveryAnalysisError(
        'failed',
        "Couldn't prepare follow-up questions. Please try again.",
      )
    }
    return parsed.data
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

  async recommendAllAnswers(
    request: RecommendAllDiscoveryAnswersRequest,
  ): Promise<RecommendAllDiscoveryAnswersResult> {
    const outcome = await runDiscoveryStream<RecommendAllDiscoveryAnswersResult>({
      operation: 'recommend-all',
      input: {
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
      fallbackMessage: 'Could not prepare recommendations. Your answers are unchanged.',
      onEvent: (event, data) => {
        if (event === 'stage') {
          const stage = asRecord(data)?.stage
          if (stage === 'recommending' || stage === 'applying') {
            request.onStage?.(stage)
          }
          return
        }
        if (event === 'recommendation') {
          const record = asRecord(data)
          const answer = DiscoveryAnswerSchema.safeParse(record?.answer)
          if (
            typeof record?.questionId === 'string' &&
            answer.success &&
            answer.data.questionId === record.questionId
          ) {
            request.onRecommendation?.({
              questionId: answer.data.questionId,
              answer: answer.data,
            })
          }
        }
      },
    })
    return outcome.result
  },
}
