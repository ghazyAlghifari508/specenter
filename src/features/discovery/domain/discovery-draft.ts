import {
  createEmptyAnswer,
  DEFAULT_DISCOVERY_QUESTIONS,
  isAnswerProvided,
  repairQuestionDeclineCoherence,
  resolveAnswerLabels,
  type ConfirmedDiscoveryContext,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import { buildContextualDefaultQuestions } from '../content/discovery-fixtures'
import {
  clampQuestionIndex,
  DISCOVERY_SEQUENCE_VERSION,
  resolvePersistedDiscoveryPosition,
} from './discovery-sequence'

const DEFAULT_QUESTION_BY_ID = new Map(
  DEFAULT_DISCOVERY_QUESTIONS.map((question) => [question.id, question]),
)

/**
 * Resolves the questions shown in read-only confirmed Discovery: persisted
 * confirmed items are matched back to the live sequence by stable question id
 * where available so option labels stay resolvable. Confirmed items from an
 * older sequence keep a stub question built from the item itself.
 */
export function resolveConfirmedDiscoveryQuestions(
  confirmed: ConfirmedDiscoveryContext,
  questions: readonly DiscoveryQuestion[],
): DiscoveryQuestion[] {
  const questionById = new Map(questions.map((question) => [question.id, question]))
  return confirmed.items.map((item) => {
    const matched = questionById.get(item.questionId)
    if (matched) {
      return matched
    }
    return {
      id: item.questionId,
      code: item.code,
      sectionTitle: item.sectionTitle,
      prompt: item.prompt,
      helperText: '',
      type: 'free-text',
      presentation: 'rows',
      required: false,
      allowOther: false,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [],
    }
  })
}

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

function migrateLegacyBubbleAnswers(answers: DiscoveryDraft['answers']) {
  const targetUsers = answers.BL01
  if (targetUsers?.freeText.trim() && !targetUsers.otherSelected) {
    answers.BL01 = {
      ...targetUsers,
      selectedIds: [],
      otherSelected: true,
      otherText: targetUsers.freeText.trim(),
      freeText: '',
    }
  }

  const capabilities = answers.BL04
  if (capabilities) {
    const legacyItems = [...capabilities.customItems, ...capabilities.freeText.split(/\r?\n/)]
      .map((item) => item.trim())
      .filter(Boolean)
    if (legacyItems.length > 0) {
      const existingText = capabilities.otherText.trim()
      answers.BL04 = {
        ...capabilities,
        otherSelected: true,
        otherText: [...new Set([existingText, ...legacyItems].filter(Boolean))].join('\n'),
        customItems: [],
        freeText: '',
      }
    }
  }

  const constraints = answers.BL06
  if (constraints?.optionalDeclined) {
    answers.BL06 = {
      ...constraints,
      selectedIds: ['no-additional-requirements'],
      otherSelected: false,
      otherText: '',
      optionalDeclined: false,
      freeText: '',
    }
  } else if (constraints?.freeText.trim() && !constraints.otherSelected) {
    answers.BL06 = {
      ...constraints,
      selectedIds: [],
      otherSelected: true,
      otherText: constraints.freeText.trim(),
      freeText: '',
    }
  }
}

/**
 * Normalize persisted R33 drafts without dropping answers captured under the
 * earlier baseline question definitions or adaptive question set.
 */
export function normalizeDiscoveryDraft(
  draft: DiscoveryDraft,
  platform?: ProjectPlatform,
): DiscoveryDraft {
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
  migrateLegacyBubbleAnswers(answers)

  const followUpQuestions = draft.questions
    .filter((question) => !DEFAULT_QUESTION_BY_ID.has(question.id))
    .map(repairQuestionDeclineCoherence)
  const baselineQuestions = buildContextualDefaultQuestions({
    ideaText: draft.ideaText,
    answers,
    ...(platform ? { platform } : {}),
  })
  const position = resolvePersistedDiscoveryPosition({
    draft,
    baselineQuestions,
    followUpQuestions,
  })
  const total = position.phase === 'basic' ? baselineQuestions.length : followUpQuestions.length
  const questionIndex = clampQuestionIndex(position.questionIndex, total)
  const viewMode =
    position.phase === 'follow-up' && followUpQuestions.length === 0 ? 'review' : position.viewMode

  return {
    ...draft,
    sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
    phase: position.phase,
    currentSection: position.phase === 'basic' ? 'basics' : 'details',
    currentQuestionIndex: questionIndex,
    viewMode,
    questions: followUpQuestions,
    answers,
  }
}
