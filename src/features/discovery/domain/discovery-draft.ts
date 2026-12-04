import {
  createEmptyAnswer,
  DEFAULT_DISCOVERY_QUESTIONS,
  isAnswerProvided,
  resolveAnswerLabels,
  type DiscoveryDraft,
} from '@/schemas/discovery'

const DEFAULT_QUESTION_BY_ID = new Map(
  DEFAULT_DISCOVERY_QUESTIONS.map((question) => [question.id, question]),
)

function migrateLegacyAdaptiveAnswers(draft: DiscoveryDraft, answers: DiscoveryDraft['answers']) {
  const questionById = new Map(draft.questions.map((question) => [question.id, question]))
  const legacyAnswers = new Map(
    ['DQ01', 'DQ02', 'DQ03', 'DQ04', 'DQ05', 'DQ06'].flatMap((questionId) => {
      const question = questionById.get(questionId)
      const answer = answers[questionId]
      if (!question || !answer) {
        return []
      }
      const values = [...resolveAnswerLabels(question, answer), answer.freeText.trim()].filter(
        (value) => value.length > 0,
      )
      return values.length > 0 ? [[questionId, values] as const] : []
    }),
  )

  const hasBaselineAnswer = (questionId: string) => {
    const question = DEFAULT_QUESTION_BY_ID.get(questionId)
    return question ? isAnswerProvided(question, answers[questionId]) : false
  }

  const users = legacyAnswers.get('DQ02')
  if (users?.length && !hasBaselineAnswer('BL01')) {
    answers.BL01 = {
      ...createEmptyAnswer('BL01'),
      freeText: users.join(', '),
    }
  }

  const focus = legacyAnswers.get('DQ01')
  if (focus?.length && !hasBaselineAnswer('BL03')) {
    answers.BL03 = {
      ...createEmptyAnswer('BL03'),
      otherSelected: true,
      otherText: focus.join(', '),
    }
  }

  const capabilities = legacyAnswers.get('DQ03')
  if (capabilities?.length) {
    const combined = [...(answers.BL04?.customItems ?? [])]
    for (const capability of capabilities) {
      if (!combined.some((value) => value.toLowerCase() === capability.toLowerCase())) {
        combined.push(capability)
      }
    }
    answers.BL04 = {
      ...createEmptyAnswer('BL04'),
      ...answers.BL04,
      customItems: combined,
    }
  }

  const priorities = legacyAnswers.get('DQ05')
  if (priorities?.length && !hasBaselineAnswer('BL05')) {
    const priorityMap = [
      { id: 'ease-of-use', pattern: /simple|easy|ease|clear navigation|usability/i },
      { id: 'performance', pattern: /fast|performance|responsive/i },
      { id: 'privacy', pattern: /privacy|secure/i },
      { id: 'low-cost', pattern: /low cost|affordable|budget-friendly/i },
      { id: 'mobile-experience', pattern: /mobile|phone|tablet/i },
    ]
    const selectedIds = new Set<string>()
    const otherValues: string[] = []
    for (const value of priorities) {
      const mapped = priorityMap.find((priority) => priority.pattern.test(value))
      if (mapped) {
        selectedIds.add(mapped.id)
      } else {
        otherValues.push(value)
      }
    }
    answers.BL05 = {
      ...createEmptyAnswer('BL05'),
      ...answers.BL05,
      selectedIds: [...selectedIds],
      otherSelected: otherValues.length > 0,
      otherText: otherValues.join(', '),
    }
  }

  const constraints = [...(legacyAnswers.get('DQ04') ?? []), ...(legacyAnswers.get('DQ06') ?? [])]
  if (constraints.length) {
    const combinedLines = answers.BL06?.freeText.trim() ? [answers.BL06.freeText.trim()] : []
    for (const value of constraints) {
      if (!combinedLines.some((line) => line.toLowerCase() === value.toLowerCase())) {
        combinedLines.push(value)
      }
    }
    answers.BL06 = {
      ...createEmptyAnswer('BL06'),
      ...answers.BL06,
      freeText: combinedLines.join('\n'),
      optionalDeclined: false,
    }
  }
}

/**
 * Normalize persisted R33 drafts without dropping answers captured under the
 * earlier baseline question definitions or adaptive question set.
 */
export function normalizeDiscoveryDraft(draft: DiscoveryDraft): DiscoveryDraft {
  const previousDefaultQuestions = draft.questions.filter((question) =>
    DEFAULT_QUESTION_BY_ID.has(question.id),
  )
  const answers = { ...draft.answers }

  for (const previousQuestion of previousDefaultQuestions) {
    const answer = answers[previousQuestion.id]
    const currentQuestion = DEFAULT_QUESTION_BY_ID.get(previousQuestion.id)
    if (!answer || !currentQuestion || previousQuestion.type !== 'free-text') {
      continue
    }

    const freeText = answer.freeText.trim()
    if (!freeText) {
      continue
    }

    if (previousQuestion.id === 'BL02' || previousQuestion.id === 'BL03') {
      const matchingOption = currentQuestion.options.find(
        (option) => option.label.toLowerCase() === freeText.toLowerCase(),
      )
      answers[previousQuestion.id] = {
        ...answer,
        selectedIds: matchingOption ? [matchingOption.id] : [],
        otherSelected: !matchingOption,
        otherText: matchingOption ? '' : freeText,
      }
    } else if (previousQuestion.id === 'BL04' && answer.customItems.length === 0) {
      answers[previousQuestion.id] = {
        ...answer,
        customItems: freeText
          .split(/\r?\n/)
          .map((item) => item.trim())
          .filter(Boolean),
      }
    }
  }

  migrateLegacyAdaptiveAnswers(draft, answers)

  return {
    ...draft,
    currentSection: draft.currentSection ?? 'basics',
    questions: draft.questions.filter((question) => !DEFAULT_QUESTION_BY_ID.has(question.id)),
    answers,
  }
}
