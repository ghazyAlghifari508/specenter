import {
  canAdvanceQuestion,
  createEmptyAnswer,
  DiscoveryAnswerSchema,
  isAnswerProvided,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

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
