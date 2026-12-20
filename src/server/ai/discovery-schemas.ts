import '@tanstack/react-start/server-only'
import { z } from 'zod'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import {
  canAdvanceQuestion,
  createEmptyAnswer,
  DiscoveryAnswerSchema,
  DiscoveryQuestionSchema,
  isAnswerProvided,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import type { DomainValidationResult } from './execution'

export const GeneratedQuestionIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,60}$/
export const GeneratedOptionIdPattern = /^[a-z0-9][a-z0-9-]{0,60}$/
const BaselineIdPattern = /^BL\d+$/i

const ChoiceTypes = new Set(['single-choice', 'multiple-choice'])
const TextTypes = new Set(['free-text', 'short-text', 'long-text'])

/**
 * Model answers contain answer content only. Question identity and provenance
 * are assigned by the server after validating the target question.
 */
export const RecommendationAnswerModelSchema = DiscoveryAnswerSchema.omit({
  questionId: true,
  provenance: true,
  recommendationConfirmed: true,
}).extend({
  questionId: z.string().min(1).optional(),
  provenance: z.literal('recommended').optional(),
  recommendationConfirmed: z.literal(false).optional(),
})
export type RecommendationAnswerModel = z.infer<typeof RecommendationAnswerModelSchema>

export const AnalyzeIdeaModelOutputSchema = z
  .object({
    categoryKey: z.enum([
      'finance-fintrack',
      'learning',
      'ecommerce',
      'appointments',
      'project-management',
      'generic',
    ]),
    inferredName: z.string().trim().min(1).max(80),
    analysisSummary: z.string().trim().min(1).max(500),
  })
  .strict()

export const AdaptiveQuestionsModelOutputSchema = z.object({
  questions: z.array(DiscoveryQuestionSchema).min(1).max(10),
})

export const FollowUpQuestionsModelOutputSchema = z.object({
  questions: z.array(DiscoveryQuestionSchema).max(3),
})

export const RecommendAllModelOutputSchema = z.object({
  recommendations: z
    .array(
      z.object({
        questionId: z.string().min(1),
        answer: RecommendationAnswerModelSchema,
      }),
    )
    .max(60),
  followUpQuestions: z.array(DiscoveryQuestionSchema).max(3).default([]),
})

export const FollowUpRecommendationsModelOutputSchema = z.object({
  recommendations: z
    .array(
      z.object({
        questionId: z.string().min(1),
        answer: RecommendationAnswerModelSchema,
      }),
    )
    .max(10),
})

function normalizeQuestion(question: DiscoveryQuestion): DiscoveryQuestion {
  return {
    ...question,
    id: question.id.trim(),
    code: question.code.trim(),
    sectionTitle: question.sectionTitle.trim(),
    prompt: question.prompt.trim(),
    helperText: question.helperText.trim(),
    ...(question.exclusiveOptionIds
      ? { exclusiveOptionIds: question.exclusiveOptionIds.map((id) => id.trim()) }
      : {}),
    ...(question.placeholder !== undefined ? { placeholder: question.placeholder.trim() } : {}),
    options: question.options.map((option) => ({
      ...option,
      id: option.id.trim(),
      label: option.label.trim(),
      ...(option.description !== undefined ? { description: option.description.trim() } : {}),
    })),
  }
}

/**
 * Structural + semantic validation for generated Discovery questions.
 * Preserves the six supported question types and rejects duplicate or
 * forbidden identifiers, inconsistent option definitions, and oversized text.
 */
export function validateGeneratedQuestion(
  question: DiscoveryQuestion,
  options: { forbiddenIds?: ReadonlySet<string> } = {},
): string[] {
  const errors: string[] = []
  const normalized = normalizeQuestion(question)
  const id = normalized.id
  if (!GeneratedQuestionIdPattern.test(id)) {
    errors.push(`Question id "${id}" is not a valid identifier.`)
  }
  if (BaselineIdPattern.test(id) || options.forbiddenIds?.has(id)) {
    errors.push(`Question id "${id}" collides with an existing or system question.`)
  }
  if (normalized.code.length === 0 || normalized.code.length > 60) {
    errors.push(`Question "${id}" has an invalid code.`)
  }
  if (normalized.sectionTitle.length === 0 || normalized.sectionTitle.length > 80) {
    errors.push(`Question "${id}" has an invalid section title.`)
  }
  if (normalized.prompt.length === 0 || normalized.prompt.length > 500) {
    errors.push(`Question "${id}" has an invalid prompt length.`)
  }
  if (normalized.helperText.length > 300) {
    errors.push(`Question "${id}" helper text is too long.`)
  }

  const optionIds = new Set<string>()
  for (const option of normalized.options) {
    if (!GeneratedOptionIdPattern.test(option.id)) {
      errors.push(`Question "${id}" option id "${option.id}" is invalid.`)
    }
    if (optionIds.has(option.id)) {
      errors.push(`Question "${id}" has duplicate option id "${option.id}".`)
    }
    optionIds.add(option.id)
    if (option.label.length === 0 || option.label.length > 160) {
      errors.push(`Question "${id}" option "${option.id}" has an invalid label.`)
    }
    if (option.description !== undefined && option.description.length > 300) {
      errors.push(`Question "${id}" option "${option.id}" description is too long.`)
    }
  }

  const exclusive = normalized.exclusiveOptionIds ?? []
  const exclusiveSet = new Set<string>()
  for (const exclusiveId of exclusive) {
    if (exclusiveSet.has(exclusiveId)) {
      errors.push(`Question "${id}" has duplicate exclusive option "${exclusiveId}".`)
    }
    exclusiveSet.add(exclusiveId)
    if (!optionIds.has(exclusiveId)) {
      errors.push(
        `Question "${id}" exclusive option "${exclusiveId}" does not reference an available option.`,
      )
    }
  }

  if (ChoiceTypes.has(normalized.type)) {
    if (normalized.options.length < 1 || normalized.options.length > 8) {
      errors.push(`Choice question "${id}" must have between 1 and 8 options.`)
    }
  } else if (TextTypes.has(normalized.type)) {
    if (normalized.options.length > 0) {
      errors.push(`Text question "${id}" must not define options.`)
    }
    if (exclusive.length > 0) {
      errors.push(`Text question "${id}" must not define exclusive options.`)
    }
    if (normalized.allowOther || normalized.allowAddFeature) {
      errors.push(`Text question "${id}" has unsupported choice flags.`)
    }
  } else if (normalized.type === 'editable-list') {
    if (normalized.options.length > 6) {
      errors.push(`Editable list question "${id}" has too many options.`)
    }
    if (exclusive.length > 0) {
      errors.push(`Editable list question "${id}" must not define exclusive options.`)
    }
    if (normalized.allowOther) {
      errors.push(`Editable list question "${id}" has unsupported other-answer flag.`)
    }
  }

  if (normalized.required && normalized.allowNothingElse) {
    errors.push(`Required question "${id}" cannot allow "nothing else".`)
  }

  return errors
}

export function validateQuestionList(
  questions: DiscoveryQuestion[],
  options: {
    min: number
    max: number
    forbiddenIds?: ReadonlySet<string>
  },
): DomainValidationResult<DiscoveryQuestion[]> {
  if (questions.length < options.min || questions.length > options.max) {
    return {
      ok: false,
      errors: [
        `Expected between ${options.min} and ${options.max} questions, received ${questions.length}.`,
      ],
    }
  }
  const errors: string[] = []
  const seen = new Set<string>(options.forbiddenIds ?? [])
  const normalized: DiscoveryQuestion[] = []
  for (const question of questions) {
    const trimmedId = question.id.trim()
    if (seen.has(trimmedId)) {
      errors.push(`Duplicate or colliding question id "${trimmedId}".`)
    }
    seen.add(trimmedId)
    const questionErrors = validateGeneratedQuestion(question, {
      forbiddenIds: options.forbiddenIds,
    })
    errors.push(...questionErrors)
    normalized.push(normalizeQuestion(question))
  }
  if (errors.length > 0) {
    return { ok: false, errors }
  }
  return { ok: true, value: normalized }
}

export function validateExistingAdaptiveQuestions(
  questions: DiscoveryQuestion[],
): DomainValidationResult<DiscoveryQuestion[]> {
  const result = validateQuestionList(questions, { min: 0, max: 40 })
  return result
}

export function validateAnswerBounds(answers: Record<string, DiscoveryAnswer>): string[] {
  const errors: string[] = []
  const entries = Object.entries(answers)
  if (entries.length > 200) {
    errors.push('Too many Discovery answers.')
  }
  for (const [questionId, answer] of entries) {
    if (answer.questionId !== questionId) {
      errors.push(`Answer "${questionId}" has a mismatched question id.`)
    }
    if (answer.freeText.length > 20_000 || answer.otherText.length > 20_000) {
      errors.push(`Answer "${questionId}" text exceeds the allowed length.`)
    }
    if (
      answer.selectedIds.length > 100 ||
      answer.customItems.length > 100 ||
      answer.customItems.some((item) => item.length > 2_000)
    ) {
      errors.push(`Answer "${questionId}" has too many or oversized entries.`)
    }
  }
  return errors
}

export function validateAnswersAgainstQuestions(
  questions: readonly DiscoveryQuestion[],
  answers: Record<string, DiscoveryAnswer>,
  options: { tolerateOrphanAnswers?: boolean } = {},
): DomainValidationResult<Record<string, DiscoveryAnswer>> {
  const boundsErrors = validateAnswerBounds(answers)
  if (boundsErrors.length > 0) {
    return { ok: false, errors: boundsErrors }
  }
  const questionById = new Map(questions.map((question) => [question.id, question]))
  const errors: string[] = []
  for (const [questionId, rawAnswer] of Object.entries(answers)) {
    const parsed = DiscoveryAnswerSchema.safeParse(rawAnswer)
    if (!parsed.success) {
      errors.push(`Answer "${questionId}" does not match the answer schema.`)
      continue
    }
    const answer = parsed.data
    if (answer.questionId !== questionId) {
      errors.push(`Answer "${questionId}" has a mismatched question id.`)
      continue
    }
    const question = questionById.get(questionId)
    if (!question) {
      if (!options.tolerateOrphanAnswers) {
        errors.push(`Answer "${questionId}" references an unknown question.`)
      }
      continue
    }
    const allowedIds = new Set(question.options.map((option) => option.id))
    if (answer.selectedIds.some((optionId) => !allowedIds.has(optionId))) {
      errors.push(`Answer "${questionId}" references an unknown option.`)
    }
    if (new Set(answer.selectedIds).size !== answer.selectedIds.length) {
      errors.push(`Answer "${questionId}" contains duplicate option references.`)
    }
    if (question.type === 'single-choice' && answer.selectedIds.length > 1) {
      errors.push(`Answer "${questionId}" selects multiple options for a single-choice question.`)
    }
  }
  if (errors.length > 0) {
    return { ok: false, errors }
  }
  return { ok: true, value: answers }
}

export function validateBaselineAnswersSnapshot(input: {
  ideaText: string
  answers: Record<string, DiscoveryAnswer>
}): DomainValidationResult<{
  baselineQuestions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
}> {
  const boundsErrors = validateAnswerBounds(input.answers)
  if (boundsErrors.length > 0) {
    return { ok: false, errors: boundsErrors }
  }
  const baselineQuestions = buildContextualDefaultQuestions({
    ideaText: input.ideaText,
    answers: input.answers,
  })
  const baselineIds = new Set(baselineQuestions.map((question) => question.id))
  const unknownKeys = Object.keys(input.answers).filter((id) => !baselineIds.has(id))
  if (unknownKeys.length > 0) {
    return {
      ok: false,
      errors: [`Baseline answers contain unknown question ids: ${unknownKeys.join(', ')}.`],
    }
  }
  const validated = validateAnswersAgainstQuestions(baselineQuestions, input.answers)
  if (!validated.ok) {
    return validated
  }
  return { ok: true, value: { baselineQuestions, answers: validated.value } }
}

export function isQuestionProvided(
  question: DiscoveryQuestion,
  answers: Record<string, DiscoveryAnswer>,
): boolean {
  return isAnswerProvided(question, answers[question.id])
}

/**
 * Validates a model candidate answer strictly against the target question.
 * Never invents option ids or silently coerces invalid output into a success.
 */
export function validateRecommendedAnswer(
  question: DiscoveryQuestion,
  candidate: unknown,
): DomainValidationResult<DiscoveryAnswer> {
  const parsed = RecommendationAnswerModelSchema.safeParse(candidate)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.slice(0, 8).map((issue) => {
        const path = issue.path.map(String).join('.')
        return path.length > 0 ? `${path}: ${issue.message}` : issue.message
      }),
    }
  }
  const candidateAnswer = parsed.data
  const errors: string[] = []
  const questionId = question.id
  if (candidateAnswer.questionId !== undefined && candidateAnswer.questionId !== questionId) {
    errors.push(`Answer questionId must match "${questionId}".`)
  }
  const optionIds = new Set(question.options.map((option) => option.id))
  const exclusiveIds = new Set(question.exclusiveOptionIds ?? [])
  const selectedIds = candidateAnswer.selectedIds.map((id) => id.trim())
  const customItems = candidateAnswer.customItems.map((item) => item.trim())
  const freeText = candidateAnswer.freeText.trim()
  const otherText = candidateAnswer.otherText.trim()

  if (new Set(selectedIds).size !== selectedIds.length) {
    errors.push('selectedIds contains duplicates.')
  }
  for (const optionId of selectedIds) {
    if (!optionIds.has(optionId)) {
      errors.push(`Option "${optionId}" is not available for question "${questionId}".`)
    }
  }
  if (customItems.some((item) => item.length === 0)) {
    errors.push('customItems contains an empty entry.')
  }

  const hasPrimaryContent =
    selectedIds.length > 0 ||
    (candidateAnswer.otherSelected && otherText.length > 0) ||
    customItems.length > 0 ||
    freeText.length > 0 ||
    candidateAnswer.optionalDeclined

  if (candidateAnswer.uncertain) {
    if (!question.allowNotSureYet) {
      errors.push('This question does not allow an uncertain answer.')
    }
    if (hasPrimaryContent) {
      errors.push('An uncertain answer must not include other answer content.')
    }
  }
  if (candidateAnswer.optionalDeclined) {
    if (question.required) {
      errors.push('A required question cannot be declined.')
    }
    if (!question.allowNothingElse) {
      errors.push('This question does not allow an optional decline.')
    }
    if (
      selectedIds.length > 0 ||
      candidateAnswer.otherSelected ||
      customItems.length > 0 ||
      freeText.length > 0
    ) {
      errors.push('A declined answer must not include other answer content.')
    }
  }
  if (candidateAnswer.otherSelected) {
    if (!question.allowOther) {
      errors.push('This question does not allow a custom "other" answer.')
    }
    if (otherText.length === 0) {
      errors.push('An "other" answer requires non-empty text.')
    }
  } else if (otherText.length > 0) {
    errors.push('otherText was provided without selecting "other".')
  }

  if (ChoiceTypes.has(question.type)) {
    if (freeText.length > 0) {
      errors.push('Choice questions must not use freeText.')
    }
    if (customItems.length > 0 && !question.allowAddFeature) {
      errors.push('This question does not allow added feature items.')
    }
    if (question.type === 'single-choice') {
      if (selectedIds.length > 1) {
        errors.push('Single-choice questions accept at most one selected option.')
      }
      if (candidateAnswer.otherSelected && selectedIds.length > 0) {
        errors.push('Single-choice "other" answers cannot also select an option.')
      }
      if (
        !candidateAnswer.uncertain &&
        !candidateAnswer.optionalDeclined &&
        !candidateAnswer.otherSelected &&
        selectedIds.length === 0
      ) {
        errors.push('Single-choice questions require one selected option.')
      }
    } else if (
      !candidateAnswer.uncertain &&
      !candidateAnswer.optionalDeclined &&
      selectedIds.length === 0 &&
      !candidateAnswer.otherSelected &&
      customItems.length === 0
    ) {
      errors.push('Multiple-choice questions require at least one selection.')
    }
    if (exclusiveIds.size > 0) {
      const selectedExclusive = selectedIds.filter((id) => exclusiveIds.has(id))
      if (selectedExclusive.length > 0 && selectedIds.length > 1) {
        errors.push('An exclusive option cannot be combined with other options.')
      }
    }
  } else if (question.type === 'editable-list') {
    if (selectedIds.length > 0 || candidateAnswer.otherSelected || freeText.length > 0) {
      errors.push('Editable list answers must use customItems.')
    }
    if (
      !candidateAnswer.uncertain &&
      !candidateAnswer.optionalDeclined &&
      customItems.length === 0
    ) {
      errors.push('Editable list answers require at least one item.')
    }
  } else {
    if (selectedIds.length > 0 || candidateAnswer.otherSelected || customItems.length > 0) {
      errors.push('Text questions must use freeText or decline/uncertain flags.')
    }
    if (!candidateAnswer.uncertain && !candidateAnswer.optionalDeclined && freeText.length === 0) {
      errors.push('Text questions require a non-empty freeText answer.')
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  const answer: DiscoveryAnswer = {
    ...createEmptyAnswer(question.id),
    selectedIds:
      question.type === 'single-choice' && candidateAnswer.otherSelected ? [] : selectedIds,
    otherSelected: question.allowOther && candidateAnswer.otherSelected,
    otherText: question.allowOther && candidateAnswer.otherSelected ? otherText : '',
    customItems: question.type === 'editable-list' || question.allowAddFeature ? customItems : [],
    freeText: TextTypes.has(question.type) ? freeText : '',
    uncertain: question.allowNotSureYet && candidateAnswer.uncertain,
    optionalDeclined: !question.required && candidateAnswer.optionalDeclined,
    provenance: 'recommended',
    recommendationConfirmed: false,
  }

  if (
    !candidateAnswer.optionalDeclined &&
    (!isAnswerProvided(question, answer) || !canAdvanceQuestion(question, answer))
  ) {
    return { ok: false, errors: ['The recommendation is not a complete valid answer.'] }
  }
  return { ok: true, value: answer }
}

export function formatAnswerContextForPrompt(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): string {
  if (!answer) return ''
  if (answer.uncertain) return 'Not decided yet'
  const labels: string[] = []
  const optionLabels = new Map(question.options.map((option) => [option.id, option.label]))
  for (const id of answer.selectedIds) {
    const label = optionLabels.get(id)
    if (label) labels.push(label)
  }
  for (const item of answer.customItems) {
    if (item.trim()) labels.push(item.trim())
  }
  if (answer.otherText.trim()) labels.push(answer.otherText.trim())
  if (answer.freeText.trim()) labels.push(answer.freeText.trim())
  return labels.join(', ')
}
