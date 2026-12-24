import { z } from 'zod'

export const QuestionTypeSchema = z.enum([
  'single-choice',
  'multiple-choice',
  'free-text',
  'short-text',
  'long-text',
  'editable-list',
])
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
  exclusiveOptionIds: z.array(z.string()).optional(),
  placeholder: z.string().optional(),
  options: z.array(DiscoveryOptionSchema),
})
export type DiscoveryQuestion = z.infer<typeof DiscoveryQuestionSchema>

/** System-defined questions shown before project-specific adaptive discovery. */
export const DEFAULT_DISCOVERY_QUESTIONS: DiscoveryQuestion[] = [
  {
    id: 'BL01',
    code: 'BL01',
    sectionTitle: 'Project basics',
    prompt: 'Who are you building this for, and what problem do they face?',
    helperText: '',
    type: 'single-choice',
    presentation: 'chips',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    placeholder: 'Describe your intended users and their problem...',
    options: [],
  },
  {
    id: 'BL02',
    code: 'BL02',
    sectionTitle: 'Project basics',
    prompt: 'How do your users currently solve this problem?',
    helperText: '',
    type: 'single-choice',
    presentation: 'rows',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [
      { id: 'existing-application', label: 'Using an existing application' },
      { id: 'spreadsheets-documents', label: 'Using spreadsheets or documents' },
      { id: 'manual-process', label: 'Through a manual process' },
      { id: 'no-solution-yet', label: "They don't have a solution yet" },
    ],
  },
  {
    id: 'BL03',
    code: 'BL03',
    sectionTitle: 'Project basics',
    prompt: 'What is the main outcome your app should deliver?',
    helperText: '',
    type: 'single-choice',
    presentation: 'rows',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [
      { id: 'ease-process', label: 'Make an existing process easier' },
      { id: 'save-time', label: 'Save users time' },
      { id: 'reduce-mistakes', label: 'Reduce mistakes' },
      { id: 'enable-new-capability', label: 'Enable something users cannot do today' },
    ],
  },
  {
    id: 'BL04',
    code: 'BL04',
    sectionTitle: 'Project basics',
    prompt: 'Which capabilities are essential for your first release?',
    helperText: '',
    type: 'multiple-choice',
    presentation: 'chips',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    placeholder: 'Describe other capabilities...',
    options: [],
  },
  {
    id: 'BL05',
    code: 'BL05',
    sectionTitle: 'Project basics',
    prompt: 'What matters most for your first release?',
    helperText: '',
    type: 'multiple-choice',
    presentation: 'chips',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [
      { id: 'ease-of-use', label: 'Ease of use' },
      { id: 'performance', label: 'Performance' },
      { id: 'privacy', label: 'Privacy' },
      { id: 'low-cost', label: 'Low cost' },
      { id: 'mobile-experience', label: 'Mobile experience' },
    ],
  },
  {
    id: 'BL06',
    code: 'BL06',
    sectionTitle: 'Project basics',
    prompt: 'Are there any additional requirements or constraints?',
    helperText: 'Optional',
    type: 'multiple-choice',
    presentation: 'chips',
    required: false,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: true,
    placeholder: 'Describe your additional requirements or constraints...',
    options: [{ id: 'no-additional-requirements', label: 'No additional requirements' }],
    exclusiveOptionIds: ['no-additional-requirements'],
  },
]

export const DiscoveryAnswerSchema = z.object({
  questionId: z.string().min(1),
  selectedIds: z.array(z.string()).default([]),
  otherSelected: z.boolean().default(false),
  otherText: z.string().default(''),
  customItems: z.array(z.string()).default([]),
  freeText: z.string().default(''),
  uncertain: z.boolean().default(false),
  optionalDeclined: z.boolean().default(false),
  provenance: z.enum(['manual', 'recommended']).optional(),
  recommendationConfirmed: z.boolean().optional(),
})
export type DiscoveryAnswer = z.infer<typeof DiscoveryAnswerSchema>

export const DiscoveryViewModeSchema = z.enum(['questions', 'review'])
export type DiscoveryViewMode = z.infer<typeof DiscoveryViewModeSchema>

export const DiscoverySectionSchema = z.enum(['basics', 'details'])
export type DiscoverySection = z.infer<typeof DiscoverySectionSchema>

/**
 * Discovery has two explicit phases. The six predefined basic questions are
 * always available locally; the follow-up phase contains one validated batch
 * generated from the completed basic answers.
 */
export const DiscoveryPhaseSchema = z.enum(['basic', 'follow-up'])
export type DiscoveryPhase = z.infer<typeof DiscoveryPhaseSchema>

/**
 * Identity of the follow-up batch generation. It is persisted before the
 * provider request so a refresh can recover the existing operation instead of
 * starting another one. The source fingerprint covers the meaningful inputs of
 * the batch, so a stale operation can never be applied to newer answers.
 */
export const DiscoveryFollowUpGenerationSchema = z.object({
  operationId: z.uuid(),
  sourceFingerprint: z.string().min(1).max(120),
  startedAt: z.string(),
})
export type DiscoveryFollowUpGeneration = z.infer<typeof DiscoveryFollowUpGenerationSchema>

export const DiscoveryFollowUpDecisionSchema = z.enum(['continued-without-follow-ups'])
export type DiscoveryFollowUpDecision = z.infer<typeof DiscoveryFollowUpDecisionSchema>

export const DiscoveryCategoryKeySchema = z.enum([
  'finance-fintrack',
  'learning',
  'ecommerce',
  'appointments',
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
  currentSection: DiscoverySectionSchema.optional(),
  /**
   * Sequence/index version. Version 2 indexed the former unified sequence;
   * version 3 indexes questions within the persisted `phase`. The schema keeps
   * accepting version 2 so legacy drafts stay readable and are migrated by the
   * Discovery domain before presentation.
   */
  sequenceVersion: z.union([z.literal(2), z.literal(3)]).optional(),
  phase: DiscoveryPhaseSchema.optional(),
  viewMode: DiscoveryViewModeSchema,
  questions: z.array(DiscoveryQuestionSchema),
  answers: z.record(z.string(), DiscoveryAnswerSchema),
  resolvedConflictIds: z.array(z.string()).optional(),
  /** Pending/recoverable follow-up batch operation identity. */
  followUpGeneration: DiscoveryFollowUpGenerationSchema.nullable().optional(),
  /** Fingerprint of the basic context the persisted follow-up batch was built from. */
  followUpSourceFingerprint: z.string().max(120).optional(),
  /** Explicit user decision recorded when follow-ups could not be prepared. */
  followUpDecision: DiscoveryFollowUpDecisionSchema.optional(),
  updatedAt: z.string(),
})
export type DiscoveryDraft = z.infer<typeof DiscoveryDraftSchema>

/**
 * Server transport bounds for a full Discovery draft. Generous relative to
 * real product usage: they reject abuse-sized payloads without truncating
 * legitimate long-form requirements.
 */
export const DiscoveryDraftInputSchema = DiscoveryDraftSchema.superRefine((draft, context) => {
  const checkText = (value: string, path: Array<string | number>, limit = 20_000) => {
    if (value.length > limit) {
      context.addIssue({
        code: 'custom',
        path,
        message: `Discovery text exceeds the ${limit} character limit.`,
      })
    }
  }
  checkText(draft.ideaText, ['ideaText'])
  checkText(draft.analysisSummary, ['analysisSummary'])
  checkText(draft.inferredName, ['inferredName'], 500)
  if (draft.questions.length > 100) {
    context.addIssue({
      code: 'custom',
      path: ['questions'],
      message: 'Discovery draft has too many questions.',
    })
  }
  if (
    draft.followUpSourceFingerprint !== undefined &&
    draft.followUpSourceFingerprint.length > 120
  ) {
    context.addIssue({
      code: 'custom',
      path: ['followUpSourceFingerprint'],
      message: 'Discovery follow-up fingerprint exceeds the allowed length.',
    })
  }
  draft.questions.forEach((question, index) => {
    checkText(question.prompt, ['questions', index, 'prompt'], 4_000)
    checkText(question.helperText, ['questions', index, 'helperText'], 4_000)
    if (question.options.length > 100) {
      context.addIssue({
        code: 'custom',
        path: ['questions', index, 'options'],
        message: 'Discovery question has too many options.',
      })
    }
  })
  const answerEntries = Object.entries(draft.answers)
  if (answerEntries.length > 200) {
    context.addIssue({
      code: 'custom',
      path: ['answers'],
      message: 'Discovery draft has too many answers.',
    })
  }
  for (const [questionId, answer] of answerEntries) {
    checkText(answer.freeText, ['answers', questionId, 'freeText'])
    checkText(answer.otherText, ['answers', questionId, 'otherText'])
    if (answer.selectedIds.length > 100 || answer.customItems.length > 100) {
      context.addIssue({
        code: 'custom',
        path: ['answers', questionId],
        message: 'Discovery answer has too many entries.',
      })
    }
    answer.customItems.forEach((item, index) => {
      checkText(item, ['answers', questionId, 'customItems', index], 2_000)
    })
  }
})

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
  resolvedConflictIds: z.array(z.string()).optional(),
  /** Present only when the user explicitly continued without follow-ups. */
  followUpDecision: DiscoveryFollowUpDecisionSchema.optional(),
  confirmedAt: z.string(),
})
export type ConfirmedDiscoveryContext = z.infer<typeof ConfirmedDiscoveryContextSchema>

/**
 * A required question cannot offer an optional decline. Older adaptive fixtures
 * derived `allowNothingElse` from the absence of an explicit `required` value,
 * so drafts were persisted with required questions that also allowed
 * "nothing else". Correcting the stored flag is a no-op for coherent
 * questions, so it is safe to apply at every read boundary that must agree
 * with the canonical draft.
 */
export function repairQuestionDeclineCoherence(question: DiscoveryQuestion): DiscoveryQuestion {
  if (!question.required || !question.allowNothingElse) {
    return question
  }
  return { ...question, allowNothingElse: false }
}

export function repairDraftDeclineCoherence(draft: DiscoveryDraft): DiscoveryDraft {
  let changed = false
  const questions = draft.questions.map((question) => {
    const repaired = repairQuestionDeclineCoherence(question)
    if (repaired !== question) {
      changed = true
    }
    return repaired
  })
  return changed ? { ...draft, questions } : draft
}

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
  if (
    question.type === 'free-text' ||
    question.type === 'short-text' ||
    question.type === 'long-text'
  ) {
    return answer.optionalDeclined || answer.freeText.trim().length > 0
  }
  if (question.type === 'editable-list') {
    return answer.customItems.some((item) => item.trim().length > 0)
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
  if (answer?.otherSelected && answer.otherText.trim().length === 0) {
    return false
  }
  if (!question.required) {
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
    if (question.id === 'BL04') {
      resolved.push(
        ...answer.otherText
          .split(/\r?\n/)
          .map((item) => item.trim())
          .filter(Boolean),
      )
    } else {
      resolved.push(answer.otherText.trim())
    }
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

  if (
    question.type === 'free-text' ||
    question.type === 'short-text' ||
    question.type === 'long-text'
  ) {
    if (answer?.optionalDeclined) {
      return 'Nothing else for now'
    }
    const trimmed = answer?.freeText.trim() ?? ''
    if (trimmed.length > 0) {
      return trimmed
    }
    return question.required ? 'No answer provided yet' : 'No additional details provided'
  }

  const labels = resolveAnswerLabels(question, answer)
  if (labels.length === 0) {
    if (question.required) {
      return 'No answer selected yet'
    }
    if (answer?.optionalDeclined) {
      return 'Nothing else for now'
    }
    return question.id === 'BL06' ? 'No additional details provided' : 'Not provided'
  }
  return labels.join(', ')
}

export function buildConfirmedDiscoveryContext(options: {
  projectId: string
  projectName: string
  draft: DiscoveryDraft
  defaultQuestions?: DiscoveryQuestion[]
  confirmedAt?: string
}): ConfirmedDiscoveryContext {
  const { projectId, projectName, draft } = options
  const defaultQuestionIds = new Set(DEFAULT_DISCOVERY_QUESTIONS.map((question) => question.id))
  const questions = [
    ...(options.defaultQuestions ?? DEFAULT_DISCOVERY_QUESTIONS),
    ...draft.questions.filter((question) => !defaultQuestionIds.has(question.id)),
  ]

  return {
    projectId,
    projectName,
    ideaText: draft.ideaText,
    categoryKey: draft.categoryKey,
    analysisSummary: draft.analysisSummary,
    resolvedConflictIds: draft.resolvedConflictIds ?? [],
    ...(draft.followUpDecision ? { followUpDecision: draft.followUpDecision } : {}),
    items: questions.map((question) => {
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
    confirmedAt: options.confirmedAt ?? new Date().toISOString(),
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

    if (
      nextQuestion.type === 'free-text' ||
      nextQuestion.type === 'short-text' ||
      nextQuestion.type === 'long-text'
    ) {
      answers[nextQuestion.id] = {
        ...createEmptyAnswer(nextQuestion.id),
        freeText: prevAnswer.freeText,
        optionalDeclined: prevAnswer.optionalDeclined,
        uncertain: nextQuestion.allowNotSureYet ? prevAnswer.uncertain : false,
        provenance: prevAnswer.provenance,
        recommendationConfirmed: prevAnswer.recommendationConfirmed,
      }
      retainedQuestionIds.push(nextQuestion.id)
      continue
    }

    if (nextQuestion.type === 'editable-list') {
      const customItems = prevAnswer.customItems.filter((item) => item.trim().length > 0)
      if (customItems.length > 0) {
        answers[nextQuestion.id] = {
          ...createEmptyAnswer(nextQuestion.id),
          customItems,
          provenance: prevAnswer.provenance,
          recommendationConfirmed: prevAnswer.recommendationConfirmed,
        }
        retainedQuestionIds.push(nextQuestion.id)
      } else {
        resetQuestionIds.push(nextQuestion.id)
      }
      continue
    }

    const validOptionIds = new Set(nextQuestion.options.map((opt) => opt.id))
    const filteredSelected = prevAnswer.selectedIds.filter((id) => validOptionIds.has(id))
    const movedOptionLabels = prevAnswer.selectedIds
      .filter((id) => !validOptionIds.has(id))
      .map((id) => prevQuestion.options.find((option) => option.id === id)?.label ?? id)
      .filter(Boolean)
    const preservedOther =
      nextQuestion.allowOther && (prevAnswer.otherSelected || movedOptionLabels.length > 0)
    const preservedOtherText = [
      prevAnswer.otherSelected ? prevAnswer.otherText.trim() : '',
      ...movedOptionLabels,
    ]
      .filter(Boolean)
      .join('\n')
    const preservedCustom = nextQuestion.allowAddFeature ? [...prevAnswer.customItems] : []
    const preservedUncertain = nextQuestion.allowNotSureYet && prevAnswer.uncertain

    const nextCandidate: DiscoveryAnswer = {
      questionId: nextQuestion.id,
      selectedIds:
        nextQuestion.type === 'single-choice' ? filteredSelected.slice(0, 1) : filteredSelected,
      otherSelected: preservedOther,
      otherText: preservedOther ? preservedOtherText : '',
      customItems: preservedCustom,
      freeText: '',
      uncertain: preservedUncertain,
      optionalDeclined: false,
      provenance: prevAnswer.provenance,
      recommendationConfirmed: prevAnswer.recommendationConfirmed,
    }

    if (isAnswerProvided(nextQuestion, nextCandidate) || preservedOther) {
      answers[nextQuestion.id] = nextCandidate
      retainedQuestionIds.push(nextQuestion.id)
      if (movedOptionLabels.length > 0) {
        resetQuestionIds.push(nextQuestion.id)
      }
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
  return index === -1 ? Math.max(0, questions.length - 1) : index
}

/**
 * Meaningful Discovery source content. Navigation, phase, view mode and
 * operation metadata are deliberately excluded so equivalent autosaves never
 * invalidate an in-flight AI operation, while real answer/question changes do.
 */
export function getDiscoverySourceContent(draft: DiscoveryDraft): {
  ideaText: string
  categoryKey: DiscoveryDraft['categoryKey']
  inferredName: string
  analysisSummary: string
  questions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  resolvedConflictIds: string[]
} {
  return {
    ideaText: draft.ideaText,
    categoryKey: draft.categoryKey,
    inferredName: draft.inferredName,
    analysisSummary: draft.analysisSummary,
    questions: draft.questions,
    answers: draft.answers,
    resolvedConflictIds: draft.resolvedConflictIds ?? [],
  }
}

/** Presentation-only Discovery state that must persist without a source revision bump. */
export function getDiscoveryPresentationContent(draft: DiscoveryDraft): {
  phase: DiscoveryPhase | undefined
  currentQuestionIndex: number
  currentSection: DiscoverySection | undefined
  sequenceVersion: 2 | 3 | undefined
  viewMode: DiscoveryDraft['viewMode']
  followUpGeneration: DiscoveryFollowUpGeneration | null | undefined
  followUpSourceFingerprint: string | undefined
  followUpDecision: DiscoveryFollowUpDecision | undefined
} {
  return {
    phase: draft.phase,
    currentQuestionIndex: draft.currentQuestionIndex,
    currentSection: draft.currentSection,
    sequenceVersion: draft.sequenceVersion,
    viewMode: draft.viewMode,
    followUpGeneration: draft.followUpGeneration,
    followUpSourceFingerprint: draft.followUpSourceFingerprint,
    followUpDecision: draft.followUpDecision,
  }
}
