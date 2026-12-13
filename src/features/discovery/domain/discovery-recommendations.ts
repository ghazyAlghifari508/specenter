import {
  canAdvanceQuestion,
  createEmptyAnswer,
  DiscoveryAnswerSchema,
  isAnswerProvided,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { buildDiscoverySequence } from './discovery-sequence'

/** Highest number of recommendation passes over the sequence. */
export const MAX_RECOMMENDATION_ROUNDS = 4

export interface RecommendationEngine {
  recommendAnswer: (input: {
    question: DiscoveryQuestion
    questions: DiscoveryQuestion[]
    answers: Record<string, DiscoveryAnswer>
  }) => Promise<DiscoveryAnswer>
  generateFollowUps: (input: {
    questions: DiscoveryQuestion[]
    answers: Record<string, DiscoveryAnswer>
  }) => Promise<DiscoveryQuestion[]>
}

export interface RecommendAllAnswersOptions {
  baselineQuestions: readonly DiscoveryQuestion[]
  adaptiveQuestions: readonly DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  engine: RecommendationEngine
  signal?: AbortSignal
}

export interface RecommendAllAnswersOutcome {
  questions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  recommendedQuestionIds: string[]
  aborted: boolean
}

function isTextQuestion(question: DiscoveryQuestion): boolean {
  return (
    question.type === 'free-text' || question.type === 'short-text' || question.type === 'long-text'
  )
}

/**
 * Coerces an engine answer into the question's supported shape. Returns null
 * when the candidate cannot produce a valid answer, so existing answers are
 * never replaced by empty or unsupported values.
 */
export function normalizeRecommendedAnswer(
  question: DiscoveryQuestion,
  candidate: DiscoveryAnswer,
): DiscoveryAnswer | null {
  const parsed = DiscoveryAnswerSchema.safeParse({ ...candidate, questionId: question.id })
  if (!parsed.success) {
    return null
  }
  const allowedIds = new Set(question.options.map((option) => option.id))
  const selectedIds = parsed.data.selectedIds.filter((id) => allowedIds.has(id))
  const base = {
    ...createEmptyAnswer(question.id),
    freeText: parsed.data.freeText,
    provenance: 'recommended' as const,
    recommendationConfirmed: false,
  }

  let answer: DiscoveryAnswer
  if (isTextQuestion(question)) {
    answer = { ...base, optionalDeclined: false }
  } else if (question.type === 'editable-list') {
    answer = {
      ...base,
      customItems: parsed.data.customItems.filter((item) => item.trim().length > 0),
    }
  } else {
    const exclusiveIds = new Set(question.exclusiveOptionIds ?? [])
    const exclusiveSelected = selectedIds.find((id) => exclusiveIds.has(id))
    const nextSelected =
      question.type === 'single-choice'
        ? selectedIds.slice(0, 1)
        : exclusiveSelected
          ? [exclusiveSelected]
          : selectedIds.filter((id) => !exclusiveIds.has(id))
    const otherSelected = question.allowOther && parsed.data.otherSelected
    answer = {
      ...base,
      selectedIds: otherSelected && question.type === 'single-choice' ? [] : nextSelected,
      otherSelected,
      otherText: otherSelected ? parsed.data.otherText.trim() : '',
      customItems: question.allowAddFeature ? parsed.data.customItems : [],
      uncertain: question.allowNotSureYet ? parsed.data.uncertain : false,
    }
  }

  if (!isAnswerProvided(question, answer) || !canAdvanceQuestion(question, answer)) {
    return null
  }
  return answer
}

function shouldPreserveAnswer(question: DiscoveryQuestion, answer: DiscoveryAnswer | undefined) {
  if (!answer || !isAnswerProvided(question, answer)) {
    return false
  }
  if (answer.provenance !== 'recommended') {
    return true
  }
  return answer.recommendationConfirmed === true
}

/**
 * R38.39 §6: one bounded pass per applicable question, in sequence order, so
 * later recommendations can build on earlier answers. Manual answers and
 * confirmed recommendations are never overwritten; adaptive follow-ups are
 * resolved inside the same operation and answered in the following pass.
 */
export async function orchestrateRecommendAllAnswers(
  options: RecommendAllAnswersOptions,
): Promise<RecommendAllAnswersOutcome> {
  const { engine, signal } = options
  let questions = buildDiscoverySequence({
    baselineQuestions: options.baselineQuestions,
    adaptiveQuestions: options.adaptiveQuestions,
  })
  const answers: Record<string, DiscoveryAnswer> = { ...options.answers }
  const recommendedQuestionIds = new Set<string>()

  for (let round = 0; round < MAX_RECOMMENDATION_ROUNDS; round += 1) {
    for (const question of questions) {
      if (signal?.aborted) {
        return {
          questions,
          answers,
          recommendedQuestionIds: [...recommendedQuestionIds],
          aborted: true,
        }
      }
      if (shouldPreserveAnswer(question, answers[question.id])) {
        continue
      }
      const candidate = await engine.recommendAnswer({ question, questions, answers })
      if (signal?.aborted) {
        return {
          questions,
          answers,
          recommendedQuestionIds: [...recommendedQuestionIds],
          aborted: true,
        }
      }
      const normalized = normalizeRecommendedAnswer(question, candidate)
      if (normalized) {
        answers[question.id] = normalized
        recommendedQuestionIds.add(question.id)
      }
    }

    if (signal?.aborted) {
      break
    }
    const followUps = await engine.generateFollowUps({ questions, answers })
    const knownIds = new Set(questions.map((question) => question.id))
    const newFollowUps = followUps.filter((question) => !knownIds.has(question.id))
    if (newFollowUps.length === 0) {
      break
    }
    questions = [...questions, ...newFollowUps]
  }

  return {
    questions,
    answers,
    recommendedQuestionIds: [...recommendedQuestionIds],
    aborted: signal?.aborted ?? false,
  }
}
