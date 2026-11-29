import { z } from 'zod'

export const QuestionTypeSchema = z.enum(['single-choice', 'multiple-choice', 'free-text'])
export type QuestionType = z.infer<typeof QuestionTypeSchema>

export const ChoicePresentationSchema = z.enum(['illustrated', 'rows', 'checklist', 'chips'])
export type ChoicePresentation = z.infer<typeof ChoicePresentationSchema>

export const IllustrationVariantSchema = z.enum([
  'expense-tracking',
  'budget-management',
  'expense-and-budget',
  'finance-dashboard',
  'private-records',
  'shared-family',
  'both-records',
])
export type IllustrationVariant = z.infer<typeof IllustrationVariantSchema>

export const DiscoveryOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
  illustration: IllustrationVariantSchema.optional(),
})
export type DiscoveryOption = z.infer<typeof DiscoveryOptionSchema>

export const DiscoveryQuestionSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  sectionTitle: z.string().min(1),
  prompt: z.string().min(1),
  helperText: z.string(),
  type: QuestionTypeSchema,
  presentation: ChoicePresentationSchema,
  required: z.boolean(),
  allowOther: z.boolean().default(false),
  allowAddFeature: z.boolean().default(false),
  allowNotSureYet: z.boolean().default(false),
  allowNothingElse: z.boolean().default(false),
  placeholder: z.string().optional(),
  options: z.array(DiscoveryOptionSchema),
})
export type DiscoveryQuestion = z.infer<typeof DiscoveryQuestionSchema>

export const DiscoveryAnswerSchema = z.object({
  questionId: z.string().min(1),
  selectedIds: z.array(z.string()).default([]),
  otherSelected: z.boolean().default(false),
  otherText: z.string().default(''),
  customItems: z.array(z.string()).default([]),
  freeText: z.string().default(''),
  uncertain: z.boolean().default(false),
  optionalDeclined: z.boolean().default(false),
})
export type DiscoveryAnswer = z.infer<typeof DiscoveryAnswerSchema>

export const DiscoveryViewModeSchema = z.enum(['questions', 'review'])
export type DiscoveryViewMode = z.infer<typeof DiscoveryViewModeSchema>

export const DiscoveryCategoryKeySchema = z.enum([
  'finance-fintrack',
  'learning',
  'ecommerce',
  'project-management',
  'generic',
])
export type DiscoveryCategoryKey = z.infer<typeof DiscoveryCategoryKeySchema>

export const DiscoveryDraftSchema = z.object({
  ideaText: z.string(),
  categoryKey: DiscoveryCategoryKeySchema,
  inferredName: z.string().min(1),
  analysisSummary: z.string(),
  currentQuestionIndex: z.number().int().min(0),
  viewMode: DiscoveryViewModeSchema,
  questions: z.array(DiscoveryQuestionSchema).min(1),
  answers: z.record(z.string(), DiscoveryAnswerSchema),
  updatedAt: z.string(),
})
export type DiscoveryDraft = z.infer<typeof DiscoveryDraftSchema>

export const ConfirmedDiscoveryItemSchema = z.object({
  questionId: z.string().min(1),
  code: z.string().min(1),
  sectionTitle: z.string().min(1),
  prompt: z.string().min(1),
  displayValue: z.string().min(1),
  rawAnswer: DiscoveryAnswerSchema,
})
export type ConfirmedDiscoveryItem = z.infer<typeof ConfirmedDiscoveryItemSchema>

export const ConfirmedDiscoveryContextSchema = z.object({
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  ideaText: z.string(),
  categoryKey: DiscoveryCategoryKeySchema,
  analysisSummary: z.string(),
  items: z.array(ConfirmedDiscoveryItemSchema),
  confirmedAt: z.string(),
})
export type ConfirmedDiscoveryContext = z.infer<typeof ConfirmedDiscoveryContextSchema>

export function createEmptyAnswer(questionId: string): DiscoveryAnswer {
  return {
    questionId,
    selectedIds: [],
    otherSelected: false,
    otherText: '',
    customItems: [],
    freeText: '',
    uncertain: false,
    optionalDeclined: false,
  }
}

export function isAnswerProvided(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): boolean {
  if (!answer) {
    return false
  }
  if (answer.uncertain) {
    return true
  }
  if (question.type === 'free-text') {
    return answer.optionalDeclined || answer.freeText.trim().length > 0
  }
  if (question.type === 'single-choice') {
    return (
      answer.selectedIds.length === 1 ||
      (answer.otherSelected && answer.otherText.trim().length > 0)
    )
  }
  return (
    answer.selectedIds.length > 0 ||
    answer.customItems.length > 0 ||
    (answer.otherSelected && answer.otherText.trim().length > 0)
  )
}

export function canAdvanceQuestion(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): boolean {
  if (!question.required) {
    if (answer?.otherSelected && answer.otherText.trim().length === 0) {
      return false
    }
    return true
  }
  return isAnswerProvided(question, answer)
}

export function resolveAnswerLabels(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): string[] {
  if (!answer || answer.uncertain) {
    return []
  }

  const labelById = new Map(question.options.map((opt) => [opt.id, opt.label]))
  const resolved: string[] = []

  for (const id of answer.selectedIds) {
    const label = labelById.get(id)
    if (label) {
      resolved.push(label)
    }
  }

  for (const custom of answer.customItems) {
    const trimmed = custom.trim()
    if (trimmed.length > 0) {
      resolved.push(trimmed)
    }
  }

  if (answer.otherSelected && answer.otherText.trim().length > 0) {
    resolved.push(answer.otherText.trim())
  }

  return resolved
}

export function formatDiscoveryAnswerForReview(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): string {
  if (answer?.uncertain) {
    return 'Not decided yet'
  }

  if (question.type === 'free-text') {
    if (answer?.optionalDeclined) {
      return 'Nothing else for now'
    }
    const trimmed = answer?.freeText.trim() ?? ''
    return trimmed.length > 0 ? trimmed : 'Nothing else for now'
  }

  const labels = resolveAnswerLabels(question, answer)
  if (labels.length === 0) {
    return question.required ? 'No answer selected yet' : 'Nothing else for now'
  }
  return labels.join(', ')
}

export function buildConfirmedDiscoveryContext(options: {
  projectId: string
  projectName: string
  draft: DiscoveryDraft
}): ConfirmedDiscoveryContext {
  const { projectId, projectName, draft } = options
  return {
    projectId,
    projectName,
    ideaText: draft.ideaText,
    categoryKey: draft.categoryKey,
    analysisSummary: draft.analysisSummary,
    items: draft.questions.map((question) => {
      const rawAnswer = draft.answers[question.id] ?? createEmptyAnswer(question.id)
      return {
        questionId: question.id,
        code: question.code,
        sectionTitle: question.sectionTitle,
        prompt: question.prompt,
        displayValue: formatDiscoveryAnswerForReview(question, rawAnswer),
        rawAnswer,
      }
    }),
    confirmedAt: new Date().toISOString(),
  }
}

export function reconcileDiscoveryAnswers(options: {
  previousQuestions: DiscoveryQuestion[]
  previousAnswers: Record<string, DiscoveryAnswer>
  nextQuestions: DiscoveryQuestion[]
}): {
  answers: Record<string, DiscoveryAnswer>
  retainedQuestionIds: string[]
  resetQuestionIds: string[]
} {
  const { previousQuestions, previousAnswers, nextQuestions } = options
  const prevById = new Map(previousQuestions.map((question) => [question.id, question]))
  const answers: Record<string, DiscoveryAnswer> = {}
  const retainedQuestionIds: string[] = []
  const resetQuestionIds: string[] = []

  for (const nextQuestion of nextQuestions) {
    const prevQuestion = prevById.get(nextQuestion.id)
    const prevAnswer = previousAnswers[nextQuestion.id]

    if (!prevQuestion || !prevAnswer) {
      resetQuestionIds.push(nextQuestion.id)
      continue
    }

    if (prevQuestion.type !== nextQuestion.type) {
      resetQuestionIds.push(nextQuestion.id)
      continue
    }

    if (nextQuestion.type === 'free-text') {
      answers[nextQuestion.id] = {
        ...createEmptyAnswer(nextQuestion.id),
        freeText: prevAnswer.freeText,
        optionalDeclined: prevAnswer.optionalDeclined,
        uncertain: nextQuestion.allowNotSureYet ? prevAnswer.uncertain : false,
      }
      retainedQuestionIds.push(nextQuestion.id)
      continue
    }

    const validOptionIds = new Set(nextQuestion.options.map((opt) => opt.id))
    const filteredSelected = prevAnswer.selectedIds.filter((id) => validOptionIds.has(id))
    const preservedOther =
      nextQuestion.allowOther && prevAnswer.otherSelected && prevAnswer.otherText.trim().length > 0
    const preservedCustom = nextQuestion.allowAddFeature ? [...prevAnswer.customItems] : []
    const preservedUncertain = nextQuestion.allowNotSureYet && prevAnswer.uncertain

    const nextCandidate: DiscoveryAnswer = {
      questionId: nextQuestion.id,
      selectedIds:
        nextQuestion.type === 'single-choice' ? filteredSelected.slice(0, 1) : filteredSelected,
      otherSelected: preservedOther,
      otherText: preservedOther ? prevAnswer.otherText : '',
      customItems: preservedCustom,
      freeText: '',
      uncertain: preservedUncertain,
      optionalDeclined: false,
    }

    if (isAnswerProvided(nextQuestion, nextCandidate)) {
      answers[nextQuestion.id] = nextCandidate
      retainedQuestionIds.push(nextQuestion.id)
    } else {
      resetQuestionIds.push(nextQuestion.id)
    }
  }

  return { answers, retainedQuestionIds, resetQuestionIds }
}

export function findFirstUnansweredQuestionIndex(
  questions: DiscoveryQuestion[],
  answers: Record<string, DiscoveryAnswer>,
): number {
  const index = questions.findIndex(
    (question) => question.required && !isAnswerProvided(question, answers[question.id]),
  )
  return index === -1 ? questions.length - 1 : index
}
